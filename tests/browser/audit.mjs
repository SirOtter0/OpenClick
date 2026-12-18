import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { launch } from './driver.mjs';

const d = await launch('chrome', { playwright: true });
const tests = [];
const file = 'artifacts/popup-audit.json';
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
try {
  await d.authorize();
  const page = await d.create(d.popup);
  page.setDefaultTimeout(5000);
  await page.waitForSelector('#speed');
  await page.bringToFront();
  await page.setViewportSize({ width: 394, height: 598 });
  const press = async (sel) => page.locator(sel).click();
  const choose = async (id, value) => page.locator('#' + id).selectOption(value);
  const back = () => press('header button:first-child');
  const close = () => press('dialog .row button:first-child');
  const tab = (mode) => press('[data-option="' + mode + '"]');
  const inspect = async (name) => {
    const layout = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const overflow = [];
      for (const n of document.querySelectorAll(
        'button,.caption,h1,h2,.metric,.state,.row,.grid,.target-block,.stack,.entry,.alert,.detail,.hint,section,header,footer,.shell,dialog',
      )) {
        if (n.clientWidth && n.scrollWidth > n.clientWidth + 2)
          overflow.push([n.id || n.className || n.tagName, n.scrollWidth - n.clientWidth]);
      }
      const config = document.querySelector('.configuration');
      return {
        locale: root.lang,
        theme: root.dataset.theme,
        overflow,
        clipped: document.body.scrollWidth > innerWidth || root.scrollWidth > innerWidth,
        configScroll: config ? Math.max(0, config.scrollHeight - config.clientHeight) : 0,
        height: document.querySelector('.shell').offsetHeight,
        controls: document.querySelectorAll('button,input,select').length,
        unlabeled: [...document.querySelectorAll('button, input:not([hidden]), select')].filter(
          (n) => !(n.getAttribute('aria-label') || n.textContent.trim() || n.labels?.length),
        ).length,
      };
    });
    const r = await new AxeBuilder({ page }).withTags(tags).setLegacyMode(true).analyze();
    const violations = r.violations.map((v) => ({
      rule: v.id,
      nodes: v.nodes.map((n) => [n.target.join(','), n.failureSummary]),
    }));
    const row = {
      name,
      ...layout,
      checks: r.passes.length,
      incomplete: r.incomplete.map((i) => i.id),
      violations,
    };
    tests.push(row);
    writeFileSync(
      file,
      JSON.stringify({ browser: d.version, axe: r.testEngine.version, tags, tests }, null, 2) +
        '\n',
    );
    if (
      layout.unlabeled ||
      layout.overflow.length ||
      layout.clipped ||
      violations.length ||
      layout.configScroll > 1
    )
      console.log(
        name,
        layout.locale,
        layout.theme,
        layout.overflow,
        layout.configScroll,
        violations.map((v) => v.rule),
      );
  };
  await page.keyboard.press('Tab');
  assert(
    await page.evaluate(
      () =>
        document.activeElement?.matches(':focus-visible') &&
        getComputedStyle(document.activeElement).outlineStyle !== 'none',
    ),
    'visible keyboard focus',
  );
  for (const lang of ['en', 'es', 'ca']) {
    for (const theme of ['light', 'dark']) {
      await press('#settings');
      await choose('language', lang);
      await choose('theme', theme);
      await inspect('preferences');
      await press('.links .nav:nth-child(2)');
      await inspect('shortcuts');
      await back();
      await press('.links .nav:nth-child(3)');
      await inspect('help');
      await back();
      await back();
      await inspect('clicker');
      await choose('limit', 'count');
      await inspect('count');
      await choose('limit', 'duration');
      await inspect('duration');
      await choose('limit', 'infinite');
      await press('#pick');
      await inspect('picker');
      await close();
      await press('#targets');
      await inspect('targets');
      await press('#edit-1');
      await inspect('target');
      await close();
      await back();
      await press('#profiles');
      await inspect('profiles');
      await press('#new-profile');
      await inspect('profile');
      await close();
      await back();
      await press('#statistics');
      await inspect('statistics');
      await back();
      await tab('sequence');
      await inspect('sequence');
      await press('#add-click');
      await inspect('step');
      await close();
      await tab('macro');
      await inspect('macros');
      await tab('click');
      console.log(lang, theme, 'complete');
    }
  }
  assert.equal(tests.length, 90);
  const issues = tests.filter(
    (t) =>
      t.clipped || t.overflow.length || t.unlabeled || t.violations.length || t.configScroll > 1,
  );
  assert.equal(issues.length, 0, 'popup layout and accessibility findings');
  console.log('✓ 90 layout and accessibility scans');
} finally {
  await d.close();
}
