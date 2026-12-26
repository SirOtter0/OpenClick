// Opens the built panel in a browser, with the fake in place of Rust and the rules of Tauri.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { chromium } from 'playwright';
import { fake } from './fake.mjs';

const root = join(import.meta.dirname, '../../..');
const read = (path) => readFileSync(join(root, 'desktop', path));
const json = (path) => JSON.parse(read(path));
const policy = json('app/tauri.conf.json').app.security.csp;
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export const pictures = join(root, 'artifacts/panel');
mkdirSync(pictures, { recursive: true });
export const words = json('shared/words.json');
export const es = (key) => words[key][1];
const { CHROMIUM_BIN: executablePath, CHECK_BROWSER: channel } = process.env;
const browser = await chromium.launch({ executablePath, channel });

/** A library with the profile of the shared file, changed as the check needs it. */
export function library(change = () => {}) {
  const all = json('shared/library.json');
  Object.assign(all, { theme: 'dark', language: 'es' });
  change(all.profiles[0], all);
  return all;
}
export const cookie = () => library().profiles[0].targets[0].place;
/** The only target of that profile. */
export const COOKIE = '0000000000000000000000a1';

export async function open(options = {}) {
  const { width = 394, height = 640, media = {}, ...setup } = options;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    ...media,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const faults = [];
  page.on('pageerror', (error) => faults.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') faults.push(message.text());
  });
  await page.route('**/*', (route) => {
    const { host, pathname } = new URL(route.request().url());
    if (host !== 'tauri.localhost') {
      faults.push('It asked for ' + route.request().url());
      return route.abort();
    }
    const name = pathname === '/' ? '/index.html' : pathname;
    return route.fulfill({
      body: read('panel/dist' + name),
      contentType: types[name.split('.').pop()],
      headers: { 'content-security-policy': policy },
    });
  });
  await page.addInitScript(fake, { library: library(), ...setup });
  await page.goto('http://tauri.localhost/');
  await page.waitForSelector('.shell > *');
  const text = (id) => page.locator('#' + id).textContent();
  const panel = {
    page,
    faults,
    text,
    state: () => page.locator('.state').textContent(),
    click: (id) => page.click('#' + id),
    enabled: (id) => page.locator('#' + id).isEnabled(),
    /** Waits until something in the panel has this text. */
    says: (id, text) =>
      page.waitForFunction(
        ([id, text]) => document.getElementById(id)?.textContent === text,
        [id, text],
      ),
    title: () => page.locator('h1').textContent(),
    /** The profile that is in use, as Rust has it. */
    profile: async () => {
      const { active, profiles } = await page.evaluate(() => window.fake.library);
      return profiles.find(({ id }) => id === active);
    },
    /** Waits until Rust has got what the check looks for in the profile. */
    until: async (test, argument) => {
      for (const end = Date.now() + 5000; Date.now() < end;) {
        if (test(await panel.profile(), argument)) return;
        await page.waitForTimeout(25);
      }
      throw new Error(`the profile never was so: ${test}`);
    },
    count: (id) => page.locator('#' + id).count(),
    /** Changes the fake, or asks it for something. */
    rust: (job, argument) => page.evaluate(job, argument),
    /** This command gets no answer until the check calls what it gets back. */
    hold: async (command) => {
      await page.evaluate((command) => {
        window.fake.slow[command] = new Promise((done) => (window.fake.answer = done));
      }, command);
      return () => page.evaluate(() => window.fake.answer());
    },
    /** What the panel asked since the last time, without the questions that repeat. */
    asked: () =>
      page.evaluate(() =>
        window.fake.asked.splice(0).filter(([command]) => !['status', 'load'].includes(command)),
      ),
    saved: () => page.evaluate(() => window.fake.library),
    phase: async (...phase) => {
      await page.evaluate((phase) => window.fake.now(...phase), phase);
      await page.waitForTimeout(1100);
    },
    focused: () => page.evaluate(() => document.activeElement?.id ?? ''),
    close: () => context.close(),
  };
  return panel;
}

/** Nothing is cut off, everything has a name, and the rules of accessibility hold. */
export async function inspect(page, name, without = []) {
  const found = await page.evaluate(async () => {
    await document.fonts.ready;
    const cut = [];
    for (const node of document.querySelectorAll(
      'button,.caption,h1,h2,.metric,.state,.row,.grid,.target-block,.line,.stack,.entry,.alert,.detail,.hint,section,header,footer,.shell,dialog',
    ))
      if (node.clientWidth && node.scrollWidth > node.clientWidth + 1)
        cut.push([node.id || node.className || node.tagName, node.scrollWidth - node.clientWidth]);
    return {
      cut,
      wide: document.documentElement.scrollWidth - innerWidth,
      nameless: [...document.querySelectorAll('button, input, select')]
        .filter(
          (node) =>
            !(node.getAttribute('aria-label') || node.textContent.trim() || node.labels?.length),
        )
        .map((node) => node.outerHTML),
    };
  });
  assert.deepEqual(found, { cut: [], wide: 0, nameless: [] }, name);
  const { violations } = await new AxeBuilder({ page })
    .withTags(WCAG)
    .disableRules(without)
    .setLegacyMode(true)
    .analyze();
  const told = violations.map(({ id, nodes }) => [id, nodes.map((node) => node.failureSummary)]);
  assert.deepEqual(told, [], name);
}

/** What the person sees, for the one who changes the panel. */
export const picture = (page, name) => page.screenshot({ path: join(pictures, name + '.png') });

const scenes = [];
export const scene = (name, options, body) => scenes.push({ name, options, body });

export async function play(only = process.argv[2]) {
  let broken = 0;
  const chosen = scenes.filter(({ name }) => !only || name.includes(only));
  const one = async ({ name, options, body }) => {
    const panel = await open(options);
    try {
      await body(panel);
      assert.deepEqual(panel.faults, []);
      console.log(`ok      ${name}`);
    } catch (error) {
      broken++;
      console.log(`BROKEN  ${name}: ${error.message}`);
      await picture(panel.page, 'broken-' + name.replaceAll(/\W+/g, '-'));
    } finally {
      await panel.close();
    }
  };
  // Six at a time, so that the whole check takes seconds.
  const waiting = [...chosen];
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) await one(next);
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  await browser.close();
  console.log(broken ? `${broken} of ${chosen.length} are broken` : 'every scene passed');
  process.exitCode = broken || !chosen.length ? 1 : 0;
}
