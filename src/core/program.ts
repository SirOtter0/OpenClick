import { getMacro, requireThat } from './model';
import type { Button, Limit, Profile, Target } from './model';
import { checkProfile } from './validate';

export type Click = {
  kind: 'click';
  target: Target;
  button: Button;
  intervalMs: number;
  repeat: number;
};
export type Instruction = Click | { kind: 'wait'; ms: number };
export interface Program {
  instructions: Instruction[];
  loops: number;
  limit: Limit;
}

function click(
  profile: Profile,
  target: Target,
  override?: { button: Button | null; intervalMs: number | null; repeat: number },
): Click {
  return {
    kind: 'click',
    target,
    button: override?.button ?? target.button ?? profile.button,
    intervalMs: override?.intervalMs ?? target.intervalMs ?? profile.intervalMs,
    repeat: override?.repeat ?? 1,
  };
}

export function compile(profile: Profile): Program {
  checkProfile(profile);
  if (profile.mode === 'click') {
    requireThat(profile.targets.length, 'empty');
    return {
      instructions: profile.targets.map((t) => click(profile, t)),
      loops: 0,
      limit: profile.limit,
    };
  }
  const macro = profile.mode === 'macro' ? getMacro(profile) : undefined;
  const track = profile.mode === 'macro' ? macro : profile.sequence;
  requireThat(track && track.steps.some((s) => s.kind === 'click'), 'empty');
  const index = new Map((macro?.targets ?? profile.targets).map((t) => [t.id, t]));
  const instructions = track.steps.map((s) => {
    if (s.kind === 'wait') return s;
    const target = index.get(s.targetId);
    requireThat(target, 'missing');
    return click(profile, target, s);
  });
  return { instructions, loops: track.loops, limit: { kind: 'infinite' } };
}

// Memory is proportional to the number of edited steps, even for infinite playback.
export class ProgramCursor {
  index = 0;
  repetition = 0;
  completed = 0;
  constructor(readonly program: Program) {}
  get current(): Instruction {
    const instruction = this.program.instructions[this.index];
    requireThat(instruction);
    return instruction;
  }
  advance(): boolean {
    const item = this.current;
    if (item.kind === 'click' && ++this.repetition < item.repeat) return true;
    this.repetition = 0;
    this.index++;
    if (this.index < this.program.instructions.length) return true;
    this.index = 0;
    this.completed++;
    return this.program.loops === 0 || this.completed < this.program.loops;
  }
}
