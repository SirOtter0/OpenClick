//! Measurements without a panel, for the automatic checks.
//! --at X Y --method a|b [--route NAME] [--stage visible|partly|covered|minimized]
//! [--button right|middle|double] [--count N] [--every MS] [--hold MS] [--listen] --out FILE.
//! Without a method it only describes what is at that point.
use crate::engine::{Button, Engine, Method, effort, run as clicks, system};
use crate::stage::Stage;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::POINT;

pub fn run(args: &[String]) -> i32 {
    let after = |name: &str, skip: usize| {
        args.iter()
            .position(|arg| arg == name)
            .and_then(|at| args.get(at + skip))
    };
    let number = |name: &str, skip, other: u32| {
        after(name, skip)
            .and_then(|text| text.parse().ok())
            .unwrap_or(other)
    };
    let at = POINT {
        x: number("--at", 1, 0) as i32,
        y: number("--at", 2, 0) as i32,
    };
    let method = match after("--method", 1).map(String::as_str) {
        Some("a") => Some(Method::Messages),
        Some("b") => Some(Method::Accessibility),
        _ => None,
    };
    let stage = match after("--stage", 1).map(String::as_str) {
        Some("partly") => Stage::Partly,
        Some("covered") => Stage::Covered,
        Some("minimized") => Stage::Minimized,
        _ => Stage::Visible,
    };
    let every = Duration::from_millis(number("--every", 1, 500).into());
    let hold = Duration::from_millis(number("--hold", 1, 30).into());
    let mut lines = vec![("system", quoted(&system()))];
    let mut failed = false;
    let mut fail = |lines: &mut Vec<_>, error: &str| {
        lines.push(("error", quoted(error)));
        failed = true;
    };
    let engine = Engine::new();
    match engine.pick(at) {
        Err(error) => fail(&mut lines, &error),
        Ok(mut target) => {
            if let Some(route) = after("--route", 1) {
                target.only(route);
            }
            target.button = match after("--button", 1).map(String::as_str) {
                Some("right") => Button::Right,
                Some("middle") => Button::Middle,
                Some("double") => Button::Double,
                _ => Button::Left,
            };
            lines.push(("program", quoted(&target.program)));
            lines.push(("identity", quoted(&target.identity())));
            lines.push(("size", quoted(&target.size)));
            lines.push(("classes", quoted(&target.classes)));
            lines.push(("scaling", quoted(&target.scaling)));
            // Only here: the panel never asks for addresses.
            lines.push(("page", quoted(&engine.page_at(at).unwrap_or_default())));
            if let Some(method) = method {
                let count = number("--count", 1, 10);
                let heard = after("--listen", 0).and_then(|_| engine.listen(&target));
                let start = Instant::now();
                let outcome = clicks(&target, method, stage, count, every, hold, || {});
                if let Some(error) = &outcome.error {
                    fail(&mut lines, error);
                }
                lines.push(("before", quoted(&outcome.before)));
                lines.push(("after", quoted(&outcome.after)));
                lines.push(("sent", outcome.sent.to_string()));
                lines.push(("milliseconds", outcome.milliseconds.to_string()));
                lines.push(("pointerMoved", outcome.pointer_moved.to_string()));
                lines.push(("raised", outcome.raised.to_string()));
                if let Some(heard) = heard {
                    let last = heard.last.lock().ok().and_then(|last| *last);
                    let last = last.map_or(0, |last| (last - start).as_millis());
                    let times = heard.times.load(Ordering::Relaxed);
                    lines.push(("confirmed", times.to_string()));
                    lines.push(("confirmedLast", last.to_string()));
                }
                let (again, longest) = target.again.get();
                lines.push(("again", again.to_string()));
                lines.push(("againMs", longest.to_string()));
                lines.push(("cpu", effort().to_string()));
            }
            lines.push(("accessible", quoted(target.accessible())));
        }
    }
    let body: Vec<String> = lines
        .iter()
        .map(|(name, value)| format!("\"{name}\": {value}"))
        .collect();
    let written = after("--out", 1)
        .is_some_and(|file| std::fs::write(file, format!("{{ {} }}\n", body.join(", "))).is_ok());
    if failed || !written { 1 } else { 0 }
}

fn quoted(text: &str) -> String {
    let safe: String = text
        .chars()
        .map(|c| {
            if c == '"' || c == '\\' || c.is_control() {
                ' '
            } else {
                c
            }
        })
        .collect();
    format!("\"{safe}\"")
}
