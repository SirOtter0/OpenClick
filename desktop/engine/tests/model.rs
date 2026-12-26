mod common;

use common::{profile, target};
use engine::model::{At, Fault, Library, Mode, Profile, Step, Told};
use serde_json::{Value, json};

const SAMPLE: &str = include_str!("../../shared/library.json");

/// JSON from JavaScript has no difference between 100 and 100.0.
fn numbers(value: Value) -> Value {
    match value {
        Value::Number(n) => json!(n.as_f64().expect("a finite number")),
        Value::Array(items) => items.into_iter().map(numbers).collect(),
        Value::Object(fields) => fields.into_iter().map(|(k, v)| (k, numbers(v))).collect(),
        other => other,
    }
}

fn sample() -> Value {
    serde_json::from_str(SAMPLE).expect("the sample is JSON")
}

/// The sample with one value replaced, as `check` sees it.
fn with(pointer: &str, value: Value) -> Result<(), Fault> {
    let mut data = sample();
    *data.pointer_mut(pointer).expect(pointer) = value;
    serde_json::from_value::<Library>(data)
        .map_err(|_| Fault::Invalid)?
        .check()
}

#[test]
fn the_sample_survives_a_round_trip() {
    let library: Library = serde_json::from_str(SAMPLE).expect("the sample is a library");
    assert_eq!(library.check(), Ok(()));
    let back = serde_json::to_value(&library).expect("a library is JSON");
    assert_eq!(numbers(back), numbers(sample()));
}

#[test]
fn a_fresh_library_is_valid() {
    let library = Library::fresh();
    assert_eq!(library.check(), Ok(()));
    assert_eq!(library.profiles.len(), 1);
    let profile = library.active();
    assert_eq!(profile.name, "Default");
    assert!(profile.targets.is_empty());
    assert_eq!(profile.interval_ms, 100.0);
    assert_eq!(library.keys.stop, "Control+Shift+F8");
    assert_eq!(library.keys.toggle.as_deref(), Some("Control+Shift+F7"));
    assert_eq!(profile.at, At::Targets);
    assert_eq!(library.told, Told::default());
}

#[test]
fn accepts_the_edges() {
    let long = "n".repeat(60);
    for (pointer, value) in [
        ("/profiles/0/intervalMs", json!(10)),
        ("/profiles/0/intervalMs", json!(86_400_000)),
        ("/profiles/0/name", json!(long)),
        ("/profiles/0/targets/0/place/control/id", json!("")),
        ("/profiles/0/targets/0/place/point/x", json!(-100_000)),
        ("/profiles/1/sequence/steps/1/ms", json!(1)),
        ("/profiles/1/limit/value", json!(604_800_000)),
        ("/keys/toggle", Value::Null),
        ("/keys/toggle", json!("Super+KeyJ")),
        ("/profiles/0/at", json!("pointer")),
        ("/profiles/1/sequence/steps/0/targetId", Value::Null),
    ] {
        assert_eq!(with(pointer, value.clone()), Ok(()), "{pointer} {value}");
    }
}

