//! Throwaway: what a control answers while it is there, disabled and gone.
#![allow(clippy::print_stdout)]
use std::io::BufRead;
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Accessibility::*;
use windows::core::{Interface, Result};

fn say<T: std::fmt::Debug>(name: &str, answer: Result<T>) -> String {
    match answer {
        Ok(value) => format!("{name}={value:?}"),
        Err(error) => format!("{name}=E{:08x}", error.code().0),
    }
}

struct Kept {
    element: IUIAutomationElement,
    invoke: Result<IUIAutomationInvokePattern>,
    old: Result<IUIAutomationLegacyIAccessiblePattern>,
    direct: Option<(IAccessible, i32)>,
}

fn main() {
    // SAFETY: throwaway, with its own values.
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let automation: IUIAutomation =
            CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER).unwrap();
        let settings: IUIAutomation2 = automation.cast().unwrap();
        settings.SetAutoSetFocus(false).unwrap();
        let walker = automation.RawViewWalker().unwrap();
        let mut kept: Option<Kept> = None;
        for line in std::io::stdin().lock().lines().map_while(|line| line.ok()) {
            let order: serde_json::Value = serde_json::from_str(&line).unwrap();
            let number = |name: &str| order[name].as_i64().unwrap_or_default() as i32;
            let mut answers = Vec::new();
            match order["do"].as_str().unwrap_or_default() {
                "find" => {
                    let point = POINT {
                        x: number("x"),
                        y: number("y"),
                    };
                    for _ in 0..12 {
                        let element = automation.ElementFromPoint(point).unwrap();
                        if element.CurrentControlType() == Ok(UIA_ButtonControlTypeId) {
                            let invoke = element.GetCurrentPatternAs(UIA_InvokePatternId);
                            let old: Result<IUIAutomationLegacyIAccessiblePattern> =
                                element.GetCurrentPatternAs(UIA_LegacyIAccessiblePatternId);
                            let direct = old.as_ref().ok().and_then(|old| {
                                let control = old.GetIAccessible();
                                let child = old.CurrentChildId();
                                answers.push(say("accessible", control.clone().map(|_| "yes")));
                                answers.push(say("child", child.clone()));
                                Some((control.ok()?, child.ok()?))
                            });
                            kept = Some(Kept {
                                element,
                                invoke,
                                old,
                                direct,
                            });
                            break;
                        }
                        std::thread::sleep(std::time::Duration::from_millis(500));
                    }
                    answers.push(format!("found={}", kept.is_some()));
                }
                "ask" => {
                    let one = kept.as_ref().unwrap();
                    answers.push(say(
                        "enabled",
                        one.element.CurrentIsEnabled().map(|b| b.as_bool()),
                    ));
                    answers.push(say("type", one.element.CurrentControlType().map(|t| t.0)));
                    answers.push(say(
                        "offscreen",
                        one.element.CurrentIsOffscreen().map(|b| b.as_bool()),
                    ));
                    answers.push(say(
                        "place",
                        one.element
                            .CurrentBoundingRectangle()
                            .map(|r| (r.left, r.top, r.right, r.bottom)),
                    ));
                    answers.push(say(
                        "parent",
                        walker
                            .GetParentElement(&one.element)
                            .and_then(|p| p.CurrentControlType())
                            .map(|t| t.0),
                    ));
                    if let Ok(old) = &one.old {
                        answers.push(say("state", old.CurrentState().map(|s| format!("{s:x}"))));
                        answers.push(say("role", old.CurrentRole()));
                        answers.push(say(
                            "action",
                            old.CurrentDefaultAction()
                                .map(|s| String::from_utf16_lossy(&s)),
                        ));
                    }
                    if let Some((control, child)) = &one.direct {
                        let child = VARIANT::from(*child);
                        answers.push(say(
                            "accState",
                            control
                                .get_accState(&child)
                                .and_then(|v| i32::try_from(&v))
                                .map(|v| format!("{v:x}")),
                        ));
                        answers.push(say(
                            "accRole",
                            control
                                .get_accRole(&child)
                                .and_then(|v| i32::try_from(&v))
                                .map(|v| format!("{v:x}")),
                        ));
                        answers.push(say(
                            "accAction",
                            control
                                .get_accDefaultAction(&child)
                                .map(|s| String::from_utf16_lossy(&s)),
                        ));
                        answers.push(say("accParent", control.accParent().map(|_| "yes")));
                        answers.push(say("accChildCount", control.accChildCount()));
                    }
                }
                "press" => {
                    let one = kept.as_ref().unwrap();
                    if let Ok(invoke) = &one.invoke {
                        answers.push(say("invoke", invoke.Invoke()));
                    }
                    if let Ok(old) = &one.old {
                        answers.push(say("default", old.DoDefaultAction()));
                    }
                    if let Some((control, child)) = &one.direct {
                        answers.push(say(
                            "direct",
                            control.accDoDefaultAction(&VARIANT::from(*child)),
                        ));
                    }
                }
                _ => {}
            }
            println!("{}", serde_json::to_string(&answers).unwrap());
        }
    }
}
