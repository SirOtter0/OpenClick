// The licenses of everything that travels with OpenClick for Windows, in one text.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const here = import.meta.dirname;
const TARGET = 'x86_64-pc-windows-msvc';
const run = (program, ...args) =>
  execFileSync(program, args, { cwd: here, encoding: 'utf8', maxBuffer: 2 ** 28 });
const read = (...path) => readFileSync(join(here, ...path), 'utf8');

export const cargo = JSON.parse(
  run('cargo', 'metadata', '--locked', '--format-version', '1', '--filter-platform', TARGET),
);
const main = cargo.packages.find(({ name }) => name === 'openclick');
export const { version } = main;

/** Packages of other people that end up in the program. */
function linked() {
  const packages = new Map(cargo.packages.map((one) => [one.id, one]));
  const nodes = new Map(cargo.resolve.nodes.map((one) => [one.id, one]));
  const found = new Set();
  const visit = (id) => {
    const one = packages.get(id);
    // What only runs while OpenClick is built stays behind.
    if (found.has(one) || one.targets.some(({ kind }) => kind.includes('proc-macro'))) return;
    found.add(one);
    for (const { pkg, dep_kinds: kinds } of nodes.get(id).deps)
      if (kinds.some(({ kind }) => kind === null)) visit(pkg);
  };
  visit(main.id);
  return [...found].filter(({ source }) => source).sort((a, b) => (a.name < b.name ? -1 : 1));
}

const isLicense = (file) =>
  /^(licen[cs]e|copying|notice|unlicense|copyright)/i.test(file) && !file.endsWith('.spdx');
/** Some packages came without their license. Another one has the same text, or it is kept here. */
const MISSING = {
  'alloc-stdlib': (textsOf) => textsOf('alloc-no-stdlib'),
  selectors: (textsOf) => textsOf('cssparser'),
  'webview2-com': () => [read('app/installer/webview2-com.txt')],
  'webview2-com-sys': () => [read('app/installer/webview2-com.txt')],
};
function crates() {
  const all = linked();
  const textsOf = (name) => {
    const folder = dirname(all.find((one) => one.name === name).manifest_path);
    const files = readdirSync(folder).filter(isLicense).sort();
    return files.map((file) => readFileSync(join(folder, file), 'utf8'));
  };
  return all.map(({ name, version, license }) => {
    const texts = textsOf(name);
    const missing = MISSING[name]?.(textsOf) ?? [];
    assert.ok(!texts.length !== !missing.length, `look at the license of ${name}`);
    const url = `https://crates.io/crates/${name}/${version}`;
    return { name: `${name} ${version}`, license, url, texts: [...texts, ...missing] };
  });
}

/** The library of Rust is inside too, and its own notices come with the compiler. */
function rust() {
  const root = run('rustc', '--print', 'sysroot').trim();
  const [, release] = run('rustc', '--version').split(' ');
  const notices = join(root, 'share/doc/rust');
  const plain = (html) =>
    html
      .replace(/<[^>]*>/g, '')
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replaceAll('&amp;', '&');
  const [own, others] = readFileSync(join(notices, 'COPYRIGHT-library.html'), 'utf8')
    .split('<h2 id="in-tree-files">')[1]
    .split('<h2 id="out-of-tree-dependencies">');
  const files = readdirSync(join(root, 'lib/rustlib', TARGET, 'lib'));
  const names = files.flatMap((file) => /^lib(.+)-[0-9a-f]+\.rlib$/.exec(file)?.[1] ?? []);
  assert.ok(names.includes('std') && names.includes('hashbrown'), names.join(' '));
  const wanted = names.map((name) => name.replaceAll('_', '-'));
  const parts = others.split('<h3>📦 ').slice(1);
  const texts = parts.flatMap((part) => {
    const [, name] = /^(.+)-\d+\.\d+\.\d+[^<]*<\/h3>/.exec(part);
    if (!wanted.includes(name)) return [];
    return [...part.matchAll(/<pre>([^]*?)<\/pre>/g)].map(([, text]) => plain(text));
  });
  const summary = plain(own)
    .replace(/^\s+/gm, '')
    .replace(/^(?=File\/Directory)/gm, '\n');
  const licenses = ['MIT', 'Apache-2.0', 'LLVM-exception', 'Unicode-3.0', 'BSD-2-Clause'];
  return {
    name: `The Rust Standard Library ${release}`,
    license: 'MIT OR Apache-2.0, and what its own notices say',
    url: `https://github.com/rust-lang/rust/tree/${release}/library`,
    texts: [
      summary,
      ...licenses.map((one) => readFileSync(join(notices, 'licenses', `${one}.txt`), 'utf8')),
      ...texts,
    ],
  };
}

export function licenses() {
  const parts = [
    {
      name: 'Familjen Grotesk, the letters of the panel',
      license: 'OFL-1.1',
      url: 'https://github.com/Familjen-Sthlm/Familjen-Grotesk',
      texts: [read('node_modules/@fontsource-variable/familjen-grotesk/LICENSE')],
    },
    {
      name: 'The loader of Microsoft Edge WebView2',
      license: 'BSD-3-Clause',
      url: 'https://www.nuget.org/packages/Microsoft.Web.WebView2',
      texts: [read('app/installer/webview2-loader.txt')],
    },
    rust(),
    ...crates(),
  ];
  // Many share the same text. It comes once, with the names of all of them.
  const shared = new Map();
  for (const { name, texts } of parts)
    for (const text of texts) {
      const same = text.replace(/\s+/g, ' ').trim();
      const one = shared.get(same) ?? { text, names: new Set() };
      shared.set(same, { ...one, names: one.names.add(name) });
    }
  const line = '='.repeat(80);
  return [
    `OpenClick for Windows ${version}\nhttps://github.com/SirOtter0/OpenClick\n`,
    read('../LICENSE'),
    `${line}\n\nOpenClick contains work of other people. This is the list, with the license of each`,
    'part and the address of its source. The texts of the licenses come after it.\n',
    ...parts.map(({ name, license, url }) => `${name}\n    ${license}\n    ${url}`),
    ...[...shared.values()].map(
      ({ names, text }) => `\n${line}\n${[...names].join(', ')}\n${line}\n\n${text.trim()}`,
    ),
    '',
  ]
    .join('\n')
    .replaceAll('\r\n', '\n');
}