#[test]
fn refuses_what_the_panel_never_writes() {
    let target = sample()["profiles"][0]["targets"][0].clone();
    let profile = sample()["profiles"][0].clone();
    let step = sample()["profiles"][1]["sequence"]["steps"][1].clone();
    for (pointer, value, fault) in [
        ("/schema", json!(2), Fault::Version),
        ("/active", json!("00000000000000000000000d"), Fault::Invalid),
        ("/profiles", json!([]), Fault::Invalid),
        (
            "/profiles",
            json!(vec![profile.clone(); 51]),
            Fault::Capacity,
        ),
        ("/profiles", json!([profile, profile]), Fault::Invalid),
        (
            "/profiles/0/id",
            json!("0000000000000000000000AA"),
            Fault::Invalid,
        ),
        ("/profiles/0/name", json!(""), Fault::Invalid),
        ("/profiles/0/name", json!(" a"), Fault::Invalid),
        ("/profiles/0/name", json!("a\u{202e}b"), Fault::Invalid),
        ("/profiles/0/name", json!("a\nb"), Fault::Invalid),
        ("/profiles/0/name", json!("n".repeat(61)), Fault::Invalid),
        ("/profiles/0/mode", json!("macro"), Fault::Invalid),
        ("/profiles/0/at", json!("cursor"), Fault::Invalid),
        ("/profiles/0/at", Value::Null, Fault::Invalid),
        ("/told", json!(true), Fault::Invalid),
        ("/profiles/0/intervalMs", json!(9.9), Fault::Range),
        ("/profiles/0/intervalMs", json!(86_400_001), Fault::Range),
        ("/profiles/0/intervalMs", Value::Null, Fault::Invalid),
        ("/profiles/0/delayMs", json!(86_400_001), Fault::Range),
        ("/profiles/0/delayMs", json!(1.5), Fault::Invalid),
        (
            "/profiles/0/limit",
            json!({"kind": "count", "value": 0}),
            Fault::Range,
        ),
        (
            "/profiles/0/limit",
            json!({"kind": "count", "value": 1_000_000_001}),
            Fault::Range,
        ),
        ("/profiles/1/limit/value", json!(604_800_001), Fault::Range),
        (
            "/profiles/0/targets",
            json!(vec![target.clone(); 257]),
            Fault::Capacity,
        ),
        (
            "/profiles/0/targets",
            json!([target, target]),
            Fault::Invalid,
        ),
        ("/profiles/1/targets/0/intervalMs", json!(9), Fault::Range),
        (
            "/profiles/0/targets/0/place/program",
            json!("C:\\a.exe"),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/program",
            json!(""),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/program",
            json!("a\u{0}.exe"),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/window/kind",
            json!(""),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/window/inner",
            json!("k".repeat(257)),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/window/width",
            json!(0),
            Fault::Range,
        ),
        (
            "/profiles/0/targets/0/place/window/dpi",
            json!(1000),
            Fault::Range,
        ),
        (
            "/profiles/0/targets/0/place/point/x",
            json!(100_001),
            Fault::Range,
        ),
        (
            "/profiles/0/targets/0/place/point/x",
            json!(3_000_000_000_u32),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/control/id",
            json!("a\u{7}"),
            Fault::Invalid,
        ),
        (
            "/profiles/0/targets/0/place/control/type",
            json!(-1),
            Fault::Range,
        ),
        (
            "/profiles/0/targets/0/place/control/area/height",
            json!(0),
            Fault::Range,
        ),
        (
            "/profiles/0/targets/0/place/title",
            json!("x"),
            Fault::Invalid,
        ),
        (
            "/profiles/1/sequence/steps/0/targetId",
            json!("0000000000000000000000a1"),
            Fault::Invalid,
        ),
        (
            "/profiles/1/sequence/steps/0/repeat",
            json!(0),
            Fault::Range,
        ),
        (
            "/profiles/1/sequence/steps/0/repeat",
            json!(1_000_001),
            Fault::Range,
        ),
        ("/profiles/1/sequence/steps/1/ms", json!(0), Fault::Range),
        (
            "/profiles/1/sequence/steps",
            json!(vec![step; 2001]),
            Fault::Capacity,
        ),
        ("/profiles/1/sequence/loops", json!(1_000_001), Fault::Range),
        ("/theme", json!("pink"), Fault::Invalid),
        ("/language", json!("fr"), Fault::Invalid),
        ("/keys/stop", json!("F8"), Fault::Invalid),
        ("/keys/stop", json!("Shift+KeyA"), Fault::Invalid),
        ("/keys/stop", json!("Control+Control+F8"), Fault::Invalid),
        ("/keys/stop", json!("Control+"), Fault::Invalid),
        ("/keys/stop", json!("Control+Shift"), Fault::Invalid),
        ("/keys/toggle", json!("Control+Shift+F8"), Fault::Invalid),
        ("/extra", json!(1), Fault::Invalid),
    ] {
        let mut data = sample();
        let (parent, key) = pointer.rsplit_once('/').expect("a pointer");
        let place = data.pointer_mut(parent).expect(parent);
        match place {
            Value::Array(items) => items[key.parse::<usize>().expect(key)] = value.clone(),
            Value::Object(fields) => {
                fields.insert(key.into(), value.clone());
            }
            _ => panic!("{parent} holds nothing"),
        }
        let result = serde_json::from_value::<Library>(data)
            .map_err(|_| Fault::Invalid)
            .and_then(|library| library.check());
        let shown: String = value.to_string().chars().take(60).collect();
        assert_eq!(result, Err(fault), "{pointer} {shown}");
    }
}

#[test]
fn only_the_targets_in_use_have_to_be_there() {
    let mut profile = profile();
    profile.targets = vec![
        target('a', None, None),
        target('b', None, None),
        target('c', None, None),
    ];
    let used = |profile: &Profile| -> String {
        let ids = profile.used().into_iter().map(|target| &target.id[..1]);
        ids.collect()
    };
    assert_eq!(used(&profile), "abc");
    profile.mode = Mode::Sequence;
    assert_eq!(used(&profile), "");
    let step = |id: char| Step::Click {
        target_id: Some(id.to_string().repeat(24)),
        button: None,
        interval_ms: None,
        repeat: 1,
    };
    profile.sequence.steps = vec![step('c'), Step::Wait { ms: 5 }, step('b'), step('c')];
    // In the order of the list, each of them once.
    assert_eq!(used(&profile), "bc");
    // A step that names none clicks the first one.
    profile.sequence.steps.push(Step::Click {
        target_id: None,
        button: None,
        interval_ms: None,
        repeat: 1,
    });
    assert_eq!(used(&profile), "abc");
    profile.at = At::Pointer;
    assert_eq!(used(&profile), "", "the pointer needs no target");
}
