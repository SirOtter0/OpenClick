import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { browser } from 'wxt/browser';
import { PageSession } from '../src/page/session';
import { report } from '../src/platform/browser';
import { checkCommand } from '../src/platform/protocol';
import { problem, requireThat } from '../src/core/model';

export default defineUnlistedScript(() => {
  if (window !== window.top || !['http:', 'https:', 'file:'].includes(location.protocol)) return;
  // A picture or a data file that is open on its own cannot hold the controls.
  if (!(document.createElement('div') instanceof HTMLElement)) return;
  const scope = globalThis as typeof globalThis & { __openClickSession?: PageSession };
  if (scope.__openClickSession) return;
  const valid = () => {
    try {
      return Boolean(browser.runtime.id && browser.runtime.getURL('/'));
    } catch {
      return false;
    }
  };
  const page = new PageSession({ notify: report, valid });
  page.bind();
  scope.__openClickSession = page;
  browser.runtime.onMessage.addListener((message: unknown, sender, reply) => {
    try {
      requireThat(
        sender.id === browser.runtime.id &&
          (!sender.url || sender.url.startsWith(browser.runtime.getURL('/'))),
        'restricted',
      );
      checkCommand(message);
      reply({ ok: true, value: page.run(message) });
    } catch (error) {
      reply({ ok: false, error: problem(error) });
    }
    return false;
  });
});
