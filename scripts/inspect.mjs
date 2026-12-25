import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function filesUnder(dir) {
  return readdirSync(dir, { recursive: true })
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => statSync(join(dir, name)).isFile())
    .sort();
}

// No bundle may reach the network, run text as code, parse it as markup or use
// the page's own storage. Match names alone, as a minifier can drop the call.
const forbidden = [
  /\b(?:eval|Function|importScripts)\b/,
  /\b(?:fetch|XMLHttpRequest|WebSocket|WebTransport|EventSource|RTCPeerConnection|sendBeacon)\b/,
  /\b(?:innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|DOMParser|srcdoc)\b/,
  /\bdocument\.(?:write|writeln|cookie)\b|\b(?:localStorage|sessionStorage|indexedDB)\b/,
];

export function inspect(dir, family) {
  const files = filesUnder(dir);
  const read = (name) => readFileSync(join(dir, name), 'utf8');
  const manifest = JSON.parse(read('manifest.json'));
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const numeric = version.replace(/^1\.0\.0-rc\.(\d+)$/, '0.99.0.$1');
  assert.equal(manifest.name, 'OpenClick');
  assert.equal(manifest.version, numeric);
  if (family === 'chrome') {
    // WXT omits the optional display name when it equals the numeric version.
    assert.equal(manifest.version_name, version === numeric ? undefined : version);
    assert.equal(manifest.minimum_chrome_version, '120');
  } else {
    assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '142.0');
    assert.equal(manifest.browser_specific_settings.gecko.id, 'openclick@sirotter0.github.io');
  }
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions.sort(), ['activeTab', 'scripting', 'storage']);
  for (const key of [
    'host_permissions',
    'optional_host_permissions',
    'optional_permissions',
    'content_scripts',
    'externally_connectable',
    'web_accessible_resources',
    'update_url',
    'sandbox',
    'oauth2',
  ])
    assert(!(key in manifest), key);
  assert.deepEqual(
    manifest.background,
    family === 'firefox' ? { scripts: ['background.js'] } : { service_worker: 'background.js' },
  );
  if (family === 'firefox')
    assert.deepEqual(manifest.browser_specific_settings.gecko.data_collection_permissions, {
      required: ['none'],
    });
  else assert(!manifest.browser_specific_settings);
  assert.deepEqual(Object.keys(manifest.commands).sort(), [
    '_execute_action',
    'pick',
    'stop',
    'toggle',
  ]);
  assert.equal(manifest.action.default_popup, 'popup.html');
  assert.equal(manifest.default_locale, 'en');
  for (const lang of ['en', 'es', 'ca']) {
    const messages = JSON.parse(read(`_locales/${lang}/messages.json`));
    for (const name of ['description', 'toggle', 'stop', 'pick']) assert(messages[name].message);
    assert(messages.description.message.length <= 132);
  }
  assert.equal(
    manifest.content_security_policy.extension_pages,
    "default-src 'self'; script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'",
  );
  for (const item of [
    'background.js',
    'engine.js',
    'popup.html',
    'import.html',
    'licenses/OpenClick.txt',
    'licenses/Geist.txt',
    'licenses/WXT.txt',
  ])
    assert(files.includes(item), item);
  assert.deepEqual(manifest.icons, manifest.action.default_icon);
  assert.deepEqual(Object.keys(manifest.icons), ['16', '24', '32', '48', '64', '96', '128']);
  assert.equal(read('licenses/OpenClick.txt'), readFileSync('LICENSE', 'utf8'));
  for (const [size, path] of Object.entries(manifest.icons)) {
    const png = readFileSync(join(dir, path));
    assert.equal(png.readUInt32BE(16), Number(size));
    assert.equal(png.readUInt32BE(20), Number(size));
  }
  for (const file of files) {
    assert(!/(?:^|\/)\.|\.map$|\.pem$|\.env$|\.ts$/.test(file), file);
    if (file.endsWith('.js'))
      for (const pattern of forbidden) {
        const found = pattern.exec(read(file));
        assert(!found, file + ' uses ' + found?.[0]);
      }
    if (file.endsWith('.css'))
      assert.doesNotMatch(read(file), /@import|url\(\s*['"]?(?:https?:|data:|\/\/)/i, file);
    if (file.endsWith('.html'))
      assert.doesNotMatch(read(file), /<script[^>]+(?:https?:|data:)|\son\w+=/i);
  }
  console.log(`${family} ${manifest.version} · ${files.length} files · validated`);
  return files;
}
if (import.meta.main)
  for (const family of ['chrome', 'firefox']) inspect(`.output/${family}-mv3`, family);
