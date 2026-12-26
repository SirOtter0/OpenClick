mod common;

use common::{profile, target};
use engine::model::{At, Button, Fault, Limit, Mode, Profile, Step};
use engine::program::{Instruction, compile};
use engine::run::{End, Found, Next, Notice, Order, Outcome, Pause, Phase, Run, Wait};

fn start(profile: &Profile) -> Run {
    let program = compile(profile).expect("a program");
    Run::new(
        program,
        profile.mode,
        profile.interval_ms,
        profile.delay_ms,
        0.0,
    )
}

/// The click that is due now. Anything else fails the test.
fn click(run: &mut Run, now: f64) -> Order {
    match run.next(now) {
        Next::Click(order) => order,
        other => panic!("{other:?} instead of a click at {now}"),
    }
}

fn look(run: &mut Run, now: f64) -> Order {
    match run.next(now) {
        Next::Look(order) => order,
        other => panic!("{other:?} instead of a look at {now}"),
    }
}

fn send(run: &mut Run, now: f64) {
    let order = click(run, now);
    run.clicked(order.ticket, now, Outcome::Sent);
}

#[test]
fn compiles_only_what_can_click() {
    let mut empty = profile();
    empty.targets.clear();
    assert_eq!(compile(&empty).err(), Some(Fault::Empty));
    let mut waits = profile();
    waits.mode = Mode::Sequence;
    waits.sequence.steps = vec![Step::Wait { ms: 10 }];
    assert_eq!(compile(&waits).err(), Some(Fault::Empty));
    waits.sequence.steps.push(Step::Click {
        target_id: Some("f".repeat(24)),
        button: None,
        interval_ms: None,
        repeat: 1,
    });
    assert_eq!(compile(&waits).err(), Some(Fault::Missing));
}

/// Clicks where the pointer is, ten times a second, and has no target.
fn at_pointer() -> Profile {
    let mut profile = profile();
    profile.at = At::Pointer;
    profile.targets.clear();
    profile
}

fn clicks(profile: &Profile) -> Vec<(Option<usize>, Button, f64, u32)> {
    let program = compile(profile).expect("a program");
    let clicks = program.instructions.iter().filter_map(|one| match one {
        Instruction::Click(click) => {
            Some((click.target, click.button, click.interval_ms, click.repeat))
        }
        Instruction::Wait(_) => None,
    });
    clicks.collect()
}

#[test]
fn the_pointer_needs_no_target() {
    let mut profile = at_pointer();
    assert_eq!(clicks(&profile), [(None, Button::Left, 100.0, 1)]);
    // Those that are there keep what is their own, and get no click.
    profile.targets = vec![
        target('a', Some(Button::Right), Some(20.0)),
        target('b', None, None),
    ];
    assert_eq!(clicks(&profile), [(None, Button::Left, 100.0, 1)]);
    profile.mode = Mode::Sequence;
    assert_eq!(compile(&profile).err(), Some(Fault::Empty));
    let step = |target_id, button, interval_ms| Step::Click {
        target_id,
        button,
        interval_ms,
        repeat: 3,
    };
    profile.sequence.steps = vec![
        step(None, None, None),
        step(Some("a".repeat(24)), Some(Button::Middle), Some(50.0)),
    ];
    assert_eq!(
        clicks(&profile),
        [
            (None, Button::Left, 100.0, 3),
            (None, Button::Middle, 50.0, 3)
        ]
    );
}

#[test]
fn a_step_without_a_target_clicks_the_first_one() {
    let mut profile = profile();
    profile.targets = vec![
        target('a', Some(Button::Right), None),
        target('b', None, None),
    ];
    profile.mode = Mode::Sequence;
    profile.sequence.steps = vec![Step::Click {
        target_id: None,
        button: None,
        interval_ms: None,
        repeat: 1,
    }];
    assert_eq!(clicks(&profile), [(Some(0), Button::Right, 100.0, 1)]);
    profile.targets.clear();
    assert_eq!(compile(&profile).err(), Some(Fault::Empty));
}

