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
  const inspect = async (name, surface = page) => {
    const layout = await surface.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      const overflow = [];
      for (const n of document.querySelectorAll(
        'button,.caption,h1,h2,.metric,.state,.row,.grid,.target-block,.stack,.entry,.alert,.detail,.hint,section,header,footer,.shell,dialog,dd,dt,.import-details,.actions',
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
        height: (document.querySelector('.shell') ?? document.querySelector('main')).offsetHeight,
        controls: document.querySelectorAll('button,input,select').length,
        unlabeled: [...document.querySelectorAll('button, input:not([hidden]), select')].filter(
          (n) => !(n.getAttribute('aria-label') || n.textContent.trim() || n.labels?.length),
        ).length,
      };
    });
    const r = await new AxeBuilder({ page: surface }).withTags(tags).setLegacyMode(true).analyze();
    const violations = r.violations.map((v) => ({
      rule: v.id,
      nodes: v.nodes.map((n) => [n.target.join(','), n.failureSummary]),
    }));
    const row = {
      name,
      ...layout,
      checks: r.passes.length,
      incomplete: r.incomplete.map((i) => i.id),
      review: r.incomplete.flatMap((rule) =>
        rule.nodes.map((node) => ({
          rule: rule.id,
          target: node.target.join(','),
          reason: node.failureSummary,
        })),
      ),
      violations,
    };
    tests.push(row);
    if (
      layout.locale === 'en' &&
      (row.review.length || name === 'shortcuts' || name === 'macro-editor')
    ) {
      await surface.screenshot({
        path: 'artifacts/chrome-audit-' + name + '-' + layout.theme + '.png',
      });
    }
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
  // Exercise the real file input before opening large editor states. None
  // of these data fixtures should start a run, even when valid.
  await press('#profiles');
  const openImport = async () => {
    const opening = d.context.waitForEvent('page', { timeout: 6000 });
    await press('#import');
    const view = await opening;
    view.setDefaultTimeout(5000);
    await view.waitForSelector('#choose-file');
    assert.equal(view.url(), new URL('import.html', d.popup).href);
    await view.setViewportSize({ width: 394, height: 820 });
    return view;
  };
  const upload = (view, buffer) =>
    view.locator('#file').setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer,
    });
  const confirmImport = async (view) => {
    await view.locator('#confirm-import').click();
    await view.locator('#close-import:only-child').waitFor();
    assert.equal(await view.locator('.alert:not([hidden])').count(), 0);
  };
  const finishImport = async (view) => {
    await Promise.all([view.waitForEvent('close'), view.locator('#close-import').click()]);
    await page.bringToFront();
    await page.reload();
    await page.waitForSelector('#speed');
  };
  const transfer = await openImport();
  const targets = Array.from({ length: 256 }, (_, i) => ({
    id: (i + 1).toString(16).padStart(24, '0'),
    spec: { kind: 'point', x: 200 + i, y: 300 },
    button: null,
    intervalMs: null,
  }));
  const steps = Array.from({ length: 2000 }, (_, i) => ({
    kind: 'click',
    targetId: targets[i % 256].id,
    button: 'double',
    repeat: 3,
    intervalMs: 125,
  }));
  const macroId = 'd'.repeat(24);
  const fixture = {
    format: 'OpenClick',
    schema: 1,
    profile: {
      id: 'e'.repeat(24),
      name: 'Long profile '.repeat(4).trim(),
      mode: 'click',
      intervalMs: 125,
      unit: 'ms',
      button: 'middle',
      limit: { kind: 'count', value: 1000000000 },
      delayMs: 800,
      pick: 'point',
      markers: true,
      targets,
      sequence: { steps, loops: 3 },
      macros: [
        {
          id: macroId,
          name: 'Recorded mouse actions '.repeat(2).trim(),
          targets: targets.slice(0, 2),
          steps: steps.slice(0, 2),
          loops: 1,
        },
      ],
      macroId,
    },
  };
  for (const bad of [
    Buffer.from('not JSON'),
    Buffer.from([255]),
    Buffer.from(JSON.stringify({ ...fixture, schema: 100 })),
    Buffer.alloc(512 * 1024 + 1),
  ]) {
    await upload(transfer, bad);
    await transfer.waitForSelector('.alert:not([hidden])');
    assert.equal(await transfer.locator('#confirm-import').count(), 0);
    assert.equal(await page.locator('.profile').count(), 1);
  }
  const bytes = Buffer.from(JSON.stringify(fixture));
  await upload(transfer, bytes);
  await transfer.waitForSelector('#confirm-import');
  await transfer.locator('#other-file').click();
  await upload(transfer, bytes);
  await confirmImport(transfer);
  await finishImport(transfer);
  await press('#profiles');
  assert.equal(await page.locator('.profile').count(), 2);
  await page.waitForSelector('.profile:nth-child(2).selected');
  await back();
  for (const lang of ['en', 'es', 'ca']) {
    for (const theme of ['light', 'dark']) {
      await press('#settings');
      await choose('language', lang);
      await choose('theme', theme);
      await back();
      // Refreshing on an extension tab gives the restricted-page warning.
      // Also exercise the same configurations against the authorized lab.
      for (const restricted of [true, false]) {
        if (!restricted) {
          await d.main.bringToFront();
          await page.reload();
          await page.waitForSelector('#speed');
          await page.bringToFront();
        }
        assert.equal(await page.locator('.alert:not([hidden])').count(), Number(restricted));
        assert.equal(await page.locator('#primary').isDisabled(), restricted);
        const editor = (name) => inspect((restricted ? 'restricted-' : '') + name);
        await press('#profiles');
        await editor('imported-profiles');
        await back();
        await editor('delay-count');
        await press('#targets');
        await choose('list-range', '250');
        assert.equal(await page.locator('.list-row').count(), 6);
        await editor('target-range');
        await back();
        await tab('sequence');
        await choose('list-range', '1950');
        assert.equal(await page.locator('.list-row').count(), 50);
        await editor('sequence-range');
        if (lang === 'es' && theme === 'dark')
          await page.screenshot({ path: 'artifacts/chrome-audit-long.png' });
        await press('#edit-2000');
        await editor('step-custom');
        const repeat = page.locator('#repeat-step');
        await repeat.fill(theme === 'dark' ? '5' : '4');
        await press('dialog button[type=submit]');
        await page.waitForSelector('#edit-2000');
        assert.equal(await page.locator('#list-range').inputValue(), '1950');
        await tab('macro');
        await editor('macro-editor');
        await tab('click');
      }
      await press('#profiles');
      const view = await openImport();
      await inspect('import-file', view);
      await upload(
        view,
        Buffer.from(JSON.stringify({ format: 'OpenClick', schema: 999, profile: {} })),
      );
      await view.waitForSelector('.alert:not([hidden]) strong');
      await inspect('import-rejection', view);
      await upload(view, bytes);
      await view.waitForSelector('#confirm-import');
      await inspect('import-review', view);
      await confirmImport(view);
      await inspect('import-done', view);
      await finishImport(view);
    }
  }
  // A large library used to lose the last edit if the document disappeared
  // before the previous background write replied. Do not pause before reload.
  for (let i = 0; i < 10; i++) {
    await tab('macro');
    await tab('click');
    await d.main.bringToFront();
    await page.reload();
    await page.waitForSelector('#speed');
    await page.bringToFront();
    assert.equal(await page.locator('#speed').inputValue(), '125');
    assert.equal(await page.locator('[data-option="click"]').getAttribute('aria-pressed'), 'true');
  }
  console.log('✓ latest mode and rate survived ten immediate reloads with seven large imports');
  assert.equal(await d.page('lab.state.times.length'), 0, 'import and editing never dispatch');
  console.log('✓ rejected corrupt, malformed UTF-8, future and oversized files, edited step 2000');
  assert.equal(tests.length, 186);
  const issues = tests.filter(
    (t) =>
      t.clipped || t.overflow.length || t.unlabeled || t.violations.length || t.configScroll > 1,
  );
  assert.equal(issues.length, 0, 'popup layout and accessibility findings');
  console.log('✓ 186 layout and accessibility scans across the popup and import tab');
} finally {
  await d.close();
}
