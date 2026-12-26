//! A profile as a list of instructions. The rules are those of `src/core/program.ts`.
use crate::model::{At, Button, Fault, Limit, Mode, Profile, Step};

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Click {
    /// Its place among the targets of the profile. None is where the pointer is.
    pub target: Option<usize>,
    pub button: Button,
    pub interval_ms: f64,
    pub repeat: u32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Instruction {
    Click(Click),
    Wait(f64),
}

#[derive(Clone, Debug, PartialEq)]
pub struct Program {
    pub at: At,
    pub instructions: Vec<Instruction>,
    /// 0 goes on until something else ends the run.
    pub loops: u32,
    pub limit: Limit,
}

/// A step decides over its target, and a target over its profile.
pub fn compile(profile: &Profile) -> Result<Program, Fault> {
    let click = |index: Option<usize>| {
        let target = index.map(|index| &profile.targets[index]);
        let interval = target.and_then(|target| target.interval_ms);
        Click {
            target: index,
            button: target
                .and_then(|target| target.button)
                .unwrap_or(profile.button),
            interval_ms: interval.unwrap_or(profile.interval_ms),
            repeat: 1,
        }
    };
    if profile.at == At::Targets && profile.targets.is_empty() {
        return Err(Fault::Empty);
    }
    if profile.mode == Mode::Click {
        let clicks = match profile.at {
            At::Pointer => vec![click(None)],
            At::Targets => (0..profile.targets.len())
                .map(|index| click(Some(index)))
                .collect(),
        };
        return Ok(Program {
            at: profile.at,
            instructions: clicks.into_iter().map(Instruction::Click).collect(),
            loops: 0,
            limit: profile.limit,
        });
    }
    let steps = &profile.sequence.steps;
    if !steps.iter().any(|step| matches!(step, Step::Click { .. })) {
        return Err(Fault::Empty);
    }
    let instructions = steps
        .iter()
        .map(|step| match step {
            Step::Wait { ms } => Ok(Instruction::Wait(f64::from(*ms))),
            Step::Click {
                target_id,
                button,
                interval_ms,
                repeat,
            } => {
                let index = match profile.at {
                    At::Pointer => None,
                    At::Targets => {
                        let found = profile.target_of(target_id.as_deref());
                        Some(found.ok_or(Fault::Missing)?)
                    }
                };
                let own = click(index);
                Ok(Instruction::Click(Click {
                    button: button.unwrap_or(own.button),
                    interval_ms: interval_ms.unwrap_or(own.interval_ms),
                    repeat: *repeat,
                    ..own
                }))
            }
        })
        .collect::<Result<_, _>>()?;
    Ok(Program {
        at: profile.at,
        instructions,
        loops: profile.sequence.loops,
        limit: Limit::Infinite,
    })
}

/// Corrects a small error against the planned beats. Leaves missed beats out instead of
/// catching up, and never sends two clicks at once.
pub fn next_beat(due: f64, period: f64, fired: f64, finished: f64) -> f64 {
    let planned = due + period;
    if planned <= finished {
        finished + period
    } else {
        planned.max(fired + period / 2.0)
    }
}

/// Where a run is in its program.
pub struct Cursor {
    pub program: Program,
    pub index: usize,
    pub repetition: u32,
    pub completed: u64,
}

impl Cursor {
    pub fn new(program: Program) -> Cursor {
        Cursor {
            program,
            index: 0,
            repetition: 0,
            completed: 0,
        }
    }

    pub fn current(&self) -> Instruction {
        self.program.instructions[self.index]
    }

    /// Returns whether there is something left to do.
    pub fn advance(&mut self) -> bool {
        if let Instruction::Click(click) = self.current() {
            self.repetition += 1;
            if self.repetition < click.repeat {
                return true;
            }
        }
        self.repetition = 0;
        self.index += 1;
        if self.index < self.program.instructions.len() {
            return true;
        }
        self.index = 0;
        self.completed += 1;
        self.program.loops == 0 || self.completed < u64::from(self.program.loops)
    }
}
