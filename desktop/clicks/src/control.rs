//! A control that can be pressed without the mouse.
use crate::Halt;
use crate::eyes::{Eyes, Trouble, area, there, trouble};
use crate::page::Page;
use crate::window::Window;
use engine::model::ControlSpec;
use engine::rules::{Seen, same, steady};
use engine::run::Wait;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::{
    IAccessible, IUIAutomationElement, IUIAutomationInvokePattern,
    IUIAutomationLegacyIAccessiblePattern, IUIAutomationSelectionItemPattern,
    IUIAutomationTogglePattern, UIA_E_ELEMENTNOTENABLED, UIA_InvokePatternId,
    UIA_LegacyIAccessiblePatternId, UIA_SelectionItemPatternId, UIA_TogglePatternId,
};
use windows::Win32::UI::Controls::STATE_SYSTEM_UNAVAILABLE;
use windows::core::Result;

/// A search that takes longer stops before the run believes that the computer slept.
pub(crate) const SEARCH: Duration = Duration::from_secs(5);

pub(crate) enum State {
    Ready,
    Disabled,
    /// Its program has let go of it. If it is drawn again, it is another one.
    Gone,
}

/// Who tells the state of the control: itself, or Windows in its place.
enum Voice {
    Own(IAccessible, i32),
    Windows(IUIAutomationLegacyIAccessiblePattern),
}

enum Action {
    Invoke(IUIAutomationInvokePattern),
    Toggle(IUIAutomationTogglePattern),
    Select(IUIAutomationSelectionItemPattern),
    Default(IUIAutomationLegacyIAccessiblePattern),
    /// The same default action without Windows in between. Electron 13 to 30 accept only
    /// this one while nobody sees their window.
    Direct(IAccessible, i32),
}

pub(crate) enum Press {
    Done,
    /// Every way says that the control is disabled, so nothing was pressed.
    Disabled,
    /// Its program has let go of it, so nothing was pressed.
    Gone,
    /// The program gave no answer in time. It may have been pressed.
    Unsure,
    Denied,
}

pub struct Control {
    pub spec: ControlSpec,
    element: IUIAutomationElement,
    /// The one that worked last comes first.
    actions: Vec<Action>,
    voice: Option<Voice>,
    /// A press has said so.
    lost: bool,
}

// SAFETY, for this whole block: COM calls with our own values, on the thread that made the
// objects. Each of them reports an error if the other side is gone.
impl Control {
    /// Nothing if it cannot be pressed.
    pub fn of(element: &IUIAutomationElement, origin: POINT) -> Option<Control> {
        let (actions, voice) = actions_of(element);
        if actions.is_empty() {
            return None;
        }
        // SAFETY: see above.
        let (kind, id, place) = unsafe {
            (
                element.CurrentControlType().ok()?.0,
                element.CurrentAutomationId().unwrap_or_default(),
                element.CurrentBoundingRectangle().ok()?,
            )
        };
        let area = area(origin, place);
        // Some programs offer an action for something that nobody can see.
        if area.width < 1 || area.height < 1 {
            return None;
        }
        Some(Control {
            spec: ControlSpec {
                kind,
                id: steady(&String::from_utf16_lossy(&id)).to_owned(),
                area,
            },
            element: element.clone(),
            actions,
            voice,
            lost: false,
        })
    }

    /// What fits this one best in a window, with the place that it has now.
    pub fn like(spec: &ControlSpec, eyes: &Eyes, window: Window) -> Option<Control> {
        let origin = window.on_screen(POINT::default());
        let top = eyes.top(window).ok()?;
        let list = eyes.list(&top, spec.kind, &spec.id, origin).ok()?;
        best(spec, list, origin)
    }

    pub fn page(&self, eyes: &Eyes) -> Option<Page> {
        eyes.page_around(&self.element)
    }

    /// Ask before every press. Firefox and older Chromium take a press of a disabled control,
    /// do nothing with it and say that all went well. Newer Chromium does the same for a page
    /// that it only keeps for the way back.
    pub fn state(&self) -> std::result::Result<State, Halt> {
        if self.lost {
            return Ok(State::Gone);
        }
        // SAFETY: see above.
        let Some(enabled) = there(unsafe { self.element.CurrentIsEnabled() })? else {
            return Ok(State::Gone);
        };
        let state = match &self.voice {
            // SAFETY: see above.
            Some(Voice::Own(control, child)) => unsafe {
                control
                    .get_accState(&VARIANT::from(*child))
                    .and_then(|state| i32::try_from(&state))
                    .map(|state| state as u32)
            },
            // SAFETY: see above.
            Some(Voice::Windows(control)) => unsafe { control.CurrentState() },
            None => Ok(0),
        };
        let Some(state) = there(state)? else {
            return Ok(State::Gone);
        };
        Ok(match (&self.voice, enabled.as_bool()) {
            _ if state & STATE_SYSTEM_UNAVAILABLE.0 != 0 => State::Disabled,
            // Windows calls every control disabled in a hidden window of older Chromium. The
            // control knows better.
            (Some(Voice::Own(..)), _) | (_, true) => State::Ready,
            (None, false) => State::Disabled,
            // Firefox tells this about a control that is gone.
            (Some(Voice::Windows(_)), false) => State::Gone,
        })
    }