#[test]
fn the_hands_of_the_person_go_first() {
    let mut three = at_pointer();
    three.limit = Limit::Count { value: 3 };
    let mut run = start(&three);
    send(&mut run, 0.0);
    // Somebody holds Ctrl for 60 ms.
    let mut now = 100.0;
    for _ in 0..6 {
        let order = click(&mut run, now);
        run.clicked(order.ticket, now, Outcome::Later);
        assert_eq!(run.phase(), Phase::Running);
        assert_eq!(run.next(now), Next::Until(now + 10.0));
        now += 10.0;
    }
    send(&mut run, now);
    let stats = run.status(now).stats;
    assert_eq!(
        (stats.actions, stats.max_lag_ms),
        (2, 0.0),
        "nobody was late"
    );
    // The beat goes on from there.
    assert_eq!(run.next(now), Next::Until(now + 100.0));
    send(&mut run, now + 100.0);
    assert_eq!(run.phase(), Phase::Ended(End::Limit));
}

#[test]
fn where_the_pointer_may_not_click_it_waits_and_looks_often() {
    let mut second = at_pointer();
    second.limit = Limit::Duration { value: 1000 };
    let mut run = start(&second);
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Away));
    assert_eq!(run.phase(), Phase::Waiting(Wait::Away));
    let mut now = 0.0;
    let mut gaps = Vec::new();
    while now < 40_000.0 {
        let Next::Until(at) = run.next(now) else {
            panic!("no look planned");
        };
        gaps.push(at - now);
        now = at;
        look(&mut run, now);
        run.looked(now, Found::Still(Wait::Away));
    }
    assert!(gaps[..600].iter().all(|gap| *gap == 50.0));
    assert!(gaps[600..].iter().all(|gap| *gap == 250.0));
    assert_eq!(
        run.notice(now),
        None,
        "the person has the mouse in the hand"
    );
    let Next::Until(at) = run.next(now) else {
        panic!("no look planned");
    };
    look(&mut run, at);
    run.looked(at, Found::Ready);
    // The pointer has rested long enough already.
    send(&mut run, at);
    let status = run.status(at);
    assert_eq!(status.stats.run_elapsed_ms, 0.0, "the time stands still");
}

#[test]
fn a_program_of_the_administrator_is_told_soon() {
    let mut run = start(&at_pointer());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Away));
    let mut now = 0.0;
    let mut wait = |run: &mut Run, until: f64, why: Wait| {
        while now < until {
            now += 50.0;
            look(run, now);
            run.looked(now, Found::Still(why));
        }
    };
    wait(&mut run, 12_000.0, Wait::Away);
    wait(&mut run, 13_900.0, Wait::Administrator);
    assert_eq!(run.notice(13_900.0), None, "it only came by");
    wait(&mut run, 14_100.0, Wait::Administrator);
    assert_eq!(
        run.notice(14_100.0),
        Some(Notice::Waiting(Wait::Administrator))
    );
    assert_eq!(run.notice(14_101.0), None);
}

#[test]
fn a_locked_screen_pauses_the_pointer() {
    let mut run = start(&at_pointer());
    send(&mut run, 0.0);
    let order = click(&mut run, 100.0);
    run.clicked(order.ticket, 100.0, Outcome::Locked);
    assert_eq!(run.phase(), Phase::Paused(Pause::Locked));
    assert_eq!(run.notice(100.0), Some(Notice::Paused(Pause::Locked)));
    run.resume(5000.0);
    let order = click(&mut run, 5000.0);
    run.clicked(order.ticket, 5000.0, Outcome::Blocked(Wait::Away));
    look(&mut run, 5050.0);
    run.looked(5050.0, Found::Locked);
    assert_eq!(run.phase(), Phase::Paused(Pause::Locked));
    assert_eq!(run.status(5050.0).stats.actions, 1);
}

#[test]
fn whoever_holds_the_pointer_sees_the_end() {
    let mut one = at_pointer();
    one.limit = Limit::Count { value: 1 };
    let mut run = start(&one);
    send(&mut run, 0.0);
    assert_eq!(run.phase(), Phase::Ended(End::Limit));
    assert_eq!(run.notice(0.0), None);
    let mut run = start(&at_pointer());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Failed);
    assert_eq!(run.notice(0.0), Some(Notice::Ended(End::Failed)));
}

