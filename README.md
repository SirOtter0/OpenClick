<p align="center"><img src="public/icons/128.png" width="104" height="104" alt=""></p>

# OpenClick

**Fast. Free. Open Source.**

[English](README.md) · [Español](README.es.md) · [Català](README.ca.md)

OpenClick is a free, local mouse automation extension for desktop Chromium and Firefox. Select a point or element, follow the cursor, or build a sequence from clicks and waits. Record eligible mouse clicks, edit them and replay them from a saved profile. Every feature is available without an account, ads, analytics or a paid tier.

**1.2.0 · MIT.** OpenClick is not in a browser store. [Build the packages yourself](#build-from-source) in a few commands, or take them from the [releases](https://github.com/SirOtter0/OpenClick/releases) if one is published. Firefox requires a Mozilla signature for permanent installation in ordinary release builds.

![OpenClick running in Firefox on its local click lab](docs/images/firefox-clicker.png)

## Install and try seven clicks

1. **Chromium** — extract `OpenClick-1.2.0-chromium.zip`. Go to `chrome://extensions/`, enable Developer mode, select **Load unpacked** and choose the folder containing manifest.json.
2. **Firefox** — go to `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…** and select `OpenClick-1.2.0-firefox-unsigned.xpi`. A temporary installation ends at browser restart.
3. On a page you control, open the blue action and select **Pick → Fixed point**. Click the intended point. Reopen the action, select **10 CPS → Click count → 7** and press **Start**.
4. To stop early, press **Esc** with the page focused or use **Stop** in the floating bar or popup. Closing the popup lets the run continue. With a normal start, hiding the tab pauses playback until you resume.

### Keep clicking in the original tab

With one fixed point in **Clicker**, select **Across tabs → Start**. Switch tabs. Open OpenClick in the new tab to check the original counter or press **Stop**. In Firefox the default stop command is **Ctrl+Shift+8**. In Chromium it is **Alt+Shift+S**.

The choice lasts for one run. A different element at the point, a reload or navigation ends it. The browser may slow or suspend the tab. See [the controls and limits](docs/USER_GUIDE.md#keep-one-point-running-across-tabs).

**For a steadier rate**, arrange two Firefox windows side by side before selecting the point. Keep the first page visible while switching tabs in the second window. A [short test in Firefox 162](docs/evidence/1.1.0/window-firefox.txt) yielded 10 CPS with 10 requested. Results vary by computer and page.

See [installation and checksums](docs/INSTALLATION.md) for all platforms. With an extracted source copy, run `node tests/browser/server.mjs` to try the [local click lab](http://127.0.0.1:4173/).

To try a sequence in that lab, reset its counters. Open **Profiles → Import JSON**. Choose the [example profile](docs/examples/Lab-AAB.json) in the new tab. Review the settings, click **Import and select** and close the tab. Reopen OpenClick on the lab. Select **Start** to review the two markers. Confirm only if they point to A and B. Press **Start** again. The sequence stops after four events on A and two on B.

## What you can configure

| Area       | Controls                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| Clicker    | CPS or milliseconds, start delay, count, duration or indefinite operation, left, right, middle and double click |
| Targets    | Page coordinates, the position of the pointer, exact HTML element, reordering and per-target timing             |
| Sequence   | Ordered click and wait steps, per-step overrides, repeats and finite or unlimited loops                         |
| Macros     | Explicit recording indicator, Save and Cancel, editable captured positions and intervals                        |
| Profiles   | Create, select, duplicate, rename, reset, delete, validate JSON imports and export locally                      |
| Statistics | Requested and measured rate, dispatch counts, active time, timing delay, step and progress                      |
| Interface  | English, Spanish and Catalan, system/light/dark themes, keyboard navigation and browser-managed shortcuts       |

**Use only where authorized.** Browser events are synthetic. Pages may ignore them or perform real actions in response. A point can hit different content after reflow. Saved elements needing a new binding require visual confirmation and another Start. The extension cannot control browser chrome, the operating system, inaccessible frames or protected pages.

The minimum interval is 1 ms. At 1,000 requested CPS, delivery depends on the browser and page. Read the [measured rates, distributions and resource costs](docs/PERFORMANCE.md). The [Linux installation tests](docs/TEST_REPORT.md) of this version cover Chrome for Testing 120 and 160 and Firefox 142 and 162. The performance study belongs to version 1.0.0. Native Windows and macOS verification is pending.

## Build from source

Use Node.js 24.22.3 and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm audit
pnpm verify
pnpm package
```

The two loadable directories are `.output/chrome-mv3/` and `.output/firefox-mv3/`. Archives, inventory and hashes are in `dist/`. The extension uses only activeTab, scripting and storage. Commands are handled by the browser. The document owns playback, including while the background is suspended.

## Questions, bugs and contributions

Open an [issue](https://github.com/SirOtter0/OpenClick/issues) for a bug or an idea. Leave out personal data and private pages. Report a security problem [privately](SECURITY.md). Pull requests are welcome after a look at the [contribution guide](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## Documentation

- [User guide](docs/USER_GUIDE.md) · [Known limits](docs/KNOWN_ISSUES.md) · [Privacy](PRIVACY.md)
- [Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Security review](docs/SECURITY.md) · [Report a problem privately](SECURITY.md)
- [Test report](docs/TEST_REPORT.md) · [Feature matrix in Spanish](docs/MATRIZ.es.md) · [Release gates](docs/RELEASE_CHECKLIST.md) · [Store kit](docs/STORES.md)
- [Roadmap](docs/ROADMAP.md) · [Progress](docs/PROGRESS.md) · [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md) · [Reviewer build](SOURCE.md) · [Third-party notices](THIRD_PARTY.md) · [MIT license](LICENSE)
