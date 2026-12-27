# Installation and local verification

This guide is about the browser extension. For OpenClick for Windows see [its own guide](desktop/USER_GUIDE.md#install).

OpenClick runs on desktop Chromium-based browsers and Firefox. The extension requires Manifest V3, browser commands and temporary access to the active tab. The minimum versions in the manifests are Chromium 120 and Firefox 142. See [the test report](TEST_REPORT.md) for the actual versions exercised. Desktop Windows, macOS and Linux are targets. The installed-browser tests in this repository were executed on Linux.

## Get the packages

OpenClick is not in a browser store. There are three ways to get the files below.

- **Build them.** Follow [Build and develop](#build-and-develop). This takes a few minutes and is the way to know exactly what you install.
- **Take a release** from the [releases page](https://github.com/SirOtter0/OpenClick/releases). The ones with the tag `v…` are the extension, and [1.2.0](https://github.com/SirOtter0/OpenClick/releases/tag/v1.2.0) is the newest.
- **Take a build from GitHub Actions.** Each run of the [Verify workflow](https://github.com/SirOtter0/OpenClick/actions/workflows/verify.yml) keeps its packages for seven days. GitHub asks for an account to download them. Use a run of `main`, never one of an unknown pull request.

## Choose a file

| File                                   | What to do with it                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `OpenClick-1.2.0-chromium.zip`         | Extract to a permanent folder and load that folder as an unpacked extension.                                                      |
| `OpenClick-1.2.0-firefox-unsigned.xpi` | Load temporarily with Firefox debugging tools. Regular installation in release Firefox requires Mozilla signing.                  |
| `OpenClick-1.2.0-source.zip`           | Extract separately to review or reproduce the builds. The root file [SOURCE.md](../SOURCE.md) contains the reviewer instructions. |
| `dependencies.json`                    | Inspect the packages, versions and license expressions installed on the build host.                                               |
| `SHA256SUMS`                           | Verify each file before extracting it.                                                                                            |

Local builds put all five files in `dist/`. The packages are unsigned.

### Verify downloads

Keep the files together. Run the command in their directory and compare against SHA256SUMS from a source you trust. The [verification record](TEST_REPORT.md) lists the values of the tested builds. A matching hash checks integrity. It cannot authenticate an untrusted source on its own.

| System             | Command                                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Linux              | `sha256sum --check SHA256SUMS`                                                                                                               |
| macOS              | `shasum -a 256 -c SHA256SUMS`                                                                                                                |
| Windows PowerShell | `Get-FileHash -Algorithm SHA256 -Path .\OpenClick-1.2.0-*, .\dependencies.json` and compare the four digests with `Get-Content .\SHA256SUMS` |

## Chromium

1. Extract the Chromium ZIP. Find the directory containing **manifest.json**, **engine.js**, **popup.html** and **import.html** directly inside it. Keep this directory in place.
2. Open `chrome://extensions/` or the browser's extension manager, such as `edge://extensions/`. Turn on **Developer mode** for manual loading. A managed browser can prohibit this.
3. Choose **Load unpacked** and select that directory. From a repository build you can select `.output/chrome-mv3/` directly.
4. Pin OpenClick from the extensions menu if desired. Visit an ordinary page you control and open the action. Pinning is optional.
5. For a local update, stop any running session, back up profiles, replace the contents at the same path and select **Reload** in the extensions manager. Refresh open test pages. Moving an unpacked copy may give it a new extension ID and a different storage area.

## Firefox

1. Open `about:debugging#/runtime/this-firefox`. Select **This Firefox** if needed.
2. Click **Load Temporary Add-on…** and select the unsigned XPI. For a local build you can select `.output/firefox-mv3/manifest.json`. If your file chooser filters the XPI, extract it as a ZIP and choose the extracted manifest.
3. Open an ordinary page you control. Choose **OpenClick** from the extensions menu or pin the action.
4. For a rebuilt directory, stop, export profiles and use **Reload** next to the temporary add-on. Refresh the test page.

Temporary installations end when Firefox restarts. Back up profiles before restart or removal. Do not rely on retention across different installations. Opening an unsigned XPI as a normal download can show a signing error. Use Mozilla's signing process for permanent installation in release Firefox. Never change signature enforcement for this test.

### Updating from an earlier temporary XPI

Stop playback and export each profile you need from **Profiles → Export JSON** before removing the old temporary copy. In `about:debugging#/runtime/this-firefox`, remove the previous OpenClick entry and load `OpenClick-1.2.0-firefox-unsigned.xpi` as a temporary add-on. Refresh the page. Verify the version under **Help & privacy**. If your profiles are missing, import your JSON backups. The profile format is the same in 1.0, 1.1 and 1.2.

Coming from 1.0.0, select one fixed point again. **Across tabs → Start** keeps that run going when you change tabs. Ordinary **Start** still pauses. See [the cross-tab controls](USER_GUIDE.md#keep-one-point-running-across-tabs).

## First run without a third-party site

With the source archive extracted and Node.js 24 installed, run the following from the source directory. This fixture uses Node built-ins only.

```sh
node tests/browser/server.mjs
```

Open [the loopback lab](http://127.0.0.1:4173/) in the same machine and browser. Keep the terminal open. Stop the fixture with **Ctrl+C** after testing. The web server binds only to 127.0.0.1 and serves an allowlist of local resources.

1. Open OpenClick. In **Clicker** choose **Pick → Fixed point**, then click the center of **Target A**. This confirmation should not increment the counters.
2. Reopen the action. Set **10 CPS**, choose the count limit and enter **7**. Start. The lab should report seven events on A and zero on B. The popup may close and reopen without restarting the run.
3. Set **Until stopped** and start again. On the page press **Esc**. Verify that the counter stops increasing. Also try the page's **Stop** button and the browser stop command.
4. With only A selected, choose **Across tabs → Start**. Open a second copy of the lab in a new tab. Wait a few seconds. Open the extension there and select **Stop**. Check that the first counter advanced while the second lab stayed at zero.
5. The page controls move aside if they cover a target. You can also move them with **↕**. See [the user guide](USER_GUIDE.md) for multiple targets, sequence timing, recording, controls, messages and data backup.

## Try a complete sequence

The [Click Lab example](examples/Lab-AAB.json) is a documentation file of this repository. The standalone source ZIP contains the build inputs and the fixture, without the example.

1. In the lab, select **Reset**. Leave **Target A** and **Target B** visible, enabled and uncovered. Open **Profiles → Import JSON** and select **Choose file** in the new tab. Choose **Lab-AAB.json**. Check **Click Lab · AAB × 2**, two targets and two loops. Select **Import and select**, then **Close**. OpenClick creates a new local profile. No events are sent.
2. Reopen OpenClick on the lab and select **Start** once. Check that the numbered markers are on A and B in that order. If either is wrong, press **Esc**. Select **Confirm** to accept the correct markers. Both counters should still be zero.
3. Start again. OpenClick sends two clicks to A, waits 350 ms, then sends one to B. It repeats that cycle once. At the end A should show **4** and B **2**. Pressing Esc early stops the sequence.
4. To return to your original settings, open **Profiles** and select your previous profile. You can delete the example separately. Use the example only on the local lab.

See [the desktop test sheet](DESKTOP_CHECKS.md) for additional keyboard, accessibility and lifecycle checks.

## Build and develop

Use Node.js 24.22.3 and pnpm 11.25.0. If pnpm is missing, install that version using [the pnpm installation instructions](https://pnpm.io/installation). Clone the repository, or extract the source archive into a new directory.

```sh
git clone https://github.com/SirOtter0/OpenClick.git
cd OpenClick
pnpm install --frozen-lockfile
pnpm audit
pnpm verify
pnpm package
```

For an extracted source archive, start with the install command. The source archive includes all build inputs. Development scripts are `pnpm dev` for Chromium and `pnpm dev:firefox` for Firefox. WXT development mode uses a local development server. Test final behavior with the production builds above. Local browser test dependencies, execution flags and coverage are described in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Troubleshooting

- **Page unavailable.** Open a regular HTTP or HTTPS document. Internal pages, extension stores, browser viewers, protected origins and embedded frames can deny access. An image, an SVG or an XML file that is open on its own cannot hold the page controls. File URLs also depend on local browser permissions.
- **The page is still loading or does not answer.** Wait a moment and try again. OpenClick gives up after about three seconds and starts nothing later. **Stop** works at any time. If the page stays frozen, close its tab.
- **The run waits.** With **Follow cursor**, move the pointer onto the target and leave it there for a moment.
- **No keyboard response.** Check **Settings → Keyboard shortcuts**. Check focus, reserved shortcuts, keyboard layout and the operating system. The toolbar and popup operate independently of shortcut assignments.
- **The run ended on its own.** Check whether the click follows a link to another page or to a file. A run never continues into a new document.
- **Target missing or blocked.** Check that the selected item is still visible, enabled and uncovered. Re-select a replacement yourself. A saved element in a different document requires confirmation and a separate start.
- **Old popup or concurrent change.** Stop, reopen the action and check the active profile before starting again. Storage writes have revision checks.
- **Removal.** Stop, export any needed profiles and remove the extension in the browser's extension manager. Delete any exported files separately. Refresh the page to clear any inert DOM left by abrupt removal.
