// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import type { PageSession } from '../src/page/session';
import { browser } from './webextension';

vi.mock('wxt/browser', async () => ({ browser: (await import('./webextension')).browser }));
const { default: engine } = await import('../entrypoints/engine');
const scope = globalThis as typeof globalThis & { __openClickSession?: PageSession };
afterEach(() => {
  scope.__openClickSession?.dispose();
  delete scope.__openClickSession;
  vi.restoreAllMocks();
});

it('installs one session in a page, however often it is injected', async () => {
  const listen = vi.spyOn(browser.runtime.onMessage, 'addListener');
  await engine.main();
  const session = scope.__openClickSession;
  expect(session).toBeDefined();
  await engine.main();
  expect(scope.__openClickSession).toBe(session);
  expect(listen).toHaveBeenCalledOnce();
});
it('leaves a picture or a data file alone, which cannot hold its controls', async () => {
  vi.spyOn(document, 'createElement').mockImplementation(
    (name: string) => document.createElementNS(null, name) as HTMLElement,
  );
  await engine.main();
  expect(scope.__openClickSession).toBeUndefined();
});
