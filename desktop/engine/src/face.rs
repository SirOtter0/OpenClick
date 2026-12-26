//! What the icon next to the clock and the notices tell about a run.
use crate::run::{End, Notice, Pause, Phase, Status, Wait};
use crate::words::Words;

/// The spot in the corner of the icon.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Dot {
    None,
    Running,
    Waiting,
    Paused,
    Ended,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Face {
    pub dot: Dot,
    /// The state and the count.
    pub line: String,
    /// There is something to stop, and something to resume.
    pub active: bool,
    pub paused: bool,
}

pub fn face(words: Words, status: Option<&Status>) -> Face {
    let phase = status.map(|status| status.phase);
    let (dot, state) = match phase {
        None | Some(Phase::Ended(End::Person)) => (Dot::None, words.say("IDLE")),
        // The person knows where the pointer is, and nothing is wrong.
        Some(Phase::Running | Phase::Waiting(Wait::Away)) => (Dot::Running, words.say("RUNNING")),
        Some(Phase::Waiting(_)) => (Dot::Waiting, words.say("WAITING")),
        Some(Phase::Paused(_)) => (Dot::Paused, words.say("PAUSED")),
        Some(Phase::Ended(_)) => (Dot::Ended, words.say("ENDED")),
    };
    Face {
        dot,
        line: match status {
            Some(status) => format!("{state} · {}", words.clicks(status.stats.actions)),
            None => state.into(),
        },
        active: status.is_some_and(Status::active),
        paused: status.is_some_and(Status::paused),
    }
}

/// Nothing for what the person did or sees.
pub fn notice(words: Words, notice: Notice) -> Option<&'static str> {
    let key = match notice {
        Notice::Waiting(Wait::Sight) => "wait.sight",
        Notice::Waiting(Wait::Edge) => "wait.edge",
        Notice::Waiting(Wait::Gone) => "wait.gone",
        Notice::Waiting(Wait::Silent) => "wait.silent",
        Notice::Waiting(Wait::Administrator) => "wait.administrator",
        Notice::Paused(Pause::Resized) => "pause.resized",
        Notice::Paused(Pause::Slept) => "pause.slept",
        Notice::Paused(Pause::Locked) => "pause.locked",
        Notice::Ended(End::Limit) => "end.limit",
        Notice::Ended(End::Done) => "end.done",
        Notice::Ended(End::Closed) => "end.closed",
        Notice::Ended(End::Failed) => "end.failed",
        Notice::Paused(Pause::Person)
        | Notice::Ended(End::Person)
        | Notice::Waiting(Wait::Away) => return None,
    };
    Some(words.say(key))
}

/// Draws the dot with a white edge, so that it can be seen on any taskbar. The picture has
/// `size` × `size` pixels with red, green, blue and alpha.
pub fn draw(picture: &mut [u8], size: u32, dot: Dot) {
    let colour: [u8; 3] = match dot {
        Dot::None => return,
        Dot::Running => [0x1f, 0xc1, 0x6b],
        Dot::Waiting => [0xff, 0xb0, 0x20],
        Dot::Paused => [0x8a, 0x94, 0xa8],
        Dot::Ended => [0x2b, 0x33, 0x44],
    };
    if picture.len() != (size * size * 4) as usize {
        return;
    }
    let whole = size as f32;
    let (middle, radius) = (whole * 0.7, whole * 0.29);
    let edge = (whole / 16.0).max(1.0);
    for (at, pixel) in picture.as_chunks_mut::<4>().0.iter_mut().enumerate() {
        let x = (at % size as usize) as f32 + 0.5 - middle;
        let y = (at / size as usize) as f32 + 0.5 - middle;
        let distance = x.hypot(y);
        let inside = |radius: f32| (radius - distance + 0.5).clamp(0.0, 1.0);
        let (outer, inner) = (inside(radius), inside(radius - edge));
        if outer == 0.0 {
            continue;
        }
        let under = f32::from(pixel[3]) / 255.0;
        let alpha = outer + under * (1.0 - outer);
        for (channel, wanted) in pixel.iter_mut().zip(colour) {
            let spot = f32::from(wanted) * inner + 255.0 * (1.0 - inner);
            let old = f32::from(*channel) * under * (1.0 - outer);
            *channel = ((spot * outer + old) / alpha).round() as u8;
        }
        pixel[3] = (alpha * 255.0).round() as u8;
    }
}
