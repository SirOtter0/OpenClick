//! What a program tells about its controls and pages, asked as a screen reader asks. Only
//! types, identifiers, places, states and the address of a page. Never what it shows.
use crate::Halt;
use crate::control::Control;
use crate::page::{Page, Tab};
use crate::window::Window;
use engine::rules::{Seen, steady};
use engine::run::Wait;
use windows::Win32::Foundation::{E_ACCESSDENIED, POINT, RECT};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    CUIAutomation8, IUIAutomation, IUIAutomation2, IUIAutomationCacheRequest,
    IUIAutomationCondition, IUIAutomationElement, IUIAutomationTreeWalker, TreeScope_Descendants,
    TreeScope_Subtree, UIA_AutomationIdPropertyId, UIA_BoundingRectanglePropertyId,
    UIA_CONTROLTYPE_ID, UIA_ControlTypePropertyId, UIA_DocumentControlTypeId, UIA_E_TIMEOUT,
    UIA_PaneControlTypeId, UIA_WindowControlTypeId,
};
use windows::core::{Error, Interface, Result};

/// Milliseconds for each question to another program.
const PATIENCE: u32 = 3000;
/// The control is the thing at the point, or one of the things around it.
const AROUND: usize = 4;
/// Pages nest their parts deeply.
const DEEP: usize = 256;

/// What an answer that did not come means.
pub(crate) enum Trouble {
    /// The thing is no longer there, or its program has let go of it.
    Gone,
    Silent,
    Denied,
}

pub(crate) fn trouble(error: &Error) -> Trouble {
    if error.code() == E_ACCESSDENIED {
        Trouble::Denied
    } else if error.code().0 as u32 == UIA_E_TIMEOUT {
        Trouble::Silent
    } else {
        Trouble::Gone
    }
}

/// `None` if the thing is gone.
pub(crate) fn there<T>(answer: Result<T>) -> std::result::Result<Option<T>, Halt> {
    match answer {
        Ok(value) => Ok(Some(value)),
        Err(error) => match trouble(&error) {
            Trouble::Gone => Ok(None),
            Trouble::Silent => Err(Halt::Wait(Wait::Silent)),
            Trouble::Denied => Err(Halt::Failed),
        },
    }
}

pub struct Eyes {
    automation: IUIAutomation,
    /// Leaves out what is only there for the layout.
    controls: IUIAutomationTreeWalker,
    everything: IUIAutomationTreeWalker,
    document: IUIAutomationCondition,
    /// Asks for what `Seen` needs together with the search.
    details: IUIAutomationCacheRequest,
}

