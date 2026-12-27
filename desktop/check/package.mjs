// A package of the store on this machine. Only the store can sign it for everybody, so it gets a
// signature here that no other machine knows.
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { tool } from '../store/kit.mjs';
import { shell } from './stage.mjs';

export const { name, publisher } = JSON.parse(
  readFileSync(join(import.meta.dirname, '../store/identity.json'), 'utf8'),
);
const room = mkdtempSync(join(tmpdir(), 'openclick-package-'));
const strict = (script) =>
  shell(`$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; ${script}`);

let print;
/** Makes a certificate for this machine once, and signs a copy of the package with it. */
export function signed(file) {
  print ??= strict(`
    $own = New-SelfSignedCertificate -Type Custom -Subject '${publisher}' -KeyUsage DigitalSignature -CertStoreLocation Cert:/CurrentUser/My -TextExtension '2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}'
    $store = New-Object Security.Cryptography.X509Certificates.X509Store 'TrustedPeople', 'LocalMachine'
    $store.Open('ReadWrite')
    $store.Add([Security.Cryptography.X509Certificates.X509Certificate2]::new($own.RawData))
    $store.Close()
    $own.Thumbprint`).trim();
  const copy = join(room, basename(file));
  copyFileSync(file, copy);
  tool('signtool', 'sign', '/fd', 'SHA256', '/sha1', print, copy);
  return copy;
}

/** Installs it or updates it, and tells where Windows has put everything. */
export function add(file) {
  strict(`Add-AppxPackage '${signed(file)}' -ForceApplicationShutdown`);
  const { family, ...more } = found();
  const own = join(process.env.LOCALAPPDATA, 'Packages', family);
  return {
    ...{ family, own, ...more, start: `shell:AppsFolder\\${family}!OpenClick` },
    ...{ roaming: join(own, 'LocalCache/Roaming'), local: join(own, 'LocalCache/Local') },
  };
}
export const found = () =>
  JSON.parse(
    strict(`ConvertTo-Json -Compress @(Get-AppxPackage '${name}' |
      ForEach-Object { @{ family = $_.PackageFamilyName; version = $_.Version; home = $_.InstallLocation } })`).trim() ||
      '[]',
  )[0];
export const remove = () => strict(`Get-AppxPackage '${name}' | Remove-AppxPackage`);

/** The same package as the store would send it later, with a higher version. */
export function later(file, version) {
  const box = join(room, 'later');
  const next = join(room, `later-${basename(file)}`);
  rmSync(box, { recursive: true, force: true });
  tool('makeappx', 'unpack', '/p', file, '/d', box, '/o');
  strict(`$path = '${join(box, 'AppxManifest.xml')}'
    $all = [xml](Get-Content -Raw -Encoding UTF8 $path)
    $all.Package.Identity.Version = '${version}'
    $all.Save($path)`);
  tool('makeappx', 'pack', '/d', box, '/p', next, '/o');
  return next;
}
