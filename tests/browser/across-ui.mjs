// Read the actual Chromium extension views. Native tab visibility, input and
// timing assertions are separate because Playwright emulates document focus.
import assert from 'node:assert/strict';
import { launch, until, screenshot } from './driver.mjs';
import { choose, waitClicks, stopped } from './native.mjs';
import { scanner } from './inspect-ui.mjs';

const d = await launch('chrome', { playwright: true });
try {
  await d.authorize();
  await choose(d);
  const page = await d.create(d.popup);
  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 394, height: 598 });
  const tests = [];
  const inspect = scanner(d, page, tests, 'artifacts/across-audit.json');
  const press = (sel) => page.locator(sel).click();
  const badge = () => page.evaluate(() => globalThis.chrome.action.getBadgeText({}));
  const home = async () => {
    await d.main.bringToFront();
    await page.reload();
    await page.waitForSelector('#background');
    await page.bringToFront();
  };
  for (const lang of ['en', 'es', 'ca']) {
    for (const theme of ['light', 'dark']) {
      const scan = async (name) => {
        await inspect(name);
        const row = tests.at(-1);
        assert.equal(row.locale, lang);
        assert.equal(row.theme, theme);
        if (lang === 'es')
          await page
            .locator('.shell')
            .screenshot({ path: 'artifacts/es-' + theme + '-' + name + '.png' });
      };
      await home();
      await press('#settings');
      await page.locator('#language').selectOption(lang);
      await page.locator('#theme').selectOption(theme);
      await press('header button:first-child');
      await scan('fixed');
      await press('#background');
      await scan('across-confirm');
      await d.main.bringToFront();
      await d.page('lab.reset(),null');
      // Keep the authorized lab active while submitting the extension page.
      await page.locator('dialog button[type=submit]').evaluate((b) => b.click());
      await waitClicks(d, 2);
      await page.bringToFront();
      await page.waitForSelector('#stop:enabled');
      assert.equal(await badge(), 'BG');
      await scan('across-running');
      await page.reload();
      await page.waitForSelector('.remote #stop');
      await scan('across-remote');
      await press('#stop');
      await page.waitForSelector('.remote #stop', { state: 'detached' });
      await stopped(d);
      await until(async () => (await badge()) === '', 'global badge cleared');
      await scan('across-ended');
      console.log(
        '✓',
        lang,
        theme,
        'fixed point, confirmation, run, remote stop, completion and BG badge',
      );
    }
  }
  assert.equal(tests.length, 30);
  assert.deepEqual(
    tests.filter(
      (t) =>
        t.clipped || t.overflow.length || t.unlabeled || t.violations.length || t.configScroll > 1,
    ),
    [],
  );
} catch (error) {
  screenshot('across-ui-failure');
  throw error;
} finally {
  await d.close();
}
