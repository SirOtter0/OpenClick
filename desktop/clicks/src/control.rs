//! A control that can be pressed without the mouse.
use crate::Halt;
use crate::eyes::{Eyes, Trouble, area, there, trouble};
use crate::page::Page;
use crate::window::Window;
use engine::model::ControlSpec;
use engine::rules::{same, steady};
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
use windows::core::{Error, HRESULT, Result};

/// A search that takes longer stops before the run believes that the computer slept.
pub(crate) const SEARCH: Duration = Duration::from_secs(5);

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
    /// A press has said so.
    lost: bool,
}

// SAFETY, for this whole block: COM calls with our own values, on the thread that made the
// objects. Each of them reports an error if the other side is gone.
impl Control {
    /// Nothing if it cannot be pressed.
    pub fn of(element: &IUIAutomationElement, origin: POINT) -> Option<Control> {
        let actions = actions_of(element);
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
            lost: false,
        })
    }

    /// Whether its program has let go of it. If it is drawn again, it is another one.
    pub fn gone(&self) -> std::result::Result<bool, Halt> {
        if self.lost {
            return Ok(true);
        }
        // SAFETY: see above.
        let enabled = there(unsafe { self.element.CurrentIsEnabled() })?;
        if enabled.is_none_or(|yes| yes.as_bool()) {
            return Ok(enabled.is_none());
        }
        // Windows calls a control disabled that is gone from Firefox or from older Chromium,
        // and every control in a hidden window of the latter. The control itself knows better.
        let direct = self.actions.iter().find_map(|action| match action {
            Action::Direct(control, child) => Some(disabled(control, *child)),
            _ => None,
        });
        match direct {
            Some(answer) => there(answer).map(|answer| answer.is_none()),
            None => Ok(false),
        }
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
                let (seen, elements): (Vec<_>, Vec<_>) = list.into_iter().unzip();
                let found = same(&self.spec, &seen).and_then(|at| {
                    let control = Control::of(&elements[at], origin)?;
                    // The place that the person chose stays the one to compare with.
                    Some(Control {
                        spec: self.spec.clone(),
                        ..control
                    })
                });
                if let Some(control) = found {
                    return Ok(Some((control, page)));
                }
            }
        }
        Ok(None)
    }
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
                // Nobody else looks whether it is disabled.
                Action::Direct(control, child) if disabled(control, *child)? => {
                    Err(Error::from_hresult(HRESULT(UIA_E_ELEMENTNOTENABLED as i32)))
                }
                Action::Direct(control, child) => {
                    control.accDoDefaultAction(&VARIANT::from(*child))
                }
            }
        }
    }
}

/// What the control says itself, without Windows in between.
fn disabled(control: &IAccessible, child: i32) -> Result<bool> {
    // SAFETY: a COM call with our own value, on the thread that made the object.
    let state = unsafe { control.get_accState(&VARIANT::from(child)) }?;
    Ok(i32::try_from(&state)? & STATE_SYSTEM_UNAVAILABLE.0 as i32 != 0)
}

fn actions_of(element: &IUIAutomationElement) -> Vec<Action> {
    let mut actions = Vec::new();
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
        if let Ok(found) = old
            && found
                .CurrentDefaultAction()
                .is_ok_and(|name| !name.is_empty())
        {
            let direct = found.GetIAccessible().ok().zip(found.CurrentChildId().ok());
            actions.push(Action::Default(found));
            if let Some((control, child)) = direct {
                actions.push(Action::Direct(control, child));
            }
        }
    }
    actions
}
