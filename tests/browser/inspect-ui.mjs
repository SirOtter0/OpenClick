import { writeFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export function scanner(d, page, tests, file) {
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
  return inspect;
}
