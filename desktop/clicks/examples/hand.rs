//! For the checks: the real runner with the real desk, and one JSON order in each line.
use clicks::{Desk, Time};
use engine::model::Profile;
use engine::runner::{Event, Runner};
use serde_json::{Value, json};
use std::io::{BufRead, Write, stdin, stdout};
use std::sync::{Arc, Mutex};
use std::time::Instant;

fn main() {
    let heard = Arc::new(Mutex::new(Vec::new()));
    let notes = heard.clone();
    let runner = Runner::new(Time, Desk::new, move |event| {
        if let Event::Notice(notice) = event {
            notes.lock().unwrap().push(format!("{notice:?}"));
        }
    });
    let mut out = stdout().lock();
    for line in stdin().lock().lines() {
        let mut order: Value = serde_json::from_str(&line.unwrap()).unwrap();
        let answer = match order["do"].as_str().unwrap_or_default() {
            // Finds what is at this place of the screen and keeps it under this name.
            "bind" => {
                let id = order["id"].as_str().unwrap_or_default().to_owned();
                let at = |name: &str| order[name].as_i64().unwrap_or_default() as i32;
                let (x, y) = (at("x"), at("y"));
                let from = Instant::now();
                let found = runner.with(move |desk| {
                    desk.at(x, y).map(|aim| {
                        let place = aim.place.clone();
                        desk.bind(&id, aim);
                        place
                    })
                });
                let took = from.elapsed().as_millis() as u64;
                match found {
                    Ok(Ok(place)) => json!({ "place": place, "took": took }),
                    Ok(Err(refusal)) => json!({ "refused": format!("{refusal:?}") }),
                    Err(fault) => json!({ "error": fault }),
                }
            }
            "start" => {
                let profile: Profile = serde_json::from_value(order["profile"].take()).unwrap();
                heard.lock().unwrap().clear();
                match runner.start(&profile) {
                    Ok(()) => json!({}),
                    Err(fault) => json!({ "error": fault }),
                }
            }
            "status" => json!({ "status": runner.status(), "heard": *heard.lock().unwrap() }),
            "pause" => {
                runner.pause();
                json!({})
            }
            "resume" => {
                runner.resume();
                json!({})
            }
            "stop" => {
                runner.stop();
                json!({})
            }
            other => json!({ "error": format!("unknown order {other}") }),
        };
        writeln!(out, "{answer}").unwrap();
        out.flush().unwrap();
    }
}