    pub fn press(&mut self) -> Press {
        for at in 0..self.actions.len() {
            match self.actions[at].start() {
                Ok(()) => {
                    self.actions[..=at].rotate_right(1);
                    return Press::Done;
                }
                // Refused before it pressed anything, so another way cannot press twice.
                Err(error) if error.code().0 as u32 == UIA_E_ELEMENTNOTENABLED => {}
                Err(error) => {
                    return match trouble(&error) {
                        Trouble::Gone => {
                            self.lost = true;
                            Press::Gone
                        }
                        Trouble::Silent => Press::Unsure,
                        Trouble::Denied => Press::Denied,
                    };
                }
            }
        }
        Press::Disabled
    }

    /// The same control after its program has drawn it again, and the page that it is in.
    pub fn again(
        &self,
        eyes: &Eyes,
        windows: [Window; 2],
        origin: POINT,
        page: Option<&Page>,
    ) -> std::result::Result<Option<(Control, Option<Page>)>, Halt> {
        let start = Instant::now();
        let [inner, window] = windows;
        let mut places = vec![inner];
        if window != inner {
            places.push(window);
        }
        for place in places {
            let Some(top) = there(eyes.top(place))? else {
                continue;
            };
            let within = match page {
                None => vec![(top, None)],
                Some(page) => {
                    let pages = page.same_in(eyes, &top)?;
                    let split = |page: Page| (page.document.clone(), Some(page));
                    pages.into_iter().map(split).collect()
                }
            };
            for (top, page) in within {
                if start.elapsed() > SEARCH {
                    return Err(Halt::Wait(Wait::Silent));
                }
                let list = eyes.list(&top, self.spec.kind, &self.spec.id, origin);
                let Some(list) = there(list)? else {
                    continue;
                };
                if let Some(control) = best(&self.spec, list, origin) {
                    // The place that the person chose stays the one to compare with.
                    let control = Control {
                        spec: self.spec.clone(),
                        ..control
                    };
                    return Ok(Some((control, page)));
                }
            }
        }
        Ok(None)
    }
}

fn best(
    spec: &ControlSpec,
    list: Vec<(Seen, IUIAutomationElement)>,
    origin: POINT,
) -> Option<Control> {
    let (seen, elements): (Vec<_>, Vec<_>) = list.into_iter().unzip();
    Control::of(&elements[same(spec, &seen)?], origin)
}

impl Action {
    fn start(&self) -> Result<()> {
        // SAFETY: COM calls with our own values, on the thread that made the objects.
        unsafe {
            match self {
                Action::Invoke(control) => control.Invoke(),
                Action::Toggle(control) => control.Toggle(),
                Action::Select(control) => control.Select(),
                Action::Default(control) => control.DoDefaultAction(),
                Action::Direct(control, child) => {
                    control.accDoDefaultAction(&VARIANT::from(*child))
                }
            }
        }
    }
}

fn actions_of(element: &IUIAutomationElement) -> (Vec<Action>, Option<Voice>) {
    let mut actions = Vec::new();
    let mut voice = None;
    // SAFETY: COM calls with our own values, on the thread that made the objects.
    unsafe {
        if let Ok(found) = element.GetCurrentPatternAs(UIA_InvokePatternId) {
            actions.push(Action::Invoke(found));
        }
        if let Ok(found) = element.GetCurrentPatternAs(UIA_TogglePatternId) {
            actions.push(Action::Toggle(found));
        }
        if let Ok(found) = element.GetCurrentPatternAs(UIA_SelectionItemPatternId) {
            actions.push(Action::Select(found));
        }
        let old: Result<IUIAutomationLegacyIAccessiblePattern> =
            element.GetCurrentPatternAs(UIA_LegacyIAccessiblePatternId);
        if let Ok(found) = old {
            let own = found.GetIAccessible().ok().zip(found.CurrentChildId().ok());
            if found
                .CurrentDefaultAction()
                .is_ok_and(|name| !name.is_empty())
            {
                actions.push(Action::Default(found.clone()));
                if let Some((control, child)) = own.clone() {
                    actions.push(Action::Direct(control, child));
                }
            }
            voice = Some(match own {
                Some((control, child)) => Voice::Own(control, child),
                None => Voice::Windows(found),
            });
        }
    }
    (actions, voice)
}
