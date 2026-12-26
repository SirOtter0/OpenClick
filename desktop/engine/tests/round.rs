mod common;

use common::{place, profile};
use engine::model::{Area, At, Button, ControlSpec, Mode, Place, Spot, Step, Target, Way};
use engine::round::{Ask, Round, along, aside, wanted};
use engine::rules::Method;

/// Each identifier is another control of the same program.
fn control(id: &str) -> Place {
    let area = Area {
        x: 10,
        y: 10,
        width: 50,
        height: 20,
    };
    Place {
        control: Some(ControlSpec {
            kind: 50_000,
            id: id.into(),
            area,
        }),
        ..place()
    }
}

/// Nothing that can be pressed, only a place.
fn point(x: i32) -> Place {
    Place {
        point: Spot { x, y: 9 },
        control: None,
        ..place()
    }
}

fn target(id: &str, place: Place) -> Target {
    Target {
        id: id.into(),
        place,
        way: Way::Auto,
        button: None,
        interval_ms: None,
    }
}

fn show(window: isize, targets: &[&str], at: usize, of: usize) -> Ask {
    Ask::Show {
        window,
        targets: targets.iter().map(|id| (*id).to_owned()).collect(),
        at,
        of,
    }
}

#[test]
fn asks_once_for_all_that_is_in_a_window() {
    let mut round = Round::new(
        &[],
        vec![
            (target("a", control("cookie")), vec![1]),
            (target("b", control("upgrade")), vec![1]),
            (target("c", control("other")), vec![2]),
        ],
    );
    assert_eq!(round.ask(), show(1, &["a", "b"], 1, 1));
    round.answer(true);
    assert_eq!(round.ask(), show(2, &["c"], 1, 1));
    round.answer(true);
    assert_eq!(round.ask(), Ask::Ready);
}

#[test]
fn goes_through_the_windows_until_the_person_says_yes() {
    let mut round = Round::new(&[], vec![(target("a", control("cookie")), vec![4, 5, 6])]);
    assert_eq!(round.ask(), show(4, &["a"], 1, 3));
    round.answer(false);
    assert_eq!(round.ask(), show(5, &["a"], 2, 3));
    round.answer(false);
    assert_eq!(round.ask(), show(6, &["a"], 3, 3));
    // After the last one comes the first again.
    round.answer(false);
    assert_eq!(round.ask(), show(4, &["a"], 1, 3));
    round.answer(false);
    round.answer(true);
    assert_eq!(round.ask(), Ask::Ready);
}

#[test]
fn says_what_is_nowhere_before_it_asks_anything() {
    let round = Round::new(
        &[],
        vec![
            (target("a", control("cookie")), vec![1]),
            (target("b", control("upgrade")), vec![]),
        ],
    );
    assert_eq!(round.ask(), Ask::Missing("b".into()));
}

#[test]
fn gives_equal_targets_a_window_each() {
    // The same game twice, for example with two accounts.
    let twins = || {
        vec![
            (target("a", control("cookie")), vec![1, 2]),
            (target("b", control("cookie")), vec![1, 2]),
        ]
    };
    let mut round = Round::new(&[], twins());
    assert_eq!(round.ask(), show(1, &["a"], 1, 2));
    round.answer(false);
    assert_eq!(round.ask(), show(2, &["a"], 2, 2));
    round.answer(true);
    // The one that nobody has yet comes first.
    assert_eq!(round.ask(), show(1, &["b"], 1, 2));
    round.answer(false);
    assert_eq!(round.ask(), show(2, &["b"], 2, 2));
    round.answer(false);
    round.answer(true);
    assert_eq!(round.ask(), Ask::Ready);

    // One of them was never lost.
    let held = [(target("a", control("cookie")), 1)];
    let round = Round::new(&held, twins().split_off(1));
    assert_eq!(round.ask(), show(2, &["b"], 1, 2));
}

#[test]
fn equal_targets_share_the_only_window() {
    // For example one for the left button and one for the right.
    let mut round = Round::new(
        &[],
        vec![
            (target("a", point(5)), vec![7]),
            (target("b", point(5)), vec![7]),
        ],
    );
    assert_eq!(round.ask(), show(7, &["a", "b"], 1, 1));
    round.answer(true);
    assert_eq!(round.ask(), Ask::Ready);
}

#[test]
fn other_places_are_not_equal() {
    let elsewhere = Place {
        program: "other.exe".into(),
        ..control("cookie")
    };
    let nameless = |x: i32| {
        let mut place = control("");
        if let Some(control) = &mut place.control {
            control.area.x = x;
        }
        place
    };
    for (one, two) in [
        (point(5), point(6)),
        (point(5), control("cookie")),
        (control("cookie"), elsewhere),
        (nameless(10), nameless(70)),
    ] {
        let round = Round::new(
            &[],
            vec![
                (target("a", one), vec![1, 2]),
                (target("b", two), vec![1, 2]),
            ],
        );
        assert_eq!(round.ask(), show(1, &["a", "b"], 1, 2));
    }
}

#[test]
fn a_window_can_turn_out_to_be_none() {
    let mut round = Round::new(&[], vec![(target("a", control("cookie")), vec![4, 5])]);
    round.drop_window(4);
    assert_eq!(round.ask(), show(5, &["a"], 1, 1));
    round.drop_window(5);
    assert_eq!(round.ask(), Ask::Missing("a".into()));

    // It goes on with the next one, also in the second time around.
    let mut round = Round::new(&[], vec![(target("a", control("cookie")), vec![4, 5, 6])]);
    for _ in 0..4 {
        round.answer(false);
    }
    assert_eq!(round.ask(), show(5, &["a"], 2, 3));
    round.drop_window(5);
    assert_eq!(round.ask(), show(6, &["a"], 2, 2));
}