#[test]
fn an_order_says_to_which_start_it_belongs() {
    let mut run = start(&at_pointer());
    let first = click(&mut run, 0.0);
    run.clicked(first.ticket, 0.0, Outcome::Later);
    let second = click(&mut run, 10.0);
    assert_eq!(second.start, first.start);
    assert_ne!(second.ticket, first.ticket);
    run.clicked(second.ticket, 10.0, Outcome::Blocked(Wait::Away));
    assert_eq!(look(&mut run, 60.0).start, first.start);
    run.pause(70.0);
    run.resume(80.0);
    let third = click(&mut run, 80.0);
    assert_ne!(third.start, first.start, "the person has resumed it");
    let mut other = start(&at_pointer());
    let fourth = click(&mut other, 0.0);
    assert!(fourth.start != first.start && fourth.start != third.start);
}

#[test]
fn a_blocked_click_is_sent_later_and_counted_once() {
    let mut run = start(&profile());
    send(&mut run, 0.0);
    let order = click(&mut run, 100.0);
    run.clicked(order.ticket, 101.0, Outcome::Blocked(Wait::Sight));
    assert_eq!(run.phase(), Phase::Waiting(Wait::Sight));
    let status = run.status(5000.0);
    assert_eq!(status.stats.actions, 1);
    assert_eq!(status.stats.run_elapsed_ms, 100.0, "the time stands still");
    let again = look(&mut run, 351.0);
    assert_eq!((again.target, again.button), (order.target, order.button));
    run.looked(352.0, Found::Ready);
    assert_eq!(run.phase(), Phase::Running);
    assert_eq!(run.next(352.0), Next::Until(852.0));
    let sent = click(&mut run, 852.0);
    run.clicked(sent.ticket, 853.0, Outcome::Sent);
    let status = run.status(853.0);
    assert_eq!(status.stats.actions, 2);
    assert_eq!(status.stats.run_elapsed_ms, 101.0);
    assert_eq!(status.stats.max_lag_ms, 0.0);
}

#[test]
fn an_unsure_click_is_not_repeated() {
    let mut twice = profile();
    twice.targets.push(target('b', Some(Button::Right), None));
    let mut run = start(&twice);
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 3000.0, Outcome::Unsure(Wait::Silent));
    assert_eq!(run.phase(), Phase::Waiting(Wait::Silent));
    assert_eq!(run.status(3000.0).stats.actions, 1);
    let waiting = look(&mut run, 3250.0);
    assert_eq!(waiting.target, Some(0), "the one that did not answer");
    run.looked(3251.0, Found::Ready);
    let Next::Until(due) = run.next(3251.0) else {
        panic!("no beat");
    };
    assert_eq!(
        due, 3851.0,
        "half a second, and the interval of the spent click"
    );
    assert_eq!(click(&mut run, due).target, Some(1));
}

#[test]
fn an_unsure_last_click_ends_the_sequence() {
    let mut once = profile();
    once.mode = Mode::Sequence;
    once.sequence.steps = vec![Step::Click {
        target_id: Some(once.targets[0].id.clone()),
        button: None,
        interval_ms: None,
        repeat: 1,
    }];
    let mut run = start(&once);
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 10.0, Outcome::Unsure(Wait::Gone));
    assert_eq!(run.phase(), Phase::Ended(End::Done));
}

#[test]
fn an_unsure_click_uses_up_the_limit() {
    let mut two = profile();
    two.limit = Limit::Count { value: 2 };
    let mut run = start(&two);
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 3000.0, Outcome::Unsure(Wait::Silent));
    run.looked(3250.0, Found::Ready);
    let order = click(&mut run, 3850.0);
    run.clicked(order.ticket, 6850.0, Outcome::Unsure(Wait::Silent));
    assert_eq!(
        run.phase(),
        Phase::Ended(End::Limit),
        "never more than asked"
    );
}

