//! For the checks: the real runner with the real desk, and one JSON order in each line.
use clicks::{Desk, Labels, Time};
use engine::model::{Button, Place, Profile, Way};
use engine::runner::{Event, Runner};
use serde_json::{Value, json};
use std::io::{BufRead, Write, stdin, stdout};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Instant;

fn labels() -> Labels {
    Labels {
        hint: "Click or Enter: choose · Esc: cancel".into(),
        cancel: "Esc: cancel".into(),
        point: "Point".into(),
        kinds: [(50_000, "Button".to_owned())].into(),
        control: "Control".into(),
        own: "This is OpenClick".into(),
        shell: "The desktop and the taskbar cannot be chosen".into(),
        administrator: "This program runs as administrator".into(),
        nothing: "There is nothing to click here".into(),
    }
}

fn main() {
    let cancel = Arc::new(AtomicBool::new(false));
    // What was chosen. The first is there while somebody is choosing.
    let chosen: Arc<Mutex<(bool, Option<Place>)>> = Arc::default();
    let heard = Arc::new(Mutex::new(Vec::new()));
    let notes = heard.clone();
    let runner = Arc::new(Runner::new(Time, Desk::new, move |event| {
        if let Event::Notice(notice) = event {
            notes.lock().unwrap().push(format!("{notice:?}"));
        }
    }));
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
            // The person chooses it. `chosen` tells what, once they have.
            "choose" => {
                let id = order["id"].as_str().unwrap_or_default().to_owned();
                let button: Button = serde_json::from_value(order["button"].take()).unwrap();
                let (runner, cancel, chosen) = (runner.clone(), cancel.clone(), chosen.clone());
                cancel.store(false, Ordering::Relaxed);
                *chosen.lock().unwrap() = (true, None);
                thread::spawn(move || {
                    let place = runner.with(move |desk| {
                        let aim = desk.choose(button, Way::Auto, &labels(), &cancel, |_| {})?;
                        let place = aim.place.clone();
                        desk.bind(&id, aim);
                        Some(place)
                    });
                    *chosen.lock().unwrap() = (false, place.unwrap());
                });
                json!({})
            }
            "chosen" => {
                let (choosing, place) = &*chosen.lock().unwrap();
                json!({ "choosing": choosing, "place": place })
            }
            "cancel" => {
                cancel.store(true, Ordering::Relaxed);
                json!({})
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
