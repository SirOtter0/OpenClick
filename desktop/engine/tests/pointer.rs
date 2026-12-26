use engine::model::Spot;
use engine::pointer::{Pointer, Sight, Turn};
use engine::run::Wait;

/// The pointer rests here, and the person does nothing.
fn at(x: i32, y: i32) -> Sight {
    Sight {
        place: Spot { x, y },
        barred: None,
        keys: false,
        button: false,
    }
}

fn barred(wait: Wait) -> Sight {
    Sight {
        barred: Some(wait),
        ..at(0, 0)
    }
}

fn keys() -> Sight {
    Sight {
        keys: true,
        ..at(0, 0)
    }
}

const AWAY: Turn = Turn::Wait(Wait::Away);

#[test]
fn clicks_at_once_and_while_the_pointer_moves() {
    let mut pointer = Pointer::default();
    for beat in 0..20 {
        let sight = at(beat * 50, 0);
        assert_eq!(
            pointer.turn(1, &sight, f64::from(beat) * 100.0),
            Turn::Click
        );
    }
}

#[test]
fn after_openclick_the_pointer_has_to_rest() {
    let mut pointer = Pointer::default();
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 0.0), AWAY);
    // On the way to the game.
    for step in 1..=10 {
        let now = f64::from(step) * 50.0;
        assert_eq!(pointer.turn(1, &at(step * 40, 0), now), AWAY);
    }
    // A hand is never quite still.
    assert_eq!(pointer.turn(1, &at(404, 3), 550.0), AWAY);
    assert_eq!(pointer.turn(1, &at(398, -2), 750.0), AWAY);
    assert_eq!(pointer.turn(1, &at(401, 1), 799.0), AWAY);
    assert_eq!(pointer.turn(1, &at(401, 1), 800.0), Turn::Click);
    // From now on it can move, until it comes back.
    assert_eq!(pointer.turn(1, &at(900, 0), 900.0), Turn::Click);
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 1000.0), AWAY);
    assert_eq!(pointer.turn(1, &at(900, 0), 1100.0), AWAY);
}

#[test]
fn what_was_behind_the_panel_gets_no_click() {
    let mut pointer = Pointer::default();
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 0.0), AWAY);
    // The person has closed the panel, and the pointer is over the window behind it. It could
    // be over the button that closes that one.
    for beat in 1..100 {
        let now = f64::from(beat) * 50.0;
        assert_eq!(pointer.turn(1, &at(beat % 4, 0), now), AWAY);
    }
    // Now the person takes it somewhere.
    assert_eq!(pointer.turn(1, &at(60, 0), 5000.0), AWAY);
    assert_eq!(pointer.turn(1, &at(60, 0), 5300.0), Turn::Click);
}

#[test]
fn a_notice_over_the_pointer_only_interrupts() {
    let mut pointer = Pointer::default();
    assert_eq!(pointer.turn(1, &at(3, 0), 0.0), Turn::Click);
    // Windows tells something exactly there, and nobody is at the computer.
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 100.0), AWAY);
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 5000.0), AWAY);
    assert_eq!(pointer.turn(1, &at(0, 0), 5050.0), AWAY);
    assert_eq!(pointer.turn(1, &at(0, 0), 5299.0), AWAY);
    assert_eq!(pointer.turn(1, &at(0, 0), 5300.0), Turn::Click);
}

#[test]
fn a_slow_move_is_no_rest() {
    let mut pointer = Pointer::default();
    pointer.turn(1, &barred(Wait::Away), 0.0);
    // Three pixels in a twentieth of a second.
    for step in 1..100 {
        let now = f64::from(step) * 50.0;
        assert_eq!(pointer.turn(1, &at(step * 3, 0), now), AWAY, "{now}");
    }
}

#[test]
fn says_why_nothing_can_be_clicked_there() {
    let mut pointer = Pointer::default();
    let administrator = Turn::Wait(Wait::Administrator);
    assert_eq!(
        pointer.turn(1, &barred(Wait::Administrator), 0.0),
        administrator
    );
    assert_eq!(pointer.turn(1, &at(300, 0), 50.0), AWAY);
}

#[test]
fn a_button_of_the_person_goes_first() {
    let mut pointer = Pointer::default();
    let held = Sight {
        button: true,
        ..at(0, 0)
    };
    assert_eq!(pointer.turn(1, &at(0, 0), 0.0), Turn::Click);
    for beat in 1..100 {
        assert_eq!(
            pointer.turn(1, &held, f64::from(beat) * 100.0),
            Turn::Later,
            "as long as it takes"
        );
    }
    assert_eq!(pointer.turn(1, &at(0, 0), 10_000.0), Turn::Click);
}

#[test]
fn a_key_can_be_the_beginning_of_a_shortcut() {
    let mut pointer = Pointer::default();
    assert_eq!(pointer.turn(1, &at(0, 0), 0.0), Turn::Click);
    assert_eq!(pointer.turn(1, &keys(), 100.0), Turn::Later);
    assert_eq!(pointer.turn(1, &keys(), 599.0), Turn::Later);
    // Somebody sneaks in a game.
    assert_eq!(pointer.turn(1, &keys(), 600.0), Turn::Click);
    assert_eq!(pointer.turn(1, &keys(), 700.0), Turn::Click);
    // The next time counts from its own beginning.
    assert_eq!(pointer.turn(1, &at(0, 0), 800.0), Turn::Click);
    assert_eq!(pointer.turn(1, &keys(), 900.0), Turn::Later);
    // Also if the key goes up while the pointer is elsewhere.
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 1000.0), AWAY);
    assert_eq!(pointer.turn(1, &keys(), 1600.0), Turn::Later);
    assert_eq!(pointer.turn(1, &keys(), 2100.0), Turn::Click);
}

#[test]
fn begins_when_the_keys_of_the_shortcut_are_up() {
    let mut pointer = Pointer::default();
    assert_eq!(pointer.turn(1, &keys(), 0.0), Turn::Later);
    assert_eq!(pointer.turn(1, &keys(), 1500.0), Turn::Later);
    assert_eq!(pointer.turn(1, &at(0, 0), 1510.0), Turn::Click);
    // Now it is any other key.
    assert_eq!(pointer.turn(1, &keys(), 1600.0), Turn::Later);
    assert_eq!(pointer.turn(1, &keys(), 2100.0), Turn::Click);
    // A key that is stuck does not hold it forever.
    assert_eq!(pointer.turn(2, &keys(), 3000.0), Turn::Later);
    assert_eq!(pointer.turn(2, &keys(), 4999.0), Turn::Later);
    assert_eq!(pointer.turn(2, &keys(), 5000.0), Turn::Click);
}

#[test]
fn another_start_forgets_the_last_one() {
    let mut pointer = Pointer::default();
    // It was stopped in the panel.
    assert_eq!(pointer.turn(1, &barred(Wait::Away), 0.0), AWAY);
    // The shortcut starts it where the pointer is.
    assert_eq!(pointer.turn(2, &at(500, 0), 60_000.0), Turn::Click);
}