// SAFETY, for this whole block: these are COM calls with our own values. The objects belong to
// the one thread that made them, and each of them reports an error if the other side is gone.
impl Eyes {
    pub fn new() -> Option<Eyes> {
        // SAFETY: see above.
        unsafe {
            // Already set up by somebody else is fine too.
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let automation: IUIAutomation =
                CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).ok()?;
            if let Ok(settings) = automation.cast::<IUIAutomation2>() {
                // Otherwise a press takes the keyboard away from the person.
                settings.SetAutoSetFocus(false).ok()?;
                settings.SetTransactionTimeout(PATIENCE).ok()?;
            }
            let details = automation.CreateCacheRequest().ok()?;
            for property in [
                UIA_ControlTypePropertyId,
                UIA_AutomationIdPropertyId,
                UIA_BoundingRectanglePropertyId,
            ] {
                details.AddProperty(property).ok()?;
            }
            Some(Eyes {
                controls: automation.ControlViewWalker().ok()?,
                everything: automation.RawViewWalker().ok()?,
                document: is_a(&automation, UIA_DocumentControlTypeId).ok()?,
                details,
                automation,
            })
        }
    }

    pub fn top(&self, window: Window) -> Result<IUIAutomationElement> {
        // SAFETY: see above.
        unsafe { self.automation.ElementFromHandle(window.0) }
    }

    /// The control at this place of the screen and the page that it is in.
    pub fn look(&self, screen: POINT, window: Window) -> (Option<Control>, Option<Page>) {
        let origin = window.on_screen(POINT::default());
        // SAFETY: see above.
        let Ok(mut element) = (unsafe { self.automation.ElementFromPoint(screen) }) else {
            return (None, None);
        };
        let mut control = None;
        let mut inside = true;
        for step in 0..DEEP {
            // SAFETY: see above.
            let kind = unsafe { element.CurrentControlType() }.unwrap_or_default();
            if kind == UIA_DocumentControlTypeId {
                return (control, Page::of(self, element));
            }
            // Firefox answers the first question with its window, which even claims that it
            // can be pressed.
            inside &= kind != UIA_WindowControlTypeId && kind != UIA_PaneControlTypeId;
            if inside && step <= AROUND && control.is_none() {
                control = Control::of(&element, origin);
            }
            // Older Chromium wakes up only when somebody asks for everything on the way.
            // SAFETY: see above.
            match unsafe { self.controls.GetParentElement(&element) } {
                Ok(parent) => element = parent,
                Err(_) => break,
            }
        }
        (control, None)
    }

    /// The page that something is in.
    pub fn page_around(&self, element: &IUIAutomationElement) -> Option<Page> {
        let mut element = element.clone();
        for _ in 0..DEEP {
            // SAFETY: see above.
            unsafe {
                element = self.controls.GetParentElement(&element).ok()?;
                if element.CurrentControlType().ok()? == UIA_DocumentControlTypeId {
                    return Page::of(self, element);
                }
            }
        }
        None
    }

    /// Everything on the way from here to its window, whatever it is for.
    pub fn parent(&self, element: &IUIAutomationElement) -> Result<IUIAutomationElement> {
        // SAFETY: see above.
        unsafe { self.everything.GetParentElement(element) }
    }

    /// The pages in here, with the frames inside of them.
    pub fn documents(&self, top: &IUIAutomationElement) -> Result<Vec<IUIAutomationElement>> {
        // SAFETY: see above.
        unsafe {
            let all = top.FindAll(TreeScope_Subtree, &self.document)?;
            (0..all.Length()?).map(|at| all.GetElement(at)).collect()
        }
    }

    /// The controls in here of this type, and with this identifier if there is one.
    pub fn list(
        &self,
        top: &IUIAutomationElement,
        kind: i32,
        id: &str,
        origin: POINT,
    ) -> Result<Vec<(Seen, IUIAutomationElement)>> {
        // SAFETY: see above.
        unsafe {
            let mut wanted = is_a(&self.automation, UIA_CONTROLTYPE_ID(kind))?;
            if !id.is_empty() {
                let named = self
                    .automation
                    .CreatePropertyCondition(UIA_AutomationIdPropertyId, &VARIANT::from(id))?;
                wanted = self.automation.CreateAndCondition(&wanted, &named)?;
            }
            let all = top.FindAllBuildCache(TreeScope_Descendants, &wanted, &self.details)?;
            let mut list = Vec::new();
            for at in 0..all.Length()? {
                let element = all.GetElement(at)?;
                let id = element.CachedAutomationId()?;
                let seen = Seen {
                    kind: element.CachedControlType()?.0,
                    id: steady(&String::from_utf16_lossy(&id)).to_owned(),
                    area: area(origin, element.CachedBoundingRectangle()?),
                };
                list.push((seen, element));
            }
            Ok(list)
        }
    }

    /// The tab that is in front in this window of a browser.
    pub fn tab(&self, window: Window) -> Option<Tab> {
        Tab::in_front_of(self, &self.automation, &self.top(window).ok()?)
    }
}

/// The condition that something has this type.
pub(crate) fn is_a(
    automation: &IUIAutomation,
    kind: UIA_CONTROLTYPE_ID,
) -> Result<IUIAutomationCondition> {
    // SAFETY: a COM call with our own values.
    unsafe { automation.CreatePropertyCondition(UIA_ControlTypePropertyId, &VARIANT::from(kind.0)) }
}

/// The place of a rectangle of the screen inside a window.
pub(crate) fn area(origin: POINT, area: RECT) -> engine::model::Area {
    engine::model::Area {
        x: area.left - origin.x,
        y: area.top - origin.y,
        width: area.right - area.left,
        height: area.bottom - area.top,
    }
}