#[test]
fn a_disabled_control_is_left_out() {
    let mut three = profile();
    three.limit = Limit::Count { value: 2 };
    let mut run = start(&three);
    let mut sent = 0;
    for beat in 0..4 {
        let now = f64::from(beat) * 100.0;
        let order = click(&mut run, now);
        let outcome = if beat % 2 == 0 {
            Outcome::Skipped
        } else {
            Outcome::Sent
        };
        sent += i32::from(outcome == Outcome::Sent);
        run.clicked(order.ticket, now, outcome);
    }
    assert_eq!(sent, 2);
    assert_eq!(run.phase(), Phase::Ended(End::Limit));
    assert_eq!(run.status(500.0).stats.run_actions, 2);
}

#[test]
fn waiting_stops_the_time_limit() {
    let mut second = profile();
    second.limit = Limit::Duration { value: 1000 };
    let mut run = start(&second);
    for beat in 0..5 {
        send(&mut run, f64::from(beat) * 100.0);
    }
    let order = click(&mut run, 500.0);
    run.clicked(order.ticket, 500.0, Outcome::Blocked(Wait::Gone));
    let mut now = 500.0;
    while now < 20_000.0 {
        let Next::Until(at) = run.next(now) else {
            panic!("no look planned");
        };
        now = at;
        look(&mut run, now);
        run.looked(now, Found::Still(Wait::Gone));
    }
    let Next::Until(at) = run.next(now) else {
        panic!("no look planned");
    };
    look(&mut run, at);
    run.looked(at, Found::Ready);
    for beat in 0..5 {
        send(&mut run, at + 500.0 + f64::from(beat) * 100.0);
    }
    assert_eq!(run.next(at + 1000.0), Next::Rest);
    assert_eq!(run.phase(), Phase::Ended(End::Limit));
    assert_eq!(run.status(at + 1000.0).stats.actions, 10);
}

#[test]
fn looks_every_quarter_and_later_every_five_seconds() {
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Edge));
    let mut now = 0.0;
    let mut gaps = Vec::new();
    for _ in 0..124 {
        let Next::Until(at) = run.next(now) else {
            panic!("no look planned");
        };
        gaps.push(at - now);
        now = at;
        look(&mut run, now);
        run.looked(now, Found::Still(Wait::Edge));
    }
    assert!(gaps[..120].iter().all(|gap| *gap == 250.0));
    assert!(gaps[120..].iter().all(|gap| *gap == 5000.0));
}

#[test]
fn the_reason_can_change_while_it_waits() {
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Sight));
    look(&mut run, 250.0);
    run.looked(250.0, Found::Still(Wait::Gone));
    assert_eq!(run.phase(), Phase::Waiting(Wait::Gone));
    look(&mut run, 500.0);
    run.looked(500.0, Found::Closed);
    assert_eq!(run.phase(), Phase::Ended(End::Closed));
    assert_eq!(run.next(501.0), Next::Rest);
}

#[test]
fn a_sequence_waits_at_the_missing_target() {
    let mut two = profile();
    two.mode = Mode::Sequence;
    two.targets.push(target('b', None, None));
    let step = |id: &str| Step::Click {
        target_id: Some(id.into()),
        button: None,
        interval_ms: None,
        repeat: 1,
    };
    two.sequence.steps = vec![step(&two.targets[0].id), step(&two.targets[1].id)];
    two.sequence.loops = 0;
    let mut run = start(&two);
    send(&mut run, 0.0);
    let order = click(&mut run, 100.0);
    assert_eq!(order.target, Some(1));
    run.clicked(order.ticket, 100.0, Outcome::Blocked(Wait::Gone));
    assert_eq!(look(&mut run, 350.0).target, Some(1));
    run.looked(350.0, Found::Ready);
    assert_eq!(click(&mut run, 850.0).target, Some(1));
}