#[test]
fn nothing_to_find_is_ready() {
    assert_eq!(Round::new(&[], vec![]).ask(), Ask::Ready);
}

#[test]
fn a_run_needs_its_targets_and_one_click_only_its_own() {
    let mut profile = profile();
    let id = |letter: char| letter.to_string().repeat(24);
    profile
        .targets
        .push(common::target('b', Some(Button::Right), None));
    let needs = |profile: &engine::model::Profile, only: Option<&str>| {
        let all = wanted(profile, only).into_iter();
        all.map(|(target, method)| (target.id, method))
            .collect::<Vec<_>>()
    };
    let (a, b) = (id('a'), id('b'));
    let both = [(a.clone(), Method::Press), (b.clone(), Method::Point)];
    assert_eq!(needs(&profile, None), both);
    assert_eq!(needs(&profile, Some(&b)), both[1..]);
    assert_eq!(needs(&profile, Some("nobody")), []);

    // A step with the right button needs the place of the target too, and what no step uses
    // is not looked for.
    let step = |button| Step::Click {
        target_id: Some(a.clone()),
        button,
        interval_ms: None,
        repeat: 1,
    };
    profile.mode = Mode::Sequence;
    profile.sequence.steps = vec![step(None), step(Some(Button::Right))];
    assert_eq!(needs(&profile, None), [(a.clone(), Method::Point)]);
    assert_eq!(needs(&profile, Some(&a)), [(a.clone(), Method::Press)]);
    profile.sequence.steps = vec![step(None)];
    assert_eq!(needs(&profile, None), [(a.clone(), Method::Press)]);
    // A step that names none clicks the first one.
    profile.sequence.steps = vec![Step::Click {
        target_id: None,
        button: Some(Button::Right),
        interval_ms: None,
        repeat: 1,
    }];
    assert_eq!(needs(&profile, None), [(a, Method::Point)]);
    // Nothing has to be found for the pointer.
    profile.at = At::Pointer;
    assert_eq!(needs(&profile, None), []);
    profile.mode = Mode::Click;
    assert_eq!(needs(&profile, None), []);
}

const DESK: Area = Area {
    x: 0,
    y: 0,
    width: 1920,
    height: 1040,
};

fn panel(x: i32, y: i32) -> Area {
    Area {
        x,
        y,
        width: 410,
        height: 680,
    }
}

fn mark(x: i32, y: i32) -> Area {
    Area {
        x,
        y,
        width: 200,
        height: 200,
    }
}

#[test]
fn the_panel_makes_room_for_what_is_marked() {
    // Nothing is below it.
    assert_eq!(aside(panel(755, 180), &[mark(100, 100)], DESK), None);
    // It goes to the side with the shorter way.
    let there = aside(panel(755, 180), &[mark(800, 400)], DESK);
    assert_eq!(there, Some(Spot { x: 1016, y: 180 }));
    let there = aside(panel(755, 180), &[mark(1000, 400)], DESK);
    assert_eq!(there, Some(Spot { x: 574, y: 180 }));
    // There is no room on that side.
    let there = aside(panel(1400, 180), &[mark(1500, 400)], DESK);
    assert_eq!(there, Some(Spot { x: 1074, y: 180 }));
    // Between two marks.
    let there = aside(panel(500, 180), &[mark(300, 400), mark(1000, 400)], DESK);
    assert_eq!(there, Some(Spot { x: 516, y: 180 }));
}

#[test]
fn the_panel_stays_where_nothing_would_be_better() {
    // It is on another screen, or everything is marked.
    let everything = Area { ..DESK };
    assert_eq!(aside(panel(2000, 100), &[everything], DESK), None);
    assert_eq!(aside(panel(755, 180), &[everything], DESK), None);
}

#[test]
fn the_panel_can_go_up_or_down() {
    let wide = Area {
        width: 1900,
        ..mark(10, 100)
    };
    let there = aside(panel(755, 180), &[wide], DESK);
    assert_eq!(there, Some(Spot { x: 755, y: 316 }));
    // A screen that is not the first one can begin anywhere.
    let left = Area { x: -1920, ..DESK };
    let there = aside(panel(-1900, 0), &[mark(-1800, 100)], left);
    assert_eq!(there, Some(Spot { x: -1584, y: 0 }));
}

#[test]
fn a_point_goes_along_with_its_control() {
    let old = mark(100, 100);
    let point = Spot { x: 150, y: 250 };
    assert_eq!(along(point, old, old), point);
    assert_eq!(along(point, old, mark(300, 50)), Spot { x: 350, y: 200 });
    let larger = Area {
        width: 400,
        height: 100,
        ..mark(0, 0)
    };
    assert_eq!(along(point, old, larger), Spot { x: 100, y: 75 });
    // It never leaves the control.
    let corner = Spot { x: 299, y: 299 };
    let tiny = Area {
        width: 2,
        height: 1,
        ..mark(5, 6)
    };
    assert_eq!(along(corner, old, tiny), Spot { x: 6, y: 6 });
    let flat = Area { width: 0, ..old };
    assert_eq!(along(point, flat, old), Spot { x: 299, y: 250 });
}
