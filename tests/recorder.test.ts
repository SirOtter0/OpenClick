// @vitest-environment jsdom
import { beforeEach, describe, it, expect } from 'vitest';
import { Timeline, Recorder } from '../src/page/recorder';
import { Resolver } from '../src/page/targets';
import { LIMITS } from '../src/core/model';
import { checkMacro } from '../src/core/validate';
const resolver = new Resolver();
const first = document.createElement('button');
const second = document.createElement('button');
const start = { node: first, x: 20, y: 25 };
let timeline: Timeline;
beforeEach(() => {
  document.body.replaceChildren(first, second);
  for (const element of [first, second]) {
    element.getBoundingClientRect = () => new DOMRect(10, 10, 100, 60);
    element.textContent = 'SECRET-TEST';
    element.id = 'private-value';
  }
  timeline = new Timeline(resolver);
});
describe('mouse timeline', () => {
  it('excludes DOM content and records explicit gaps between distinct actions', () => {
    timeline.append(start, 'left', 1, false);
    timeline.append({ ...start, node: second }, 'middle', 101.4, false);
    timeline.append(start, 'right', 301.8, false);
    const macro = timeline.save('Demo');
    checkMacro(macro);
    expect(macro.targets).toHaveLength(2);
    expect(macro.steps).toHaveLength(5);
    expect(macro.steps[1]).toEqual({ kind: 'wait', ms: 100 });
    expect(macro.steps[3]).toEqual({ kind: 'wait', ms: 200 });
    expect(macro.steps[4]).toMatchObject({
      kind: 'click',
      targetId: macro.targets[0]?.id,
      button: 'right',
    });
    expect(JSON.stringify(macro)).not.toMatch(/SECRET-TEST|private-value/);
  });
  it('merges a double click only at the same target and relative pixel location', () => {
    timeline.append(start, 'left', 0, false);
    timeline.append({ ...start, x: 21 }, 'left', 160, true);
    timeline.append({ ...start, x: 80 }, 'left', 300, true);
    const macro = timeline.save('Combined');
    expect(macro.steps[0]).toMatchObject({ kind: 'click', button: 'double' });
    expect(macro.steps[1]).toEqual({ kind: 'wait', ms: 300 });
    expect(macro.targets).toHaveLength(2);
    expect(timeline.count).toBe(2);
  });
  it('distinguishes relative click positions after the same node moves', () => {
    timeline.append(start, 'left', 1, false);
    first.getBoundingClientRect = () => new DOMRect(0, 10, 100, 60);
    timeline.append(start, 'left', 60, false);
    timeline.append({ ...start, x: 10 }, 'left', 120, false);
    const macro = timeline.save('Moved');
    expect(macro.targets).toHaveLength(2);
    expect(macro.targets[0]?.spec).toMatchObject({ u: 0.1 });
    expect(macro.targets[1]?.spec).toMatchObject({ u: 0.2 });
    expect(macro.steps[4]).toMatchObject({ targetId: macro.targets[0]?.id });
  });
  it('does not trust synthetic activity and cannot save an empty recording', () => {
    const r = new Recorder(resolver);
    r.capture(new MouseEvent('click', { detail: 1, button: 0 }), 10);
    expect(r.count).toBe(0);
    expect(() => r.save('A')).toThrow('empty');
  });
  it('adds nothing when a gap is too long to replay', () => {
    timeline.append(start, 'left', 0, false);
    expect(() =>
      timeline.append({ ...start, node: second }, 'left', LIMITS.interval + 1, false),
    ).toThrow('range');
    const macro = timeline.save('Gap');
    expect(macro.targets).toHaveLength(1);
    expect(macro.steps).toHaveLength(1);
  });
  it('knows a place in a component again', () => {
    const inner = document.createElement('button');
    first.replaceWith(second);
    const host = document.createElement('x-button');
    host.attachShadow({ mode: 'open' }).append(inner);
    document.body.append(host);
    host.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
    inner.getBoundingClientRect = () => new DOMRect(10, 10, 100, 60);
    const hit = { node: inner, x: 20, y: 25 };
    timeline.append(hit, 'left', 0, false);
    timeline.append(hit, 'left', 100, false);
    timeline.append({ ...hit, x: 60 }, 'left', 200, false);
    const macro = timeline.save('Component');
    checkMacro(macro);
    expect(macro.targets.map(({ spec }) => spec)).toMatchObject([
      { tag: 'x-button', u: 0.1, v: 0.25 },
      { tag: 'x-button', u: 0.3, v: 0.25 },
    ]);
    expect(macro.steps[2]).toMatchObject({ targetId: macro.targets[0]?.id });
  });
  it('releases pending bindings on discard', () => {
    timeline.append(start, 'left', 0, false);
    const t = timeline.save('Discard').targets[0];
    if (!t) throw new Error('test target missing');
    timeline.discard();
    expect(() => resolver.resolve(t.spec)).toThrow('confirm');
  });
  it('seals bounded tracks without growing them on future events', () => {
    for (let i = 0; i < 1200; i++) timeline.append(start, 'left', i, false);
    expect(timeline.full).toBe(true);
    const macro = timeline.save('Bounded');
    expect(macro.steps).toHaveLength(LIMITS.steps - 1);
    checkMacro(macro);
  });
});