#[test]
fn another_size_pauses_until_the_person_resumes() {
    let mut run = start(&profile());
    send(&mut run, 0.0);
    let order = click(&mut run, 100.0);
    run.clicked(order.ticket, 100.0, Outcome::Resized);
    assert_eq!(run.phase(), Phase::Paused(Pause::Resized));
    assert_eq!(run.next(60_000.0), Next::Rest);
    assert_eq!(
        run.phase(),
        Phase::Paused(Pause::Resized),
        "a pause has no hurry"
    );
    run.resume(70_000.0);
    assert_eq!(run.phase(), Phase::Running);
    let again = click(&mut run, 70_000.0);
    assert_eq!(again.target, order.target);
    run.clicked(again.ticket, 70_000.0, Outcome::Sent);
    assert_eq!(run.status(70_000.0).stats.actions, 2);
}

#[test]
fn a_gap_of_ten_seconds_pauses() {
    // Between two beats.
    let mut run = start(&profile());
    send(&mut run, 0.0);
    assert_eq!(run.next(50.0), Next::Until(100.0));
    assert_eq!(run.next(3_600_000.0), Next::Rest);
    assert_eq!(run.phase(), Phase::Paused(Pause::Slept));
    assert_eq!(run.status(3_600_000.0).stats.run_elapsed_ms, 50.0);
    // In the middle of a click, which still counts.
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 3_600_000.0, Outcome::Sent);
    assert_eq!(run.phase(), Phase::Paused(Pause::Slept));
    let status = run.status(3_600_000.0);
    assert_eq!(
        (status.stats.actions, status.stats.run_elapsed_ms),
        (1, 0.0)
    );
    // While it waits.
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Sight));
    assert_eq!(run.next(20_000.0), Next::Rest);
    assert_eq!(run.phase(), Phase::Paused(Pause::Slept));
    // A slow program is not a sleeping computer.
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 9000.0, Outcome::Sent);
    assert_eq!(run.phase(), Phase::Running);
}

#[test]
fn a_program_that_hangs_is_not_taken_for_a_sleep() {
    for outcome in [
        Outcome::Unsure(Wait::Silent),
        Outcome::Blocked(Wait::Silent),
    ] {
        let mut run = start(&profile());
        let order = click(&mut run, 0.0);
        run.clicked(order.ticket, 15_000.0, outcome);
        assert_eq!(run.phase(), Phase::Waiting(Wait::Silent));
        look(&mut run, 15_250.0);
        run.looked(27_000.0, Found::Still(Wait::Silent));
        assert_eq!(run.phase(), Phase::Waiting(Wait::Silent));
        look(&mut run, 27_250.0);
        run.looked(27_251.0, Found::Ready);
        assert_eq!(run.phase(), Phase::Running);
        // None of it counts as time of the run.
        assert!(run.status(27_751.0).stats.run_elapsed_ms < 1.0);
    }
    // Nothing hangs for so long.
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 60_001.0, Outcome::Unsure(Wait::Silent));
    assert_eq!(run.phase(), Phase::Paused(Pause::Slept));
}

#[test]
fn a_late_answer_counts_only_for_its_run() {
    let mut first = start(&profile());
    let mut second = start(&profile());
    let order = click(&mut first, 0.0);
    first.stop(1.0);
    assert_eq!(first.phase(), Phase::Ended(End::Person));
    second.clicked(order.ticket, 2.0, Outcome::Sent);
    assert_eq!(second.status(2.0).stats.actions, 0);
    first.clicked(order.ticket, 2.0, Outcome::Sent);
    assert_eq!(first.status(2.0).stats.actions, 1);
    assert_eq!(first.phase(), Phase::Ended(End::Person));
    first.clicked(order.ticket, 3.0, Outcome::Sent);
    assert_eq!(first.status(3.0).stats.actions, 1, "an answer counts once");
}

