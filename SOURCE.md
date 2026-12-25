# Rebuild OpenClick

This source package contains the unminified TypeScript, HTML, CSS, original artwork, fixed PNG icons, translations, tests and local build scripts for the two Manifest V3 extensions.

## Review environment

Use Debian 13 x86-64, Node.js 24.22.3 and pnpm 11.25.0. The independent Chromium and Firefox builds use WXT 0.21.5 and Vite 8.4.5. No signing key, browser account, private package or environment secret is required. Only the initial package installation and optional registry audit require network access.

Unzip the source into an empty directory and change to the directory containing package.json. Run the following in a terminal.

```sh
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm build
pnpm check:manifest
pnpm lint:firefox
pnpm package
(cd dist && sha256sum --check SHA256SUMS)
```

The packaged content to review lives under `.output/firefox-mv3/` and `.output/chrome-mv3/`. Compare the extracted unsigned XPI or ZIP with the corresponding folder, including manifest.json at its root. The archive writer uses sorted paths and a fixed timestamp. Files added later by a signing service change the resulting digest. The source archive is for review only. The Linux dependency inventory includes optional native tools specific to that platform.

For additional assurance run `pnpm verify` for formatting, lint, type checking, Vitest with coverage, both builds, manifest checks and strict web-ext lint. Run `pnpm package` again after any build. The separate installed browser tests use the loopback fixture in `fixtures/`. No fixture is bundled.

## Source map for reviewers

- `wxt.config.ts` defines the permission set, manifest differences and local asset policy.
- `entrypoints/` contains the background entry, the manually injected engine entry and the popup.
- `src/core/` contains the program cursor, scheduler, statistics, validation and local store.
- `src/page/` contains the target resolver, recorder, event dispatcher, visible controls and session owner.
- `src/platform/` contains the browser integration and runtime message validators.
- `src/ui/` and `src/i18n/` contain the editors and translations.
- `patches/` contains one compatibility patch for a dependency of the Firefox linter. pnpm applies it at install time. Nothing from it is bundled.
- `public/` contains original icons, browser metadata translations and bundled license notices. Use the supplied icons for the exact build. Regeneration is optional via `sh scripts/icons.sh`.
- `tests/` includes simulated-clock checks, local integration tests and installed-browser scripts.
