mod common;

use common::{profile, target};
use engine::model::{At, Fault, Limit, Target};
use engine::run::{End, Found, Notice, Order, Outcome, Pause, Phase, Wait};
use engine::runner::{Clock, Event, Hand, Runner};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::sleep;
use std::time::{Duration, Instant};

struct Real(Instant);

impl Clock for Real {
    fn now(&self) -> f64 {
        self.0.elapsed().as_secs_f64() * 1000.0
    }
}

fn clock() -> Real {
    Real(Instant::now())
}

/// Writes down each click and answers what the test wants.
struct Script<F> {
    log: Arc<Mutex<Vec<Instant>>>,
    answer: F,
    looks: Vec<Found>,
}

impl<F: FnMut(Option<&Target>, &Order) -> Outcome> Hand for Script<F> {
    fn click(&mut self, target: Option<&Target>, order: &Order) -> Outcome {
        self.log.lock().expect("the log").push(Instant::now());
        (self.answer)(target, order)
    }
    fn look(&mut self, _: Option<&Target>, _: &Order) -> Found {
        self.looks.pop().unwrap_or(Found::Ready)
    }
}

type Log = Arc<Mutex<Vec<Instant>>>;

fn runner<F>(answer: F) -> (Runner<Script<F>>, Log, Receiver<Event>)
where
    F: FnMut(Option<&Target>, &Order) -> Outcome + Send + 'static,
{
    let log = Log::default();
    let (tell, told) = channel();
    let hand = Script {
        log: log.clone(),
        answer,
        looks: vec![Found::Still(Wait::Sight), Found::Still(Wait::Gone)],
    };
    let runner = Runner::new(
        clock(),
        move || hand,
        move |event| {
            let _ = tell.send(event);
        },
    );
    (runner, log, told)
}

fn phase<H: Hand + 'static>(runner: &Runner<H>) -> Option<Phase> {
    runner.status().map(|status| status.phase)
}

/// Waits until it is so, at most three seconds.
fn until(what: &str, mut so: impl FnMut() -> bool) {
    let begin = Instant::now();
    while !so() {
        assert!(begin.elapsed() < Duration::from_secs(3), "never: {what}");
        sleep(Duration::from_millis(2));
    }
}

#[test]
fn keeps_the_pace() {
    let (runner, log, _told) = runner(|_, _| Outcome::Sent);
    let mut fast = profile();
    fast.interval_ms = 10.0;
    fast.limit = Limit::Duration { value: 1000 };
    assert_eq!(phase(&runner), None);
    runner.start(&fast).expect("a run");
    until("the limit", || {
        phase(&runner) == Some(Phase::Ended(End::Limit))
    });
    let log = log.lock().expect("the log");
    assert!((95..=101).contains(&log.len()), "{} clicks", log.len());
    let closest = log.windows(2).map(|two| two[1] - two[0]).min();
    assert!(
        closest > Some(Duration::from_millis(4)),
        "{closest:?} between two clicks"
    );
}

#[test]
fn the_hand_gets_the_target_or_none_for_the_pointer() {
    let (send, clicked) = channel();
    let (runner, _log, _told) = runner(move |target, order| {
        let id = target.map(|target| target.id.clone());
        send.send((id, order.target)).expect("the test");
        Outcome::Sent
    });
    let mut one = profile();
    one.limit = Limit::Count { value: 1 };
    one.targets.insert(0, target('b', None, None));
    runner.start(&one).expect("a run");
    assert_eq!(clicked.recv(), Ok((Some("b".repeat(24)), Some(0))));
    until("the end", || {
        phase(&runner) == Some(Phase::Ended(End::Limit))
    });
    one.at = At::Pointer;
    runner.start(&one).expect("a run");
    assert_eq!(clicked.recv(), Ok((None, None)));
    assert_eq!(runner.status().map(|status| status.at), Some(At::Pointer));
}

#[test]
fn stop_counts_at_once_while_a_click_hangs() {
    let (release, held): (Sender<()>, Receiver<()>) = channel();
    let (runner, log, _told) = runner(move |_, _| {
        let _ = held.recv();
        Outcome::Sent
    });
    runner.start(&profile()).expect("a run");
    until("a click", || log.lock().expect("the log").len() == 1);
    let begin = Instant::now();
    runner.stop();
    assert_eq!(phase(&runner), Some(Phase::Ended(End::Person)));
    assert!(begin.elapsed() < Duration::from_millis(50));
    // A new run can begin, and the old click does not count for it.
    runner.start(&profile()).expect("another run");
    release.send(()).expect("the hand");
    until("a second click", || log.lock().expect("the log").len() == 2);
    assert_eq!(runner.status().expect("a status").stats.actions, 0);
    release.send(()).expect("the hand");
    until("it counts", || {
        runner.status().expect("a status").stats.actions == 1
    });
}

#[test]
fn no_click_after_stop() {
    let (runner, log, _told) = runner(|_, _| Outcome::Sent);
    let mut fast = profile();
    fast.interval_ms = 10.0;
    for _ in 0..10 {
        runner.start(&fast).expect("a run");
        sleep(Duration::from_millis(35));
        runner.stop();
        // One can be on its way.
        let sent = log.lock().expect("the log").len();
        sleep(Duration::from_millis(30));
        let later = log.lock().expect("the log").len();
        assert!(later <= sent + 1, "{sent} and then {later}");
    }
}

