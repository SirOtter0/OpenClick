# Contributing to OpenClick

Thank you for your interest. Bug reports, translations, documentation and code are all welcome. Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).

- **A bug or an idea.** Open an issue first, unless the change is small. Describe a page anyone can reproduce, such as [the local lab](docs/INSTALLATION.md#first-run-without-a-third-party-site). Leave out personal data, private pages and exported profiles.
- **A security problem.** Never use a public issue. Follow [the private reporting procedure](SECURITY.md).
- **A pull request.** Fork the repository, work on a branch and keep each change focused. Your contribution is licensed under the same [MIT license](LICENSE).

Review [the architecture](docs/ARCHITECTURE.md) and [decisions](docs/DECISIONS.md) before changing behavior. [AGENTS.md](AGENTS.md) holds the engineering rules for people and coding assistants. Only the owner publishes packages, signs a release or changes a store listing.

## Local setup

Use Node.js 24.22.3 and pnpm 11.25.0. Install with `pnpm install --frozen-lockfile`. Use `pnpm dev` for Chromium or `pnpm dev:firefox` to iterate on the UI. A development server can change extension behavior. Run the final checks on production builds.

| Command                                     | Result                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------- |
| `pnpm format:check` / `pnpm format`         | Check or apply Prettier                                                         |
| `pnpm lint`                                 | ESLint with zero warnings                                                       |
| `pnpm typecheck`                            | Generate WXT types and run strict TypeScript                                    |
| `pnpm test` / `pnpm coverage`               | Vitest or V8 coverage, including the simulated extension transport              |
| `pnpm build`                                | Chromium worker and Firefox background-script builds                            |
| `pnpm check:manifest` / `pnpm lint:firefox` | Inspect built files and run web-ext with warnings treated as errors             |
| `pnpm verify`                               | Format check, lint, types, coverage, builds and both package checks             |
| `pnpm audit`                                | Registry advisory check for locked dependencies                                 |
| `pnpm package`                              | Inventory, deterministic ZIP and XPI, separate source ZIP, readback and SHA-256 |
| `pnpm lab`                                  | Local test fixture at 127.0.0.1 port 4173                                       |

Run `pnpm audit && pnpm verify && pnpm package` after a clean install. On Linux run `(cd dist && sha256sum --check SHA256SUMS)`. See [SOURCE.md](SOURCE.md) to reproduce an archive without repository history.

## Installed browser tests on Linux

You do not need these tests to open a pull request. The browser suite uses a disposable X display per invocation. It never uses an operator's browser profile. Several suites can run at the same time. Run `check` and the benchmarks alone, because other work changes the timing. Use a standard English desktop, 1× scale and a user account that can start a sandboxed browser. Install Xvfb, xauth, xdotool, xwininfo (x11-utils), ImageMagick with X support, Tesseract English, system fonts and the browser shared libraries. On the verification machine these were under local tool paths or provided by Debian. Install Chrome for Testing with `pnpm exec playwright install --no-shell chromium` and use a stock Firefox with WebDriver BiDi temporary-add-on support. The tested versions are in [TEST_REPORT.md](docs/TEST_REPORT.md).

```sh
# Optional when firefox is already on PATH
export FIREFOX_BIN=/absolute/path/to/firefox
# Optionally point CHROMIUM_BIN at a compatible Chromium testing binary
pnpm verify
pnpm package
pnpm test:browser integration both
pnpm test:browser across-tabs both
pnpm test:browser across-tabs firefox longRun soak
pnpm test:browser across-ui chrome
pnpm test:browser audit chrome
pnpm test:browser screens both
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/target-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/file-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/background-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/window-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/restart-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/disable-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/shortcut-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/sequence-check.mjs
xvfb-run -a -s '-screen 0 1420x970x24 -nolisten tcp' node docs/tools/conflict-check.mjs
```

The across-tabs check uses actual browser tab changes on two loopback pages. It measures the hidden receiver, checks the other tab stays untouched, uses both emergency controls and exercises replacement, navigation, pause, return and count limits. The optional Firefox soak leaves the original lab hidden for six minutes without polling. The upgrade check needs the 1.0.0 XPI, which [the history can rebuild](#rebuild-100-for-the-upgrade-check). It covers a real export, replacement of the temporary add-on, re-import and a Spanish cross-tab run. The test verifies the old file digest before installation. The Chromium across-ui check separately scans five new views in each language and color scheme. Use the native run for visibility and timing observations.

The target check loads the example file through the extension's local review tab and the native chooser. It also checks scrolling, window resizing, transformed and obscured nodes and the effect of restoring a blocked target. The file check submits six invalid files to each browser, verifies the visible error and checks for unintended actions. It then imports 2,000 steps, edits the last repetition count through the real popup and verifies the exact replay on the receiver. The separate Firefox check reads the status row in the built-in temporary extension manager using OCR. It keeps the fixture visible and focused. The check reads Running, Stopped and Running again, then compares delivery counts. The restart check reopens a temporary Chromium profile after a normal browser exit with playback active. It checks for zero actions before an explicit new start, then checks the saved point and rate. The disable check toggles OpenClick in a second browser window and verifies teardown, continued inactivity after reenabling, then a fresh start and the first Escape. These checks use the same clean Xvfb desktop as the installed suites. The native manager controls depend on browser version and geometry. Inspect the screenshots in artifacts before adjusting coordinates for a new build. The [desktop test sheet](docs/DESKTOP_CHECKS.md) supports manual verification on other platforms.

The shortcut check reassigns the toggle in the temporary browser's own settings. The sequence check verifies registrations on the receiver, including target-specific buttons, interval overrides and an interrupted wait. The conflict check approves an older import preview after saving a change in a second tab. The stale file must be refused and the latest profile must still play. The controls in these tests never touch an existing browser profile.

The runner accepts `chrome`, `firefox` or `both`. Use `check`, `e2e`, `profiles`, `editors`, `surfaces` or `lifecycle` in place of integration for a focused run. For timing work, run these separately on a quiet machine. Do not mix them with other browser or build jobs.

```sh
pnpm test:browser benchmark both timers
pnpm test:browser benchmark both scenarios
pnpm test:browser benchmark both matrix
pnpm test:browser benchmark both soak
```

Benchmarks run from a Git checkout to record the exact revision. Preserve the two build directories and dist throughout a run. Browser timing uses normal priorities and browser protections. The Chromium native checks use direct CDP to preserve real focus and visibility. Firefox uses WebDriver BiDi for tab and lab control. Native shortcuts, pointer input, dialogs and rendered alerts are tested on Xvfb. Playwright and axe exercise Chromium popup views separately. No system-access flag is required for Firefox. Use only loopback fixtures, never live third-party sites.

### Rebuild 1.0.0 for the upgrade check

The release commit still produces the same archive. Build it in a separate directory, outside the checkout.

```sh
git worktree add ../openclick-1.0.0 5ab4be5d887476851020dfaa34a8cce44077d8be
(cd ../openclick-1.0.0 && pnpm install --frozen-lockfile && pnpm build && pnpm package)
pnpm test:browser upgrade firefox ../openclick-1.0.0/dist/OpenClick-1.0.0-firefox-unsigned.xpi
git worktree remove --force ../openclick-1.0.0
```

### Results

Output goes to ignored `artifacts/` and `coverage/`. Inspect failure screenshots for focus, font, toolbar or dialog changes before modifying input coordinates. Preserve behavioral assertions. Never commit browser profiles, transient download URLs or private test data. Review raw performance data before copying selected results into `docs/evidence/`.

## Change checklist

- Keep runtime code local, typed and bounded. Model imports as data. No executable expressions, host wildcards or stronger permissions without a documented need.
- Add deterministic clock and transition tests for engine changes. For target changes, test the exact selected node, movement, disappearance and replacement. Validate cancellation, form exclusion and saved identity review for recorder changes.
- Update popup labels, capture indicators and browser metadata in English, Spanish and Catalan together. Check keyboard navigation, focus, contrast, overflow, disabled states and native popup placement.
- Keep the lockfile current with intentional dependency changes. Recheck transitive advisories, overrides and [third-party notices](THIRD_PARTY.md). Use the original SVG and `sh scripts/icons.sh` with librsvg for intentional icon changes.
- Make small Conventional Commits. Explain behavior, evidence, remaining platform gaps and permission changes in the pull request. Record a lasting choice in [the decisions](docs/DECISIONS.md) and a visible change in [the changelog](CHANGELOG.md). The Verify workflow must pass on the head commit.

## Documentation and reproducibility checks

Compare a fresh run against the stored test names and coverage totals with these commands. If `pnpm verify` just completed, its coverage output is sufficient for the second step.

```sh
mkdir -p artifacts
pnpm coverage
pnpm exec vitest run --reporter=json --outputFile=artifacts/vitest.json
node docs/tools/test-evidence.mjs
```

For intentional updates, use `node docs/tools/test-evidence.mjs --record` after inspecting the run, then review the data changes in Git. The evidence omits local paths, timings and logs.

Run `node docs/tools/check-docs.mjs` to validate local Markdown references, screenshot dimensions, test counts and archived coverage. Run `node docs/tools/contrast.mjs | diff -u docs/evidence/contrast.json -` to recompute the specific palette checks for unresolved axe items. Check the additional views with `node docs/tools/contrast.mjs --across-tabs | diff -u docs/evidence/1.1.0/contrast.json -`. Compare the archived evidence tables with `node docs/tools/performance.mjs | diff -u docs/evidence/tables.md -`. For binary identity on a matching checkout use `node docs/tools/performance.mjs --verify-build`.

On Linux, after the initial frozen install and packaging step, run `sh docs/tools/rebuild.sh`. This expands the review-source ZIP into a new temporary directory, installs from the existing package cache in offline mode, rebuilds and compares all four files byte for byte. It prints the temporary directory for inspection. CI runs both checks before uploading any artifacts.
