//! The beats of the extension, written down by panel/tests/cases.test.ts.
mod common;

use common::{profile, target};
use engine::model::{Button, Limit, Mode, Profile, Sequence};
use engine::program::compile;
use engine::run::{Next, Outcome, Run};
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
struct Case {
    name: String,
    profile: Setup,
    start: f64,
    events: Vec<Vec<Value>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Setup {
    mode: Mode,
    interval_ms: f64,
    button: Button,
    limit: Limit,
    delay_ms: u32,
    targets: Vec<Own>,
    sequence: Sequence,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Own {
    id: String,
    button: Option<Button>,
    interval_ms: Option<f64>,
}

impl Setup {
    fn profile(&self) -> Profile {
        let mut result = profile();
        result.mode = self.mode;
        result.interval_ms = self.interval_ms;
        result.button = self.button;
        result.limit = self.limit;
        result.delay_ms = self.delay_ms;
        result.sequence = self.sequence.clone();
        result.targets = self
            .targets
            .iter()
            .map(|own| {
                let mut target = target('a', own.button, own.interval_ms);
                target.id = own.id.clone();
                target
            })
            .collect();
        result
    }
}

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() < 1e-6
}

/// Equal, except for the last digits of the numbers.
fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => {
            close(a.as_f64().expect("a number"), b.as_f64().expect("a number"))
        }
        (Value::Object(a), Value::Object(b)) => {
            a.len() == b.len() && a.iter().all(|(k, v)| b.get(k).is_some_and(|w| same(v, w)))
        }
        _ => a == b,
    }
}

#[test]
fn replays_the_shared_cases() {
    let cases: Vec<Case> =
        serde_json::from_str(include_str!("../../shared/cases.json")).expect("the shared cases");
    assert!(cases.len() >= 13);
    for case in cases {
        let profile = case.profile.profile();
        let program = compile(&profile).expect("a program");
        let mut run = Run::new(
            program,
            profile.mode,
            profile.interval_ms,
            profile.delay_ms,
            case.start,
        );
        let mut last = case.start;
        for (index, event) in case.events.iter().enumerate() {
            let place = format!("{}, event {index}: {event:?}", case.name);
            let number = |at: usize| event[at].as_f64().expect("a number");
            let kind = event[0].as_str().expect("a kind");
            if matches!(kind, "click" | "wait" | "end") {
                let due = number(1);
                if due - 0.001 >= last {
                    match run.next(due - 0.001) {
                        Next::Until(at) => assert!(close(at, due), "{place}: until {at}"),
                        other => panic!("{place}: {other:?} before its time"),
                    }
                }
            }
            match kind {
                "click" => {
                    let Next::Click(order) = run.next(number(2)) else {
                        panic!("{place}: no click");
                    };
                    assert!(close(order.due, number(1)), "{place}: due {}", order.due);
                    assert_eq!(order.target.map(|at| at as f64), Some(number(4)), "{place}");
                    let button: Button = serde_json::from_value(event[5].clone()).expect("button");
                    assert_eq!(order.button, button, "{place}");
                    last = number(3);
                    run.clicked(order.ticket, last, Outcome::Sent);
                }
                // The next click follows in the same call, so its own line asks for it.
                "wait" => last = number(2),
                "end" => {
                    last = number(2);
                    assert_eq!(run.next(last), Next::Rest, "{place}");
                }
                "snapshot" => {
                    last = number(1);
                    let stats = serde_json::to_value(run.status(last).stats).expect("JSON");
                    assert!(same(&stats, &event[2]), "{place}\nhere: {stats}");
                }
                act => {
                    last = number(1);
                    match act {
                        "pause" => run.pause(last),
                        "resume" => run.resume(last),
                        "reset" => run.reset(last),
                        _ => panic!("{place}: unknown"),
                    }
                }
            }
        }
    }
}
