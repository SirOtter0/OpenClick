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
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
/** What the panel says in Spanish. */
export const es = (key, values = {}) => fill(words[key][1], values);
/** The same without the state before the colon. */
export const bare = (key) => {
  const text = es(key).split(': ')[1];
  return text[0].toUpperCase() + text.slice(1);
};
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
  const { width = 380, height = 528, media = {}, ...setup } = options;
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
    /** The word at the top, which is only there during a run. */
    state: () => page.evaluate(() => document.querySelector('.state')?.textContent ?? ''),
    /** What the whole window tells with its color. */
    face: () => page.evaluate(() => document.querySelector('.shell').dataset.face),
    /** The sentence as a person reads it, with one entry for each line. */
    sentence: (where = '.shell') =>
      page.evaluate((where) => {
        const read = (node) => {
          if (node.nodeType === 3) return node.data;
          if (node.matches('select, svg, progress, [type=range]')) return '';
          return node.matches('input') ? node.value : [...node.childNodes].map(read).join('');
        };
        const lines = [...document.querySelectorAll(where + ' .say > *')];
        return lines.map((line) => read(line).trim()).filter(Boolean);
      }, where),
    /** A person looks before the next click on a button that has just changed. */
    click: async (id) => {
      const button = page.locator('#' + id);
      if (await button.evaluate((node) => node.closest('.buttons') !== null))
        await page.waitForTimeout(450);
      await button.click();
    },
    /** Through the settings, where everything is that is not needed every day. */
    to: async (name) => {
      await page.click('#settings');
      await page.click('#' + name);
    },
    choose: async (id, value) => {
      await page.focus('#' + id);
      await page.selectOption('#' + id, value);
    },
    write: (id, value) => page.fill('#' + id, value),
    value: (id) => page.inputValue('#' + id),
    box: (id) => page.locator('#' + id).boundingBox(),
    enabled: (id) => page.locator('#' + id).isEnabled(),
    /** Waits until something in the panel has this text. */
    says: (id, text) =>
      page.waitForFunction(
        ([id, text]) => document.getElementById(id)?.textContent === text,
        [id, text],
      ),
    title: () => page.locator('h1').textContent(),
    /** What a dialog says before its buttons, one entry for each line. */
    dialog: () =>
      page.locator('dialog[open] :is(h2, form > p, form > div:not(.buttons) p)').allTextContents(),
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
      'button,input,h1,h2,p,dt,dd,.state,.say,.say > *,.row,.alert,.buttons,section,header,footer,.shell,dialog',
    ))
      // Only a screen reader gets the voice.
      if (node.id !== 'voice' && node.clientWidth && node.scrollWidth > node.clientWidth + 1)
        cut.push([node.id || node.className || node.tagName, node.scrollWidth - node.clientWidth]);
    // What can be changed is underlined, and nothing else. The speed has its slider there.
    const marks = [];
    for (const node of document.querySelectorAll('.say > :not(.rate) .words:not(:empty)')) {
      const control =
        node.closest('button') ??
        node.querySelector('input') ??
        node.closest('.choice').querySelector('select');
      const end = node.closest('.link')?.getBoundingClientRect().bottom ?? Infinity;
      const whole = [...node.getClientRects()].some(({ bottom }) => bottom <= end + 0.5);
      const drawn = whole && parseFloat(getComputedStyle(node).borderBottomWidth) > 1;
      if (drawn === control.disabled) marks.push([control.id, drawn]);
    }
    // A number has the room that it needs and no more.
    const gaps = [];
    for (const input of document.querySelectorAll('.say input[type=number]')) {
      const text = input.parentElement.appendChild(document.createElement('span'));
      const { padding, fontVariantNumeric } = getComputedStyle(input);
      Object.assign(text.style, { position: 'absolute', whiteSpace: 'pre', fontVariantNumeric });
      text.textContent = input.value;
      const [, right = 0, , left = right] = padding.split(' ').map(parseFloat);
      const [field, needed] = [input, text].map((node) => node.getBoundingClientRect());
      const spare = field.width - left - right - needed.width;
      // It stands on the same line as the words.
      const drop = field.y + (field.height - parseFloat(getComputedStyle(input).paddingBottom)) / 2;
      const askew = Math.abs(drop - needed.y - needed.height / 2) > 0.3;
      text.remove();
      if (spare < 0 || spare > 3 || askew) gaps.push([input.id, spare, drop]);
    }
    // All lines are equally high, whatever they have.
    const rows = [];
    for (const node of document.querySelectorAll('.say > p:not(.told)')) {
      const { paddingTop, paddingBottom, lineHeight } = getComputedStyle(node);
      const { height } = node.getBoundingClientRect();
      const count =
        (height - parseFloat(paddingTop) - parseFloat(paddingBottom)) / parseFloat(lineHeight);
      if (Math.abs(count - Math.round(count)) > 0.02) rows.push([node.textContent, height]);
    }
    return {
      cut,
      marks,
      gaps,
      rows,
      wide: document.documentElement.scrollWidth - innerWidth,
      nameless: [...document.querySelectorAll('button, input, select')]
        .filter(
          (node) =>
            !(node.getAttribute('aria-label') || node.textContent.trim() || node.labels?.length),
        )
        .map((node) => node.outerHTML),
    };
  });
  const fine = { cut: [], marks: [], gaps: [], rows: [], wide: 0, nameless: [] };
  assert.deepEqual(found, fine, name);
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