#[test]
fn one_run_at_a_time() {
    let (runner, _log, _told) = runner(|_, _| Outcome::Sent);
    runner.start(&profile()).expect("a run");
    assert_eq!(runner.start(&profile()), Err(Fault::Busy));
    runner.pause();
    assert_eq!(phase(&runner), Some(Phase::Paused(Pause::Person)));
    assert_eq!(runner.start(&profile()), Err(Fault::Busy));
    runner.stop();
    runner.start(&profile()).expect("another run");
}

#[test]
fn refuses_what_it_cannot_run() {
    let (runner, _log, _told) = runner(|_, _| Outcome::Sent);
    let mut empty = profile();
    empty.targets.clear();
    assert_eq!(runner.start(&empty), Err(Fault::Empty));
    let mut fast = profile();
    fast.interval_ms = 1.0;
    assert_eq!(runner.start(&fast), Err(Fault::Range));
    assert_eq!(phase(&runner), None);
}

#[test]
fn jobs_and_runs_exclude_each_other() {
    let (runner, log, _told) = runner(|_, _| Outcome::Sent);
    let runner = Arc::new(runner);
    let (release, held): (Sender<()>, Receiver<()>) = channel();
    let (began, begun) = channel();
    let other = runner.clone();
    let job = std::thread::spawn(move || {
        other.with(move |_| {
            began.send(()).expect("the test");
            held.recv().expect("the test");
            7
        })
    });
    begun.recv().expect("the job");
    assert_eq!(runner.start(&profile()), Err(Fault::Busy));
    assert_eq!(runner.with(|_| ()), Err(Fault::Busy));
    release.send(()).expect("the job");
    assert_eq!(job.join().expect("the job"), Ok(7));

    runner.start(&profile()).expect("a run");
    assert_eq!(runner.with(|_| ()), Err(Fault::Busy));
    runner.pause();
    until("the hand is free", || runner.with(|_| ()) == Ok(()));
    let before = log.lock().expect("the log").len();
    runner.resume();
    until("it goes on", || log.lock().expect("the log").len() > before);
}

#[test]
fn a_panic_ends_the_run_and_not_the_thread() {
    let mut first = true;
    let (runner, log, told) = runner(move |_, _| {
        assert!(!std::mem::take(&mut first), "on purpose");
        Outcome::Sent
    });
    runner.start(&profile()).expect("a run");
    until("the end", || {
        phase(&runner) == Some(Phase::Ended(End::Failed))
    });
    until("a notice", || {
        told.try_iter()
            .any(|event| event == Event::Notice(Notice::Ended(End::Failed)))
    });
    assert_eq!(
        runner.with(|_| -> u8 { panic!("on purpose") }),
        Err(Fault::Failed)
    );
    assert_eq!(runner.with(|_| 1), Ok(1));
    runner.start(&profile()).expect("another run");
    until("clicks", || log.lock().expect("the log").len() > 2);
}

#[test]
fn goes_on_by_itself_after_a_wait() {
    let mut first = true;
    let (runner, log, told) = runner(move |_, _| {
        if std::mem::take(&mut first) {
            Outcome::Blocked(Wait::Sight)
        } else {
            Outcome::Sent
        }
    });
    runner.start(&profile()).expect("a run");
    until("a wait", || {
        phase(&runner) == Some(Phase::Waiting(Wait::Gone))
    });
    until("clicks", || log.lock().expect("the log").len() > 2);
    assert_eq!(phase(&runner), Some(Phase::Running));
    let clicks = log.lock().expect("the log").clone();
    assert!(
        clicks[1] - clicks[0] >= Duration::from_millis(1250),
        "three looks and a moment"
    );
    runner.stop();
    until("quiet", || told.try_iter().last() == Some(Event::Changed));
}

#[test]
fn tells_changes_without_holding_the_lock() {
    type Runs = Runner<Script<fn(Option<&Target>, &Order) -> Outcome>>;
    let own: Arc<OnceLock<Runs>> = Arc::default();
    let seen = Arc::new(Mutex::new(Vec::new()));
    let (inside, phases) = (own.clone(), seen.clone());
    let made = Runner::new(
        clock(),
        || Script {
            log: Log::default(),
            answer: (|_, _| Outcome::Closed) as fn(Option<&Target>, &Order) -> Outcome,
            looks: Vec::new(),
        },
        move |event| {
            let status = inside.get().and_then(Runner::status).expect("a status");
            phases.lock().expect("the list").push((event, status.phase));
        },
    );
    assert!(own.set(made).is_ok());
    let runner = own.get().expect("the runner");
    let mut two = profile();
    two.targets.push(target('b', None, None));
    two.delay_ms = 50;
    runner.start(&two).expect("a run");
    until("the end", || seen.lock().expect("the list").len() == 3);
    assert_eq!(
        *seen.lock().expect("the list"),
        [
            (Event::Changed, Phase::Running),
            (Event::Changed, Phase::Ended(End::Closed)),
            (
                Event::Notice(Notice::Ended(End::Closed)),
                Phase::Ended(End::Closed)
            ),
        ]
    );
}