#[test]
fn stop_wins_over_everything() {
    for outcome in [
        Outcome::Skipped,
        Outcome::Blocked(Wait::Sight),
        Outcome::Unsure(Wait::Silent),
        Outcome::Later,
        Outcome::Locked,
        Outcome::Resized,
        Outcome::Closed,
        Outcome::Failed,
    ] {
        let mut run = start(&profile());
        let order = click(&mut run, 0.0);
        run.stop(5.0);
        run.clicked(order.ticket, 6.0, outcome);
        assert_eq!(run.phase(), Phase::Ended(End::Person), "{outcome:?}");
        run.resume(7.0);
        run.pause(8.0);
        assert_eq!(run.next(9.0), Next::Rest);
        assert_eq!(run.phase(), Phase::Ended(End::Person));
    }
}

#[test]
fn a_pause_during_a_click_keeps_its_beat() {
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.pause(1.0);
    run.clicked(order.ticket, 2.0, Outcome::Sent);
    assert_eq!(run.phase(), Phase::Paused(Pause::Person));
    assert_eq!(run.status(2.0).stats.actions, 1);
    run.resume(1000.0);
    assert_eq!(run.next(1000.0), Next::Until(1099.0));
    // Nothing was sent, and the person already paused.
    let order = click(&mut run, 1099.0);
    run.pause(1099.0);
    run.clicked(order.ticket, 1100.0, Outcome::Blocked(Wait::Sight));
    assert_eq!(run.phase(), Phase::Paused(Pause::Person));
    run.resume(2000.0);
    click(&mut run, 2000.0);
}

#[test]
fn the_reasons_to_end() {
    for (outcome, end) in [
        (Outcome::Closed, End::Closed),
        (Outcome::Failed, End::Failed),
    ] {
        let mut run = start(&profile());
        let order = click(&mut run, 0.0);
        run.clicked(order.ticket, 1.0, outcome);
        assert_eq!(run.phase(), Phase::Ended(end));
    }
    let mut run = start(&profile());
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Gone));
    look(&mut run, 250.0);
    run.looked(250.0, Found::Failed);
    assert_eq!(run.phase(), Phase::Ended(End::Failed));
}

#[test]
fn tells_each_fact_once() {
    let mut run = start(&profile());
    assert_eq!(run.notice(0.0), None);
    let order = click(&mut run, 0.0);
    run.clicked(order.ticket, 0.0, Outcome::Blocked(Wait::Sight));
    assert_eq!(
        run.notice(9_999.0),
        None,
        "a short wait is not worth a notice"
    );
    assert_eq!(run.notice(10_000.0), Some(Notice::Waiting(Wait::Sight)));
    assert_eq!(run.notice(10_001.0), None);
    run.pause(10_002.0);
    assert_eq!(run.notice(10_003.0), None, "the person did it");
    run.resume(10_004.0);
    let order = click(&mut run, 10_004.0);
    run.clicked(order.ticket, 10_004.0, Outcome::Resized);
    assert_eq!(run.notice(10_005.0), Some(Notice::Paused(Pause::Resized)));
    assert_eq!(run.notice(10_006.0), None);
    run.resume(10_007.0);
    let order = click(&mut run, 10_007.0);
    run.clicked(order.ticket, 10_007.0, Outcome::Closed);
    assert_eq!(run.notice(10_008.0), Some(Notice::Ended(End::Closed)));
    assert_eq!(run.notice(10_009.0), None);

    let mut stopped = start(&profile());
    stopped.stop(1.0);
    assert_eq!(stopped.notice(2.0), None);
}

#[test]
fn the_answer_of_a_single_click_has_a_name() {
    let answers = [
        (Outcome::Sent, "sent"),
        (Outcome::Skipped, "skipped"),
        (Outcome::Blocked(Wait::Sight), "sight"),
        (Outcome::Blocked(Wait::Edge), "edge"),
        (Outcome::Blocked(Wait::Gone), "gone"),
        (Outcome::Unsure(Wait::Silent), "silent"),
        (Outcome::Blocked(Wait::Away), "away"),
        (Outcome::Blocked(Wait::Administrator), "administrator"),
        (Outcome::Later, "later"),
        (Outcome::Locked, "locked"),
        (Outcome::Resized, "resized"),
        (Outcome::Closed, "closed"),
        (Outcome::Failed, "failed"),
    ];
    for (outcome, name) in answers {
        assert_eq!(outcome.name(), name);
    }
}
