mod common;

use common::profile;
use engine::face::{self, Dot, Face};
use engine::model::Language;
use engine::program::compile;
use engine::run::{End, Found, Next, Notice, Outcome, Pause, Run, Status, Wait};
use engine::words::Words;

const EN: fn() -> Words = || Words::new(Language::En, []);
const ES: fn() -> Words = || Words::new(Language::Es, []);

fn run() -> Run {
    let profile = profile();
    let program = compile(&profile).expect("a program");
    Run::new(program, profile.mode, profile.interval_ms, 0, 0.0)
}

fn click(run: &mut Run, now: f64, outcome: Outcome) {
    let Next::Click(order) = run.next(now) else {
        panic!("no click at {now}");
    };
    run.clicked(order.ticket, now, outcome);
}

fn face(status: Option<Status>) -> Face {
    face::face(ES(), status.as_ref())
}

#[test]
fn the_language_is_the_first_one_that_openclick_speaks() {
    let of = |language, preferred: &[&str]| {
        Words::new(language, preferred.iter().map(|one| one.to_string())).locale()
    };
    assert_eq!(of(Language::Auto, &["ca-ES", "es-ES"]), "ca");
    assert_eq!(of(Language::Auto, &["es"]), "es");
    assert_eq!(of(Language::Auto, &["fr-FR", "es-MX"]), "es");
    assert_eq!(of(Language::Auto, &["fr-FR"]), "en");
    assert_eq!(of(Language::Auto, &[]), "en");
    assert_eq!(of(Language::En, &["es-ES"]), "en");
}

#[test]
fn writes_numbers_and_keys_as_people_do() {
    assert_eq!(EN().clicks(0), "0 clicks");
    assert_eq!(EN().clicks(1), "1 click");
    assert_eq!(EN().clicks(1_234_567), "1,234,567 clicks");
    assert_eq!(ES().clicks(999), "999 clics");
    assert_eq!(ES().clicks(12_000), "12.000 clics");
    assert_eq!(ES().keys("Control+Shift+F8"), "Ctrl + Mayús + F8");
    assert_eq!(EN().keys("Alt+KeyQ"), "Alt + Q");
    assert_eq!(EN().keys("Super+Digit1"), "Win + 1");
    // A mistake shows, and does no harm.
    assert_eq!(EN().say("no such word"), "no such word");
}

#[test]
fn the_icon_tells_the_state_and_the_count() {
    assert_eq!(face(None).line, "Inactivo");
    assert_eq!(face(None).dot, Dot::None);
    assert!(!face(None).active);

    let mut run = run();
    click(&mut run, 0.0, Outcome::Sent);
    let running = face(Some(run.status(1.0)));
    assert_eq!(running.line, "En marcha · 1 clic");
    assert_eq!(running.dot, Dot::Running);
    assert!(running.active && !running.paused);

    click(&mut run, 100.0, Outcome::Blocked(Wait::Sight));
    let waiting = face(Some(run.status(100.0)));
    assert_eq!(waiting.line, "En espera · 1 clic");
    assert_eq!(waiting.dot, Dot::Waiting);

    run.pause(200.0);
    let paused = face(Some(run.status(200.0)));
    assert_eq!(paused.line, "En pausa · 1 clic");
    assert_eq!(paused.dot, Dot::Paused);
    assert!(paused.active && paused.paused);

    run.stop(300.0);
    let stopped = face(Some(run.status(300.0)));
    assert_eq!(stopped.line, "Inactivo · 1 clic");
    assert_eq!(stopped.dot, Dot::None);
    assert!(!stopped.active);

    let mut closed = self::run();
    click(&mut closed, 0.0, Outcome::Closed);
    let ended = face(Some(closed.status(1.0)));
    assert_eq!(ended.line, "Terminado · 0 clics");
    assert_eq!(ended.dot, Dot::Ended);
}

#[test]
fn each_notice_has_words() {
    let all = [
        Notice::Waiting(Wait::Sight),
        Notice::Waiting(Wait::Edge),
        Notice::Waiting(Wait::Gone),
        Notice::Waiting(Wait::Silent),
        Notice::Waiting(Wait::Administrator),
        Notice::Paused(Pause::Resized),
        Notice::Paused(Pause::Slept),
        Notice::Paused(Pause::Locked),
        Notice::Ended(End::Limit),
        Notice::Ended(End::Done),
        Notice::Ended(End::Closed),
        Notice::Ended(End::Failed),
    ];
    let mut texts: Vec<_> = all.iter().map(|one| face::notice(ES(), *one)).collect();
    assert!(texts.iter().flatten().all(|text| text.contains(':')));
    texts.sort();
    texts.dedup();
    assert_eq!(texts.len(), all.len());
    // The person did it, so there is nothing to tell.
    assert_eq!(face::notice(ES(), Notice::Paused(Pause::Person)), None);
    assert_eq!(face::notice(ES(), Notice::Ended(End::Person)), None);
    assert_eq!(face::notice(ES(), Notice::Waiting(Wait::Away)), None);
}

#[test]
fn the_dot_covers_only_its_corner() {
    for size in [16_u32, 20, 24, 32, 48] {
        let clear = vec![0_u8; (size * size * 4) as usize];
        let mut drawn = clear.clone();
        face::draw(&mut drawn, size, Dot::None);
        assert_eq!(drawn, clear);
        face::draw(&mut drawn, size, Dot::Running);
        let at = |x: u32, y: u32| {
            let from = ((y * size + x) * 4) as usize;
            [
                drawn[from],
                drawn[from + 1],
                drawn[from + 2],
                drawn[from + 3],
            ]
        };
        assert_eq!(at(0, 0), [0; 4]);
        assert_eq!(at(size / 3, size / 3), [0; 4], "{size}");
        let middle = at(size * 7 / 10, size * 7 / 10);
        assert_eq!(middle, [0x1f, 0xc1, 0x6b, 255], "{size}");
    }
    // A picture of another size than it says is left alone.
    let mut short = vec![0_u8; 7];
    face::draw(&mut short, 16, Dot::Running);
    assert_eq!(short, vec![0; 7]);
}

#[test]
fn a_wait_that_ends_is_running_again() {
    let mut run = run();
    click(&mut run, 0.0, Outcome::Blocked(Wait::Gone));
    let Next::Look(_) = run.next(250.0) else {
        panic!("no look");
    };
    run.looked(250.0, Found::Ready);
    assert_eq!(face(Some(run.status(251.0))).dot, Dot::Running);
}

#[test]
fn a_pointer_that_is_elsewhere_is_no_trouble() {
    let mut run = run();
    click(&mut run, 0.0, Outcome::Blocked(Wait::Away));
    let away = face(Some(run.status(0.0)));
    assert_eq!(
        (away.dot, away.line.as_str()),
        (Dot::Running, "En marcha · 0 clics")
    );
}

#[test]
fn the_types_of_controls_have_names() {
    let kinds = Words::new(Language::Es, []).kinds();
    assert_eq!(kinds[&50_000], "Botón");
    assert_eq!(kinds[&50_005], "Enlace");
    assert!(kinds.len() > 10);
}

#[test]
fn a_run_can_be_stopped_until_it_has_ended() {
    let mut run = run();
    assert!(run.status(0.0).active());
    click(&mut run, 0.0, Outcome::Blocked(Wait::Gone));
    assert!(run.status(0.0).active());
    run.pause(1.0);
    assert!(run.status(1.0).active());
    run.stop(2.0);
    assert!(!run.status(2.0).active());
}
