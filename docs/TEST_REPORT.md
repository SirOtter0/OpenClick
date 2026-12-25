# Verification record

## 1.2.0 · 25 December 2026

This round checks the audit that the [changelog](../CHANGELOG.md) and the [security review](SECURITY.md#120-update-review) describe. The packages come from [b286654](https://github.com/SirOtter0/OpenClick/commit/b2866545db288bb860dd455e18a4105518dba7b4). Later commits hold documents, evidence and two test tools. Everything ran on Ubuntu 24.04 x86-64 with Node 24.22.3 and pnpm 11.25.0, in disposable profiles on a virtual display, against loopback pages, with the normal timer policies. The tests ran as root in a disposable container. Chromium refuses its own sandbox there, so it ran without one. The rounds below used it.

All [237 Vitest cases in 12 files](evidence/1.2.0/vitest.json) passed, 81 more than in 1.1.0. [V8 coverage](evidence/1.2.0/coverage.json) measured 2,362/2,488 lines (94.93%), 2,618/2,811 statements (93.13%), 572/629 functions (90.93%) and 1,468/1,666 branches (88.11%).

The locked installation, registry audit, formatting, ESLint, TypeScript, coverage, both builds, manifest inspection and strict Mozilla lint passed. The audit found no known vulnerability. Mozilla lint reported zero errors, notices and warnings. Each extension archive holds 24 files. An offline rebuild of the source archive reproduced all four files. The [workflow run](https://github.com/SirOtter0/OpenClick/actions/runs/51705591160) of `0188c6e` passed as well and printed the same four digests.

| 1.2.0 file                           | SHA-256                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| OpenClick-1.2.0-firefox-unsigned.xpi | `7be1c7d8be5d275baaf5b33c2c6d67c4a6e319a66a1912249a482cc081fb158e` |
| OpenClick-1.2.0-chromium.zip         | `ce8d05be7bb00c96d18c0afc4167dec26a38c0be09806b289ec359aafc736ca6` |
| OpenClick-1.2.0-source.zip           | `0a992beb0382df072e5e2bb27411577b519b1a1a1e46b4d806aa65b92848f898` |
| dependencies.json                    | `b381deda685358e3757f73ca86b1d8503d829ca165506299a726180ad83f850d` |

Two updates of development tools followed on the same day: `checkout` 7.0.1 and `setup-node` 7.2.0 in the workflow, and Playwright 1.66.1, typescript-eslint 8.77.0 and Vite 8.4.5. Both extension packages stayed byte for byte the same, so the results below still apply to them. With the new tools, both interface audits passed again in Chrome for Testing 160, and the `e2e` group passed there and in Firefox 162. The source archive and the dependency list have new digests.

| After the tool updates     | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| OpenClick-1.2.0-source.zip | `40d452a31d556f1716d6c8c9d95480bfc44a5ba704b991a0028b144ed746a5b1` |
| dependencies.json          | `195578743997dd1795a82817296cc22b4595b7501b8e19226cf11776e363ac42` |

### Installed groups

All 24 groups passed on the [recent](evidence/1.2.0/native.txt) and the [minimum](evidence/1.2.0/native-minimum.txt) versions. They contain four new results. Nothing is clicked on the way from the panel to the target. A run goes on while a frame navigates. A slow link is followed once. An element inside a component can be selected, played and recorded. Each of the four fails with the build of 1.1.0 in Chrome for Testing 160. The tab checks ran on all four versions too. The second page never received an action.

| Browser                           | 10 CPS | 100 CPS | 1,000 CPS | Hidden for 42 seconds | Tab changes                                           |
| --------------------------------- | -----: | ------: | --------: | --------------------: | ----------------------------------------------------- |
| Chrome for Testing 160.0.8195.19  |  10.02 |   99.92 |     561.0 |                    42 | [Unpacked](evidence/1.2.0/primary-chrome.txt)         |
| Firefox 162.0                     |  10.02 |  100.23 |     654.9 |                    42 | [Unsigned XPI](evidence/1.2.0/primary-firefox.txt)    |
| Chrome for Testing 120.0.6099.109 |   9.97 |  100.10 |     539.5 |                    42 | [Minimum Chromium](evidence/1.2.0/minimum-chrome.txt) |
| Firefox 142.0.1                   |  10.01 |  100.08 |     509.8 |                    42 | [Minimum Firefox](evidence/1.2.0/minimum-firefox.txt) |

The rates are single short samples on an idle machine. The numbers in the heading are the requests. The [timing study](PERFORMANCE.md) belongs to 1.0.0 and was not repeated.

### Before and after

These cases were measured with 1.1.0 or with the build before the fix, and again with the final packages. The four versions are those of the table above. The scripts for them were temporary. The regression tests in the repository cover the same behavior.

| Case                                               | Before                                            | 1.2.0                                     |
| -------------------------------------------------- | ------------------------------------------------- | ----------------------------------------- |
| **Follow cursor**, started in the panel            | 7 to 12 clicks on other buttons                   | None, also after a pause                  |
| Link to a page that answers late, in Chromium      | 34 requests in 3.3 seconds, the page never opened | One request, the page opens               |
| Page that navigates a frame or replaces its state  | The run ended in Chromium                         | 15 of 15 cases go on in all four versions |
| Page that blocks its thread for 6 seconds          | The run ended                                     | The run goes on                           |
| Double click on the picker, four different speeds  | The second press reached the page                 | No event reaches the page                 |
| Page dialog with an opaque background during a run | The controls were covered and did not react       | **Stop** and **Save** work                |

### Other native checks

- [Interface](evidence/1.2.0/interface.txt): 186 and 30 views in three languages and two themes, with 3,382 passing rule results in the first group, no violation, no missing label and no overflow. The 60 views with an unresolved contrast item are those of 1.0.0. A new step looks at the panel with forced colors.
- [Targets](evidence/1.2.0/targets.txt), [mixed buttons and waits](evidence/1.2.0/sequence.txt), [reassigned shortcut](evidence/1.2.0/shortcuts.txt), [two-tab conflict](evidence/1.2.0/conflict.txt) and [disable and enable](evidence/1.2.0/disable.txt) on both recent browsers.
- [Invalid files and a sequence of 2,000 steps](evidence/1.2.0/files.txt), also with the [minimum versions](evidence/1.2.0/files-minimum.txt).
- [Suspended background](evidence/1.2.0/background.txt) in Firefox, also in the [minimum version](evidence/1.2.0/background-minimum.txt), [two visible windows](evidence/1.2.0/window-firefox.txt) and [browser restart](evidence/1.2.0/restart.txt) in Chromium.
- [Update from 1.0.0](evidence/1.2.0/upgrade-firefox.txt): a real export, the new XPI and an import that restored the point and 23 CPS.

Two tools needed a correction, and their checks passed afterwards. The disable check pressed below the notice of a managed browser and now looks for the switch. The text recognition read an extra letter in the shortcut label at 700% and reads it correctly at 400%.

The twelve browser captures and the three panels are new. The Chromium captures hide the warning about the missing sandbox, which only concerns this container.

### Not covered

Windows, macOS, other keyboard layouts, screen readers, permanent signed installation and a session of several hours were not tested. The six-minute run in a hidden tab belongs to 1.1.0.

## 1.1.0 update · 20 December 2026

The [runtime change](https://github.com/SirOtter0/OpenClick/commit/bdd2ef1) adds explicitly approved single-point playback across tab changes. The test scripts and review materials are versioned separately from the original timing study. All installed tests used disposable profiles, a virtual Linux display, loopback documents and normal browser timer policies.

All [156 Vitest cases in 11 files](evidence/1.1.0/vitest.json) passed, including 18 new tests for session visibility, targeting, routing, cancellation and popup interactions. [V8 coverage](evidence/1.1.0/coverage.json) measured 2,033/2,256 lines (90.11%), 2,215/2,514 statements (88.10%), 485/566 functions (85.68%) and 1,162/1,437 branches (80.86%).

The [full installed regression run](evidence/1.1.0/native.txt) passed all 12 groups after the focused rerun, including the sequence wait assertions. Both primary browsers covered ordinary hidden-tab pause, profile editing, recording, lifecycle, page restrictions and the independent stop paths.

The frozen installation, dependency audit, formatting, ESLint, TypeScript, coverage, both builds, manifest inspection and strict Mozilla lint passed. The audit returned no known vulnerabilities. Mozilla lint reported zero errors, notices and warnings. Each extension archive contained 24 files. Rebuilding the review archive offline reproduced four identical outputs. The XPI and Chromium ZIP retained the fingerprints of the installed versions.

| 1.1.0 file                           | SHA-256                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| OpenClick-1.1.0-firefox-unsigned.xpi | `3b71e1ae079c9ddc441b64c4708226268626205e4db0ffceb6557004e785a66a` |
| OpenClick-1.1.0-chromium.zip         | `6c82cd5f9ae5216fb4cd04deb6960f40acb465379a88ea3ddf36f18be9452691` |
| OpenClick-1.1.0-source.zip           | `55827d9530c8f1e07c428cb2a78043d4d424b21e9d17d86741904576dbdebbff` |
| dependencies.json                    | `5b7001eb68089cd56c18cebe161407f8397126213bc4b9f09bb42602eebb5ee8` |

### Switching tabs

Choose Target A at 10 CPS, explicitly approve Across tabs, then open a second lab. The receiving page counted its own events while hidden. The rate below uses the interval between the first and last observed background events. An observed rate is specific to the browser and host.

| Browser                           | Hidden for 42 seconds | Measured CPS | Other tab | Evidence                                              |
| --------------------------------- | --------------------: | -----------: | --------: | ----------------------------------------------------- |
| Firefox 162.0.1                   |                    42 |        0.998 |         0 | [Installed XPI](evidence/1.1.0/primary-firefox.txt)   |
| Firefox 142.0                     |                    39 |        0.945 |         0 | [Minimum Firefox](evidence/1.1.0/minimum-firefox.txt) |
| Chrome for Testing 160.0.8195.19  |                    42 |        1.000 |         0 | [Unpacked](evidence/1.1.0/primary-chrome.txt)         |
| Chrome for Testing 120.0.6099.109 |                    42 |        1.000 |         0 | [Minimum Chromium](evidence/1.1.0/minimum-chrome.txt) |

Both browser families passed cancellation with zero actions, stop from a second popup, shortcut stop from the other tab, manual pause and explicit resume, switching away a second time, node replacement, navigation, a fresh ordinary start and a count limit of 16. The second page received no actions and showed no injected controls. Both Chromium versions had unloaded the extension service worker before the 42-second stop command. The new tests do not infer Firefox background-script state from the timeout.

The [six-minute run in Firefox 162.0.1](evidence/1.1.0/soak-firefox.txt) left the source hidden without any intermediate polling. It received 58, 59, 60, 56, 58 and 60 actions per minute. All 351 hidden actions reached A. No event reached the second lab. The browser stop command there left the original count stable at 361, including ten actions before the hidden sample. Other checks ran on the same host during part of this test. It demonstrates continued delivery under the observed conditions, without guaranteeing throughput or indefinite playback.

For a visible alternative, [two Firefox windows](evidence/1.1.0/window-firefox.txt) were placed side by side before picking the point. The source stayed visible without keyboard focus. The other window changed tabs between two six-second intervals. The original receiver measured 10.000 CPS at a request of 10, with 123 actions during the sample including the tab change. Neither tab in the other window received an action. Its stop command ended the session. A minimized or fully obscured window may behave differently.

### Updating and controlling the extension

The [Firefox upgrade test](evidence/1.1.0/upgrade-firefox.txt) exported a 23 CPS fixed point from the original 1.0.0 XPI. It removed the temporary extension, installed the 1.1.0 XPI, refreshed the lab and imported the file through the native picker. Import sent no actions. After Spanish confirmation the original point received 22.49 CPS in the foreground. Switching tabs delivered further actions to the original page. Stop from the other popup ended the run. The other lab stayed at zero. This verifies backup and restore, without relying on data surviving removal.

The [interface checks](evidence/1.1.0/interface.txt) covered the existing 186 views and [30 new combinations](evidence/1.1.0/across-audit.json) in English, Spanish and Catalan with light and dark themes. Axe reported zero violations. The layout checks found no unlabeled controls, clipped panels or unintended horizontal overflow. Six new fixed-point views needed [separate contrast calculations](evidence/1.1.0/contrast.json) because of the speed panel's decorative background. These checks do not certify every assistive technology or display.

The first Chromium 120 test included part of a blue heading in its logo search. Ending the search at the gap below the logo fixed the locator. The initial Chromium 160 sequence panel lacked the wait step after simulated input. The unchanged standalone test then passed. One Firefox upgrade run while other jobs were active measured 19.37 CPS, below the 23 ± 3 CPS check. The repeat kept the same tolerance and passed. Browser load can affect timing.

## 1.0.0 build · 20 December 2026

The acceptance run uses [5ab4be5](https://github.com/SirOtter0/OpenClick/commit/5ab4be5d887476851020dfaa34a8cce44077d8be). The later handoff revision records the evidence. Both browser packages and the review archive have the same build inputs. The phase notes at the end of this file are historical checkpoints, including earlier failures.

### Engineering and coverage

The frozen install, formatting check, ESLint with zero permitted warnings, strict TypeScript check, Vitest with V8 coverage, Chromium and Firefox WXT builds, manifest inspection and strict Mozilla lint passed. Both browser archives have 24 files. Mozilla lint reported zero errors, zero warnings and zero notices. The initial five moderate development dependency alerts were resolved. The final pnpm audit reported no known vulnerabilities.

All **138 tests in 11 files** passed. There were no failed or pending cases. See the [complete list](evidence/vitest.json) and [coverage by file](evidence/coverage.json).

| Suite       | Cases | Focus                                                                                             |
| ----------- | ----: | ------------------------------------------------------------------------------------------------- |
| Validation  |    30 | Input ranges, invalid numbers, unsupported shapes, program references                             |
| Engine      |    18 | Simulated monotonic clock, pause, budgets, cancellation, fallback, late work                      |
| Page        |    13 | Identity, positioning, privacy filtering and synthetic event sequences                            |
| Session     |    13 | Visibility, duplicate requests, teardown, removed indicators, disconnected contexts               |
| Popup       |    14 | Settings, live control, localization, profiles, long lists, editor transactions                   |
| Coordinator |    11 | Tab routing, sender validation, conflicting commands and revisions                                |
| Library     |    13 | Data migration, storage conflicts, corruption, JSON and locales                                   |
| Import      |    10 | File review, confirmation, cancellation, message checks, revision conflicts, mode-specific limits |
| Program     |     7 | Repetition, wait semantics, loops and macro independence                                          |
| Recorder    |     6 | Positions, timing, grouping, rejection, discard and bounds                                        |
| Foundation  |     3 | Browser metadata in all three languages                                                           |

| Measure    | Covered | Total | Coverage |
| ---------- | ------: | ----: | -------: |
| Lines      |   1,886 | 2,107 |   89.51% |
| Statements |   2,045 | 2,339 |   87.43% |
| Functions  |     451 |   529 |   85.25% |
| Branches   |   1,022 | 1,289 |   79.28% |

Core line coverage was 398/398, with 98.66% branch coverage. Platform code reached 272/285 lines, UI 823/896 and page integration 387/501. Vitest exercises the production logic with deterministic clocks, a DOM simulation and a simulated browser transport for the coordinator and popup. The 21 entry-point lines have no recorded Vitest hits. The installed browser runs exercise startup and native controls outside the coverage instrumenter.

### Installed desktop packages

Debian Linux 13 x86-64, Node 24.22.3, pnpm 11.25.0, Xvfb 1420 × 970, xdotool, English keyboard commands and normal browser protection and scheduling policies. All website activity was confined to a controlled loopback HTTP fixture. Chromium used the production unpacked MV3 directory and Firefox loaded the actual unsigned XPI temporarily. The builds were compared against their extracted members. The 12 primary groups all passed. See the [native run log](evidence/native.txt) for observed counts and the [browser instructions](../CONTRIBUTING.md#installed-browser-tests-on-linux) to reproduce them.

| Exercise               | Chrome for Testing 160.0.8195.19                                                                                                                                | Firefox 162.0.1                                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install and controls   | Popup, actual command bindings, visual selection, rates, keys and Escape passed                                                                                 | Popup, selection, rates, keys and Escape passed                                                                                                     |
| Playback               | Cursor, count 7, duration 480 ms, indefinite, popup closure, pause and explicit resume passed                                                                   | Same checks passed                                                                                                                                  |
| Targets and sequences  | Fixed A and bound B alternated. AABAAB with wait and repeat passed. Replacing B stopped dispatch.                                                               | Same order, timing and replacement checks passed                                                                                                    |
| Record and edit        | Cancel, physical form exclusion, save, AB replay, edit to AAB, zero before review and explicit new start passed                                                 | Same checks passed                                                                                                                                  |
| Profiles               | Real download, selection after creation, incompatible schema refusal, JSON import, 23 CPS point, persisted ES/dark and CA/light passed                          | Same transfer, refusal and persistence checks passed                                                                                                |
| Editors and statistics | Help, shortcuts, 125 ms to 8 CPS, 800 ms delay, keyboard reset in pause and exact 32 total passed. Copy, restore, delete, reorder targets and edit steps passed | Same checks passed, including Firefox keyboard focus on scrollable content                                                                          |
| Restricted contexts    | Disabled target and chrome://extensions/ rejected. Stop from the toolbar worked under strict page CSP.                                                          | Disabled target and about:addons rejected. Stop under strict CSP passed.                                                                            |
| Lifecycle              | Hidden pause, explicit resume, history, fragment, navigation, reload, tab close, lost indicator and repeated stop passed                                        | Same checks passed                                                                                                                                  |
| Background             | Worker disappeared during playback. Stop woke the coordinator.                                                                                                  | 36 seconds of playback without popup or messages and a successful stop. The separate visible status check confirmed event-page suspension and wake. |
| Context loss           | Extension reload stopped playback. No automatic start. The next explicit run stopped on first Escape.                                                           | Uninstall ended playback. No stale controls accepted input. An inert DOM host can outlast the add-on.                                               |

The [12 matching groups at the lower bounds](evidence/native-minimum.txt) also passed. Chrome for Testing 120.0.6099.109 and Firefox 142.0 both covered valid and invalid transfers, creation of a new profile, keyboard reset of the paused counter, exact delivery of 32 actions and lifecycle invalidation. The native import check measured 22.31 and 23.01 CPS respectively at 23 requested. It observes 46 actions with the original tolerance of ±3 CPS. The longer repeated study is separate. This confirms the field sizing correction and the review-tab flow on Chrome 120.

### Suspension, restart and reactivation

A [separate Firefox status check](evidence/background.txt) used a second window showing the built-in temporary extension manager. The lab stayed visible and focused. Firefox 162.0.1 showed the background script [running at startup](evidence/firefox/before.png), [stopped after 40 seconds](evidence/firefox/idle.png) and [running after the stop command](evidence/firefox/after.png). The receiver advanced from 7 to 408 and then to 413 actions. It continued to receive actions after the stopped status was observed. After the command and teardown the count stayed fixed. The test read only the visible status row, with no debugging session attached to the event page and no privileged Firefox automation flags. It sampled states and did not time the unload itself.

[Firefox 142.0](evidence/background-minimum.txt) also showed [Running](evidence/firefox/before-minimum.png), [Stopped](evidence/firefox/idle-minimum.png) and [Running](evidence/firefox/after-minimum.png). Its native status row is 26 px lower and the first OCR attempt read the wrong row. Sampling the correct row showed 6, 395 and 401 actions at the same checkpoints.

In the [Chromium restart check](evidence/restart.txt), Chrome for Testing was closed normally during playback. A new process with the same disposable browser profile and unpacked directory received zero actions before and after the popup opened. With the pointer over B, an explicit start delivered actions to the saved point A at 17.12 CPS with 17 requested. The count was stable for another second after Stop. A permanent Firefox installation is outside this check.

The [disable check](evidence/disable.txt) used a second window so the receiver remained visible. In both primary browsers the receiver stopped at eight actions when the test disabled OpenClick and remained unchanged on reactivation and popup opening. The initial Firefox check waited for every toolbar element to disappear after a new start and Escape. Firefox had retained the original inert host. The follow-up test tracked both elements individually, verified that the original one no longer accepted pointer input, required the new one to be removed, and checked that delivery ended with the first Escape. The count was stable for a further 1.2 seconds. Chromium also removed the original host.

### Targets, files and concurrent changes

The [target checks](evidence/targets.txt) resized the lab window to 1110 × 805, scrolled the document 135 px and shifted B by 210 px with 0.65 scaling. The absolute point on A and the center of the original B remained correct. A point outside the viewport delivered nothing. Both browsers stopped safely when B was covered, hidden, disabled, inert, transparent, marked aria-disabled or removed. Restoring it never restarted the program. The [example profile](examples/Lab-AAB.json) sent nothing during import, cancellation or confirmation. A separate Start delivered AABAAB including the wait in each loop.

The [native file checks](evidence/files.txt) passed in both primary browsers. The real chooser submitted an empty file, truncated JSON, invalid UTF-8, an unsupported schema version, an unknown property and a file of 524,289 bytes. Each produced the expected error and zero actions. Both browsers then imported a 2,000-step sequence, selected the last range, scrolled to the bottom, edited the last step to three repetitions, closed the action and delivered exactly BBB. The [two minimum versions](evidence/files-minimum.txt) passed the same six rejections and the same long-editor scenario. This gives 24 tested refusals and four exact replays through real native pickers.

A [mixed sequence](evidence/sequence.txt) used middle on A, right on B and a step override for two left clicks on A. The 220 ms and 420 ms target intervals and 110 ms override were checked against individual event gaps with an 80 ms tolerance. Use the separate [timing study](PERFORMANCE.md) for rate estimates. Each primary browser delivered ABAA three times with exactly six auxclicks, three context-menu events and six ordinary clicks. Pausing an indefinite loop for 1,350 ms inside a 1,200 ms wait preserved the unspent time on resume. Stop during the final wait prevented a fourth loop.

A [two-tab conflict check](evidence/conflict.txt) opened a valid file for review. With that preview still open the test changed the requested rate in the lab popup to 19 CPS. Explicit approval in the outdated tab produced a visible conflict and zero actions. Reloading and cancelling the review left point A and the updated rate intact. A fresh start delivered 19.04 CPS in Chromium and 19.03 CPS in Firefox. The first attempt to return to the Firefox review tab with Ctrl+2 did not change tabs on the Linux test desktop. Selecting the visible tab reached the same confirmation flow.

### Key bindings and captures

A [shortcut reassignment](evidence/shortcuts.txt) opened the browser's own shortcut settings from the action in both primary browsers. The test assigned Ctrl+Shift+9 in the native editor. The reopened panel displayed the new keys. They started, paused and resumed playback. The original Stop binding remained effective. In Firefox a click outside the action can be needed to uncover the settings. Reading the individual keycap avoided OCR substitutions in the full-panel image.

The Chromium screenshot run initially failed to locate the still-opening action on a busy desktop. An isolated run of the same suite with unchanged assertions captured all six Chromium views. Firefox had already completed its six views. No edited or reconstructed screenshot is used.

### UI and accessibility

The [186-case UI audit](evidence/popup-audit.json) ran in the installed Chromium extension at 394 × 598 CSS pixels for the popup and 394 × 820 for import using Playwright 1.66.0 and axe 4.14.1. It covered 31 views in English, Spanish and Catalan with each light and dark scheme. Keyboard focus, labels, horizontal sizing and the main configuration area passed. The large-profile cases used 256 targets, 2,000 steps, a macro and a count with a delay. The last step was edited without falling back to the first group. Invalid JSON, invalid UTF-8, future schema and oversized files were refused without creating a profile or starting a run.

The large editor review included six views both with and without a restricted-page warning. The file tab was audited at selection, error, preview and success. The initial prototype lost two of six error messages in Chromium 120 when the native picker closed its popup. A separate local tab now holds the file until confirmation. It is also possible to choose another file before submitting. The tests verify that reloading immediately after two mode changes preserves the last edit across ten consecutive attempts with a large library. The earlier implementation lost that edit on all ten reproductions.

The audit reported 3,382 passing rule results across views, no violations and 60 views with an incomplete color-contrast rule. Decorative backgrounds account for 30. The remaining 30 involved text in scrollable help, statistics, target and sequence areas. The independent [color calculations](evidence/contrast.json) used the CSS declarations for both themes. The lowest ratio among those selected pairs was 4.814 to 1. This supplements the scan and does not establish a general accessibility certification. Native screenshots were inspected separately. These were automated interactions and visual review by the assistant. No human usability or assistive technology session is claimed.

The [12 browser screenshots and three localized panels](images/) use the actual installed action on the local test fixture. The two promotional tiles are separate original graphics. OCR for the native editor test uses the numeric cell for Actions, since full-panel OCR misread a zero. The test verifies both the original and cleared values, then confirms that exactly 32 actions reached the receiver.

### Performance

The [performance study](PERFORMANCE.md) and [readback of raw timestamps](evidence/tables.md) cover 192 series. The 72 timer-only series compare scheduling strategies. The 120 installed trials consist of 70 visible rate trials, 48 scenario trials and two five-minute observations. Six idle samples and six hidden-tab checks provide additional controls. The receiver counted 235,495 logical actions across the installed trials. No action arrived after Escape. The longest observed delay from page key delivery to removal of the bar was 2.1 ms.

At 100 requested CPS the visible medians were 98.203 for Chromium and 98.845 for Firefox. At 1,000 they were 541.805 and 597.209. The separate five-minute runs at 250 requested CPS reached 205.237 and 239.773 respectively. These observations apply to the measured host and workloads. They do not establish an indefinite memory bound or a guaranteed rate.

### Reproduction, CI and security

[Verify 50564820205](https://github.com/SirOtter0/OpenClick/actions/runs/50564820205) passed. Two independent builds, local and on the runner, used the source ZIP, a fresh directory, a frozen lockfile and cached dependencies in offline mode. They reproduced both extension archives, the review source ZIP and dependency inventory byte for byte. The runner logged the same four SHA-256 values for the original and rebuilt packages. A command-line download of an earlier build encountered HTTP 403. The GitHub connector successfully retrieved the private archive. Its reported digest matched its actual bytes and all five members, including SHA256SUMS, matched local output. The exact final workflow link and head SHA are recorded outside the repository in the owner handoff.

The [security review](SECURITY.md) records the findings, their fixes and repeat checks. No unresolved critical or high issue is known. See [measurements](PERFORMANCE.md), [complete timing tables](evidence/tables.md) and [remaining limits](KNOWN_ISSUES.md). No Windows or macOS execution, store-signed update, permanent Firefox installation, human accessibility certification or public distribution is claimed.

## Earlier verification notes

Initial environment inspection on 2026-12-18 found Debian 13 amd64, Node 24.22.3, pnpm 11.25.0, Git 2.56.1, Chromium 156.0.8078.79, 2 CPU quota and 8 GiB cgroup memory. Firefox needs a local test install. No product tests had run at planning time.

Phase 0: frozen install, formatting, ESLint, TypeScript, 3 localization checks, both WXT builds, manifest inspection and strict Mozilla lint passed. pnpm audit returned zero findings after dev tool overrides. These checks cover scaffolding only.

Phase 1: strict compilation and ESLint passed. 49 tests passed in 3 files. Core line coverage at this checkpoint was 95%. Cases include early and late callbacks, cancellation, reentrancy, duplicate starts, invalid numbers, fractional conversion, bounded runtime, independent counter reset and cursor waiting.

Session checkpoint: the 9 protocol and lifecycle tests passed, including duplicate commands, stale documents, hidden tabs, disabled targets, missing indicators and synthetic input rejection.

Popup checkpoint: 70 tests, both manifests and builds, type checking, lint and strict web-ext passed locally before the real browser pass. The bundled lab opened with both temporary installations. Native Alt+Shift+O opened the action in both engines. The managed system Chromium instance did not expose a test endpoint. The dedicated Playwright distribution worked with its browser sandbox intact.

Phase 3: 77 tests in 6 files, no failures. The new sequence tests used a simulated monotonic clock and checked exact action times and identities. Initial browser shortcut enumeration found empty Chrome bindings for Alt+Shift+A and Alt+Shift+T. Replacement defaults need runtime verification.

Phase 4: five recorder tests passed with no simulated trust flags. Timeline tests feed coordinates directly. A separate DOM case confirmed that a real synthetic MouseEvent is ignored. Native keyboard and pointer checks in the controlled lab produced seven received click events in each browser in a short pilot. Firefox did not stop on the proposed Alt+Shift+S combination in that pilot. Track the replacement separately.

Phase 5: 92 tests passed across 8 files. Local transaction concurrency, corrupted stores, revision conflict, migration, import size and format, storage errors, locale detection and string parity were exercised. Native picker, start and stop were retested successfully on both Linux browsers using the revised defaults.

The timing baseline on 9f35876 used the unsigned XPI and unpacked Chromium build, but ran the primitive comparison in the fixture without dispatching events. Each strategy ran for at least 2.2 seconds per rate and repetition. Each browser yielded 36 samples with CPU and RSS observations. All time offsets are relative to the first callback, in microseconds in the gzip streams. The terminal smoke tests used the actual extension, including trusted keyboard shortcuts, the visual picker, the rate field, untrusted DOM events, Escape and the browser stop command.

Two regression tests now remove an error bar and hide an active toolbar. Both leave no scheduled actions or maintenance interval. All 11 session/protocol tests passed. A first Firefox uninstall stopped playback immediately but left a nonfunctional bar in page DOM. The follow-up used a browser-owned expiry on the shadow layer and confirmed a cleared visual state and no more events. Chromium also stopped and removed the layer on runtime reload. Chromium's unpacked reload requires Developer mode in the temporary profile. Manual restart succeeded with that setting.

The original popup layout passed core interactions but clipped the limited-run target controls. The adjusted version passed both installed UI paths. Real file transfer through native GTK choosers used a new temporary directory for each run. Both imports replayed point A at approximately 23 CPS. The initial tests checked labels in visual captures. An automated color check needed the image's virtual-canvas offset reset before reading a pixel.

In Chromium the browser worker disappeared from the target list without interrupting the active tab. The stop shortcut woke the coordinator. Firefox continued through a 36-second idle period and stopped by shortcut. Its event page was not instrumented. Both engines paused on a real visibility change, remained paused on return and stopped on pushState, hash changes, navigation and refresh. Tests use direct CDP for native Chromium focus because Playwright normally forces an active document. Firefox uses WebDriver BiDi and native input.

96 tests passed before the hybrid scheduler pilot, including new checks for timer cancellation and a sub-millisecond remainder. The pilot recorded 14 rates across the two engines. Delivered CPS varied at the high end. Escape always preceded or coincided with the observed teardown and the lab received no further events.

The first 90 Chromium UI scans identified 30 occurrences of one accessible-name mismatch on the statistics button. The button now exposes its visible metric labels and values. The footer and speed-card artwork remain inside their boxes. A second 90-scan run passed at 394px. Gradient contrast still needs review where automated checks return incomplete. An attempted viewport-relative root narrowed the actual Chromium action despite the fixed viewport checks. The change was reverted. Real popup checks complement the DOM tests.

The coordinator and UI integration pass ran 112 tests in 10 files. V8 coverage was 85.61% statements, 78.55% branches, 83.43% functions and 87.67% lines. Core line coverage was 100%. The simulated WebExtension transport runs real validation, coordinator and library code. jsdom tests supply the missing native dialog open/close methods. Real modal presentation and file dialogs are checked separately in installed browsers. The three long sequence pilots per browser completed full cycles with the correct alternating order. Actions 50402241925 passed on 41015ae.

The target and privacy revision passed 114 local tests. Chromium moved the action panel during sequence editing as a browser hint collapsed. Reacquiring the visible logo before input restored exact AABAAB playback. A synchronous runtime reload could destroy its CDP caller before it replied, so the lifecycle test now requests reload asynchronously and asserts removal of that context. The first run with this change exposed the post-reload stop regression. The native macro tests on both browsers verified the form fixture actually received a physical click, the recording played AB, an edit played AAB and a new document received zero before independent review and start.

The 12 session and protocol tests passed including invalidation between ticks. Three fresh temporary Chromium profiles each passed extension reload, zero automatic restart, manual restart, first Escape delivered to the main page and no subsequent actions. The fixture verifies the last timestamp is at most the time of the keyboard event. The test removes no browser throttles.

All 23 coordinator and page-session tests passed. Both browsers ran and stopped using the floating toolbar under a restrictive page CSP. Both rejected a disabled button without delivering clicks and explained the reason. The internal managers chrome://extensions/ and about:addons both produced the restricted-page notice. The Firefox test opens the manager using its own address bar. No privileged inspection of the internal page is enabled. OCR reads the popup alert region, since whole-panel OCR omitted its red text.

The last candidate run before staging 1.0.0 passed 119 tests across ten files. Coverage reached 85.97% statements, 78.18% branches, 83.86% functions and 88.09% lines. Core line coverage was 100%. The candidate generated six complete 1280 × 800 captures per browser and three localized action panels from each. The small-height fixture was changed to keep content above the floating bar and the final captures must use the staged build.

### Expanded checks on 19 December

The popup and real coordinator now pass 11 integration cases. Two new regressions exercise editing the last step of a 2,000-step list, keyboard focus across group boundaries, independent selection of a target block and contraction after deletion. The installed browser audit expanded to 21 views per language and theme. It exercises maximum-length target lists, long sequence and macro editors, count plus delay, four invalid file categories and a real edit of the last step. Its JSON preserves every inconclusive contrast item for review.
