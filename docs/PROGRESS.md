# Delivery log

## 2026-12-18 · Planning

- Local Git initialized on main. The workspace contained no OpenClick checkout. Read the brief and wrote the ten-phase plan and engineering constraints before implementation.
- GitHub identity confirmed. The repository lookup returned 404 and the GitHub App was denied createRepository and POST /user/repos (403). Requested a private empty destination accessible to the integration. No remote writes succeeded at this point.
- Next: phase 0 tooling, official API guidance, CI and separate browser builds. Continue locally while the remote is unavailable. See ROADMAP.md for pending work and RELEASE_CHECKLIST.md for exit criteria.

## Phase 0 · Foundation

Locked toolchain, MIT, original icons, localized metadata, MV3 builds, restricted permissions, deterministic archives and pinned read-only CI configured. Local checks passed. The first audit with web-ext surfaced five moderate transitive advisories, resolved by overrides. The initial Vite preload polyfill used fetch, so it was removed. Remote creation remains blocked. Next: engine and deterministic tests.

## Phase 1 · Engine

Implemented strict bounded model and validation, fractional CPS conversion, active-time scheduler and cancellable sessions with independent progress and statistics. The core accepts multi-target and track instructions so later editors share one executor. No browser dispatch is claimed yet. Next: page identity, event semantics, manual injection, popup and lifecycle.

## Phase 2 · Targets and event dispatch

The page resolver uses document points, viewport cursor positions and weak node references. A structural address restored in another document requires visual confirmation. Removed, covered, hidden or disabled nodes fail closed. Dispatch emits untrusted pointer, mouse, click, auxiliary, context-menu and double-click events. Twelve DOM tests passed including replacement and cancellation. Next: connect the page, background and popup.

## Phase 2 · Document sessions

The GitHub repository became available. Verified SirOtter0/OpenClick is empty, private and writable. The coordinator, local storage transaction queue, typed protocol, per-document session, visible controls and recorder plumbing are connected. Storage and recording still need editor workflows and real browser checks. The popup is next.

## Phase 2 · Popup

The first push to the private main branch succeeded and Actions run 50344678530 passed. Basic popup controls, three locales and the visible toolbar loaded in Firefox 162.0.1 and Chrome for Testing 160.0.8195.19 on Linux. An initial narrow Firefox popup clipped a repeat label, so the root now declares the intrinsic width. The next checkpoints exercise the connected editors, session flows and persistence.

## Phase 3 · Ordered playback

Sequence and target editors use the same validated instruction cursor as the engine. Verified nested repeats, per-step overrides, consecutive waits, stopping mid-cycle, infinite loops and a 2,000-step input. Clearing an idle marker now preserves the popup's document identity. Next: review the recorder and run cross-browser workflows.

## Phase 4 · Recorder

Connected the explicit recording indicator and save/cancel buttons, trusted mouse filtering, structural targets, interval capture, double-click grouping, bounded timeline, independent macro targets and editing. Split the timeline from the trust check for deterministic tests. Five recorder tests passed, including synthetic rejection, discard, storage bounds and privacy. Native capture and replay remain part of the browser gate.

## Phase 5 · Local profiles and preferences

Profile CRUD, strict JSON transfer, per-profile timings, local theme and language, keyboard navigation, shortcuts and localized help are wired. 92 tests passed. Real Linux browser checks confirmed the revised keyboard defaults. Further coverage for native UI, import/export, accessibility and display sizing is tracked with compatibility. Next: measure performance in the loopback lab and exercise shipped UI paths.

## Phase 6 · Timing primitives

Added a loopback-only event counter and disposable, protected browser harness. Captured 72 timer-only trials in Linux with the default browser scheduling policies. Archived aggregate JSON and compressed timestamps under docs/evidence. Both engines have postTask and the high-rate timer results support testing it with absolute deadlines. The full pipeline, stress scenarios and sustained runs still need measurement. Actions 50348016445 passed on 9f35876.

## Phase 7 · First compatibility findings

Native limited-run screenshots exposed clipped controls. A smaller rate card for extra settings and a separate scrolling wrapper now keep the picker and start/stop controls visible in both engines. The modal can grow beyond a short underlying list. Empty tracks cannot start. Popup, settings, sequence, recording and picker surfaces were inspected in Linux. Real tab deactivation needs unmodified browser focus, so native runs now use direct CDP for Chromium and BiDi for Firefox. Playwright remains available for targeted UI checks.

## Phase 7 · Playback, storage and lifecycle

Both temporary installations passed native cursor movement, exact count, duration, unlimited start, closing a running popup, pause, resume, stop, mixed targets, sequence editing, target replacement, cancellation, trusted macro recording and ordered replay. The real file choosers exported and restored the test profile in both browsers. Calibrating the theme pixel assertion revealed an ImageMagick canvas offset and an experiment with a viewport-relative root narrowed the native Chrome panel. Kept the explicit 394px root. Rechecking complete UI flows on the adjusted build.

Chromium's worker actually stopped while the test continued receiving clicks. Both browsers handled tab switches, navigation, reload, tab close and repeated stop. A Chromium reload and a Firefox uninstall ended playback. Firefox's background lifetime was not directly observed.

## Phase 6 · End-to-end pilot

Both profiles received events at each of seven configured rates. Short, single-run pilots informed the new delay choice. They are separate from the final repeated results. Verified the new behavior with two more deterministic tests. Extended the scenario harness to ingest a 2,000-step sequence via the production JSON importer and check every observed target. Next measure the finished builds without other browser suites running.

## Phase 8 · Protocol and UI review

Remote Verify run 50402241925 passed for 41015ae. Both native profile imports, dark Spanish and light Catalan persistence passed in corrected tests. The long-track pilot completed 3 runs of at least 2,000 actions in order in each browser. A stale popup could have started a newer profile from another window. UI requests now carry their accepted storage revision. The coordinator checks it before starting, picking or recording. Stops still bypass storage. Added integration tests for the coordinator and popup, including a stop during an unfinished read. Current local suite passes 112 cases. Further work covers defensive checks, release assets, final measurements and a second pass.

## Phases 7–8 · Recording and review

The recorder now distinguishes relative positions when the layout moves and excludes external form controls and ARIA input ancestors. Review markers use the stored offsets, with the original node checked again at acceptance. Both installed browsers ignored a physical form click, saved two ordinary clicks, replayed them, edited the first step to repeat twice, and required both confirmation and a separate start after navigating. Two Chromium driver issues were corrected. A follow-up identified an Escape failure after a live Chromium extension reload. Treating that as a release blocker until resolved and retested.

## Phase 8 · Emergency stop after a reload

Resolved the previous blocker. In Chromium, invalidating a context during a click could leave a detached listener able to consume the next session's first Escape. The old instance now aborts its listeners when the context fails, including on dispatch failure and before processing Escape. A deterministic regression checks disposal before the watchdog. Three consecutive native extension reloads with a new start each stopped on the first Escape.

## Phase 8 · Restricted surfaces

Added an installed-browser check for strict page policies, a disabled target, and the internal extension manager. Firefox could complete the scripting request without an eligible receiver on about:addons. The first connection now reports the page restriction, while an established session can still report a lost connection. Shortcut preparation errors remain available in the popup. Unrelated tab updates do not cause messaging or badge writes. The error layout keeps controls in view.

## Phase 9 · Archive workflow

Verify run 50404580751 passed on private main at 8e2bd6d. Added an explicit source allowlist, build instructions, local license notices and a platform-specific dependency inventory with all 16 direct and 499 installed versions. The 128px store icon has a 96px drawing and 16px transparent margins. The two candidate packages and source archive passed byte-for-byte extraction checks. All four checksums including the inventory verified locally. Full rebuild and final package checks remain.

## Phase 8 · Empty recording controls

Save remains unavailable on both the page and popup until the recorder accepts the first click. Cancel stays accessible, the toolbar status has a live semantic role and the popup test covers both states. All nine popup integration cases and type checking passed. Enabled ESLint unknown-global checks for the JavaScript tools and fixtures.

## Phases 6–9 · Staging for final validation

The last candidate passed all 119 tests, strict lint, types, manifests and packaging. Both installed browsers generated native captures, including the updated recording control. Added idle baselines, repeated hidden-tab checks and complete-sample assertions to the performance harness. Stage 1.0.0 for the final evidence run. This version number identifies the binaries under test. Release acceptance still depends on the full verification record, final private CI and repository checks.

## 2026-12-19 · Manifest validation

Resumed the private 1.0.0 build at 5d183ee. The frozen install and all 119 tests passed. WXT intentionally drops version_name when it matches the numeric version. The original candidate inspection expected the redundant display field. The revised check asserts the release shape and continues to require a display name for candidates.

## Phases 6–9 · First private 1.0.0 build

Commit 0257aad passed Verify 50470263754. All four SHA-256 values from the remote build log matched the local files, including the review-source ZIP. The storage endpoint for direct artifact download returned HTTP 403, so the comparison used the successful job's checksum output. All 48 installed scenario runs completed. Six background checks produced no hidden clicks or automatic restarts. Added a separate timestamp and resource verifier, localized readmes, privacy and security documents, store drafts, artwork, architecture, development, installation and user instructions. The repeated matrix and sustained tests are in progress. Keep the software revision fixed while collecting measurements.

## Phase 6 · First complete measurements on 0257aad

The independent reader matched both binary digests against all 120 installed-extension trials. Together with the original 72 primitive trials, 192 timestamp series were recomputed successfully. The receiver counted 241,946 logical actions. Both five-minute runs completed and stopped on Escape. At 250 requested CPS the rates were 199.309 in Chromium and 248.080 in Firefox. See [the methods and observations](PERFORMANCE.md) and [the generated tables](evidence/tables.md).

## Phases 7–8 · Extended editor review

A visual review of the shortcuts screen found that the page stop key ran into its label. The row now uses a localized description and a separate Esc keycap. The long-list editor previously reset to the first group on every edit. Changed it to remember a range of up to 50 items, with direct access to every range and focus tracking when moving between them. The 11 popup tests, type checking and lint passed. New tests include editing step 2,000, moving across a boundary and deleting the only target on the last page.

Expanded the installed Chromium audit from 90 to 126 combinations. The final 36 use a profile with 256 targets, 2,000 steps, a macro and a delay plus a count. All 126 passed layout and axe checks. Review the 42 incomplete color-contrast results separately. The file input also rejected corrupt JSON, malformed UTF-8, an unknown schema and an oversized file. No action started during these imports or edits. The expanded native editor checks passed on both engines before the UI change. Recheck all installed flows and both performance suites with the revised archives. Keep the 0257aad measurements as historical evidence until the revised runs have been validated.

## Phase 8 · Revised private build

The frozen install, dependency audit, format check, strict ESLint and TypeScript, 121 tests, both production builds, manifest inspection and strict Mozilla lint passed. V8 line coverage is 88.41% overall and 100% in core. The first independent rebuild reproduced all four files byte for byte. Test-only changes now retain the specific nodes requiring contrast review, so rebuild the final source ZIP as well.

Checked 126 popup states on the revised packages with no axe violation, unlabeled control or unintended overflow. The audit reports inconclusive contrast on 24 views containing the speed background and 18 with scrollable content. The separate calculations check the selected colors, with a minimum ratio of 4.814 to 1. Captured six installed views in each browser at 1280 × 800 and English, Spanish and Catalan panels. Chrome for Testing includes its own browser banner. All native test groups are being rerun with the revised builds.

## Phase 9 · Local reproduction and CI

The revised review ZIP passed a second offline extraction and reconstruction. The Chromium ZIP, Firefox XPI, source archive and installed license inventory compared byte for byte with the originals. Added checks for documentation, captured test evidence, selected contrast values, benchmark table regeneration and an isolated offline source build to Verify. The archived time series at this checkpoint describe 0257aad. The next controlled run will replace the installed-series evidence with the hashes of the revised release files.

## Phases 7–9 · Tests of the reviewed packages

[Verify 50489900870](https://github.com/SirOtter0/OpenClick/actions/runs/50489900870) passed on [f9b7a7b](https://github.com/SirOtter0/OpenClick/commit/f9b7a7bf903fb31708921ed95c8a93f3b921f95a). The GitHub connector retrieved the private artifact after a command-line HTTP 403. The downloaded ZIP matched the service's reported SHA-256. All four outputs and SHA256SUMS matched local files. The [12 installed-browser groups](evidence/native.txt) passed on Chrome for Testing 160.0.8195.19 and Firefox 162.0.1. In both, an unsupported import preserved the active profile and editing or clearing statistics did not reset the action budget.

Separate clean installations in Chrome for Testing 120.0.6099.109 and Firefox 142.0 covered the lower version bounds in the manifests. Both completed playback, macro, restricted-page and lifecycle checks. Firefox 142 also completed the original profile and editor tests. Chrome 120 rendered a different scrollbar. Reading the Statistics heading and the Actions value from their exact cells confirmed the keyboard reset, original limit of 32 actions and editor checks on that browser. Its profile flow is under separate review after a native focus issue. Keep these exploratory checks separate from the primary samples.

## Phases 6–8 · Compatibility finding on Chrome 120

Completed all 120 installed trials on f9b7a7b. The receiving page recorded 242,312 actions and all 192 time series, including the separate timer comparison, passed the independent reader. The additional scroll, resize, occlusion and lab example checks passed in both primary browsers.

The lower-bound browser run found a real editing regression. Chrome 120 focused an empty name field but never showed a caret or inserted characters. The same issue affected retyping after deleting a name and empty ordinary number fields. Isolation tests varied one CSS property at a time inside the test profile. Intrinsic height with vertical padding recovered typing and preserved the 39 px control size. The large speed control already supported typing at all five sizes tested. Keep release acceptance open until corrected packages pass the lower-bound checks, both primary suites, timing verification and CI.

## December 20 · Input and profile recheck

The adjusted field geometry restored empty-field editing in Chrome 120. Creation, renaming, export and retention of the selected profile passed, as did the full editor group in both lower-bound browsers. A separate valid file selection kept the imported profile and its six-action sequence ran only after review and Start. The locked install, dependency audit, 121 tests, both packages and an offline rebuild passed. In Chrome 120 on Linux the file chooser could dismiss the popup before a rejection message was readable. A short 9-event timing sample in Firefox 142 was also outside its 23 ± 3 CPS check. Both require a focused recheck.

## December 20 · Profile transfer and second UI review

Chrome 120 sometimes destroyed the action before it finished reading a file. A session-only reminder prototype recovered four of six deliberately invalid selections. Replaced that approach with a local review tab on both browsers. It has no transfer storage and no page controls. Only explicit confirmation submits the file to the revision-checked writer. Dismiss the action after opening this tab since Firefox could keep it above the file review. Normal profile tests passed on both primary browsers and on the two lower bounds during development. The active mode determines whether the review shows a click limit or a loop count.

The expanded UI review detected overflowing long names in the file preview and excess scrolling when a page restriction shares a panel with a large track or a delayed count. Corrected both layouts. The first 160 states passed before a rapid popup reload showed an earlier mode. In a separate controlled check with six large imports, ten of ten runs reloaded Macros after switching back to Clicker. The popup queued a second edit in memory until the first write finished. Closing the document could discard it. Resolve the writer handoff and repeat the same test. The locked install, dependency audit, 132 local cases, static checks, builds, original evidence validation and offline rebuild passed at this checkpoint.

## December 20 · Save ordering and replay

The same rapid-change experiment now restored Clicker in ten of ten runs with six large imports. The background owns pending snapshots. Same-chain changes can replace an unstarted write and the reply contains only the revision. The edits of an unrelated window cannot take over a pending chain. The focused 38 tests passed, including disposal while storage is blocked, load ordering, latest-edit playback, stale continuations, failed writes and malformed acknowledgements.

The installed Chromium checks passed 186 combinations of 31 views, three locales and two themes. That covers six large editor states both with and without a page warning, plus all four file review states. 3,382 passing rule results, no flagged violations, no measured overflow and no missing labels. The 60 incomplete contrast cases are addressed separately by the palette checks. A preview now shows the actual loop policy of a sequence or macro and only shows the clicker limit in clicker mode. Added the immediate-reload regression directly to the installed suite for the final run.

## December 20 · Packaged regression pass

The [software revision](https://github.com/SirOtter0/OpenClick/commit/5ab4be5d887476851020dfaa34a8cce44077d8be) passed the frozen installation, registry audit, strict verification, 138 tests, build inspection and offline rebuild. Checked the [successful private workflow](https://github.com/SirOtter0/OpenClick/actions/runs/50564820205), its original and rebuilt digests and the downloaded artifact. The four outputs and SHA256SUMS matched byte for byte.

Both the [primary installations](evidence/native.txt) and the [minimum versions](evidence/native-minimum.txt) completed their 12 groups. The separate Chromium accessibility and layout run passed all 186 states and ten consecutive immediate reloads with seven large imports. The geometry tests and the included [lab example](examples/Lab-AAB.json) passed on both primary browsers. File checks covered six invalid inputs and the last editor step on both browsers.

The Firefox automation protocol restricts direct evaluation inside extension pages. Read the built-in status indicator from a visible second window instead. The [primary](evidence/background.txt) and [minimum](evidence/background-minimum.txt) Firefox installations showed the background stopped while the receiver continued to count. The Stop command woke it. The first attempt on 142 read a different row. Adjusted the capture location for this version and repeated the same assertions. Chromium kept the profile and stayed idle after a full process restart.

Both [disable and re-enable checks](evidence/disable.txt) passed. The first Firefox check confused an inert node left after disabling with the replacement toolbar. Verified pointer hit testing on the original node, a distinct active replacement, removal of the replacement on the first Escape and a stable receiver after shutdown. The original host can remain until navigation.

## December 20 · Additional installed coverage

All four versions passed the [native file](evidence/files.txt) and [minimum version](evidence/files-minimum.txt) cases. Across the four profiles the native pickers rejected 24 invalid inputs and the last step of a 2,000-step list replayed BBB four times. Both primary installations also passed [mixed-button sequence and wait](evidence/sequence.txt), [remapped command](evidence/shortcuts.txt) and [two-tab conflict](evidence/conflict.txt) checks.

The original full-panel shortcut OCR confused plus signs and small letters. Reading the exact keycap and then using the new assignment verified the setting. The Firefox Linux test selected the visible review tab when Ctrl+2 did not change tabs. The first Chromium capture could not locate a still-opening action. Running the unchanged capture group by itself completed all six views. Refreshed all 12 installed screenshots and the three localized action panels.

## December 20 · Final measured packages

Kept the software revision fixed for the full [performance study](PERFORMANCE.md). The installed packages completed 70 visible trials, 48 scenario trials and two five-minute runs. The receiver counted 235,495 logical actions and observed none after Escape. The longest interval from key delivery to removal of the controls was 2.1 ms. At 1,000 requested CPS, visible medians were 541.805 in Chromium and 597.209 in Firefox.

The [independent readback](evidence/tables.md) covered all 192 timing series including 72 timer-only comparisons, verified the package fingerprints and reproduced the tables. The verification tools now check the installed records, localized screenshots, sample profile, test names, coverage totals, accessible names and measured color pairs. The [release checklist](RELEASE_CHECKLIST.md) distinguishes the tested builds from the final handoff revision. The Spanish report delivered with the archives records the final commit, private workflow and downloaded artifact comparison.

The private engineering phases are complete. Windows and macOS native checks, assistive technology coverage, owner review and store signing are outside the verified Linux installations. See the [desktop worksheet](DESKTOP_CHECKS.md) and [remaining limits](KNOWN_ISSUES.md). No account enrollment, payment, submission, release or visibility change was performed.

## December 20 · 1.1.0 fixed point across tabs

Added per-run confirmation for one point, an identity check before dispatch, a shared BG badge, a scoped remote stop and a session-only route back to the original receiver. No new permissions or changes to the profile format. Ordinary starts pause when hidden. Language and theme checks cover the new controls. Updated the architecture, privacy and permission reviews.

The first focused checks passed strict TypeScript and 156 test cases. The new browser scan initially used an implicit Chrome global. Referencing the browser global explicitly fixed lint. The installed Firefox 162.0.1 and Chrome for Testing 160.0.8195.19 builds delivered 42 actions each in a 42-second hidden window at 10 requested CPS. The second page received no actions. Returning did not restart a manually paused run. Both stop paths worked.

## December 20 · 1.1.0 installed verification

All four installed versions passed the fixed-point suite. The first Chrome 120 run found a test locator that confused the remote heading with the logo. Detecting the gap below the logo fixed it. The original Chrome 160 sequence group missed the simulated wait input. The standalone rerun passed the same order and timing assertions. The new UI checks cover 30 combinations in addition to the existing 186 views, with no axe violations.

Firefox 162.0.1 received [351 hidden actions in six minutes](evidence/1.1.0/soak-firefox.txt) and none on the second lab. The stop shortcut ended the session. A [real export from 1.0.0, temporary add-on replacement and re-import](evidence/1.1.0/upgrade-firefox.txt) retained the point and 23 CPS setting. The first run measured 19.37 CPS under concurrent load. A separate repeat measured 22.49 CPS and passed the original tolerance. The Spanish screenshots in the install guide are from the new Firefox build.

A fresh [12-group native run](evidence/1.1.0/native.txt) passed on both primary browsers. The [side-by-side Firefox check](evidence/1.1.0/window-firefox.txt) measured 10.000 CPS at a request of 10 with the source visible while the user switched tabs in the other window. The other two tabs received no events. The [verification record](TEST_REPORT.md) separates these results from the 1.0.0 timing study.

## December 20 · 1.1.0 packaging

The frozen install, dependency audit, format, lint, strict type check, test coverage, browser builds, permission checks, Mozilla lint, export archives, historical timing readback and offline rebuild passed. Each binary contains 24 files. The [recorded digests](TEST_REPORT.md) match the two installed builds. The updated handoff includes Spanish Firefox screenshots, the unsigned XPI and a guide for choosing between a hidden tab and a second visible window. The guide passed width checks in Firefox and Chromium and light and dark axe checks in Chromium. Private synchronization, the exact workflow result and the artifact comparison are recorded in the accompanying delivery report.

## December 25 · Audit of 1.1.0

Started from `6e09827`. The locked install, verification with 156 tests and both builds passed. The registry audit did not. Seven advisories had appeared in parse5 and domutils, which only the Mozilla linter and the test DOM use. Pinned the patched releases. domutils 4 no longer exports six names that css-select 5 reads, so a small patch restores them. The linter reports the same findings on a deliberately faulty extension with and without the change.

Read every source file and tried each suspicion in a real browser before changing anything. The first group concerned pages that do not answer. A page with a blocked thread left the action empty in every tab, and a start could take effect after the user had given up. Replies now have a limit and starts expire. A stop stays queued. The second group concerned the page controls. Full screen and modal dialogs covered them or made them inert, and the second press of a double click reached the page below.

## December 25 · Frames, links and components

Chromium reports loading for every history entry of a tab, including those of frames. The coordinator took that for a new page and ended the run. Asking the document solved it. Fifteen cases with frames and history entries behave the same in Chrome for Testing 120, 159 and 160 and in Firefox 142 and 162.

A link to a slow page exposed the opposite problem. The old document lives until the server answers, and every further click started the navigation again. A loopback server counted 34 requests in 3.3 seconds in Chromium, and the page never opened. The run now ends with the click that starts to leave. The server receives one request, also at 1,000 requested CPS.

Compared the selection rules with what a physical click reaches. Icons with `aria-hidden`, transparent switches, documents deeper than 64 levels, unusual element names and controls inside open components were refused or missed without a reason. They now work. A closed component still receives the click as a whole.

The last finding came from watching a start in the panel with **Follow cursor**. The run began at the place where the pointer had left the page, and it clicked everything on the way back to the target. The browsers delivered 7 to 12 clicks to other buttons. A run that begins with the pointer outside the page now waits until it rests. The other buttons received none.

## December 25 · Preparation for the public

Searched every revision, image and workflow log for credentials, personal data and local paths. Nothing had to be removed. Rewrote the introduction, installation, privacy, security and contribution texts for readers without access to the owner. Added a code of conduct, issue forms, a pull request template and grouped dependency updates. The version is 1.2.0. Permissions, content security policy and profile schema did not change. The visibility of the repository is unchanged and belongs to its owner.

## December 25 · 1.2.0 verification

Kept the packages of `b286654` fixed for the whole round. All 24 installed groups passed on Chrome for Testing 160.0.8195.19 and 120.0.6099.109 and on Firefox 162.0 and 142.0.1, with the tab changes on all four. The rates were measured alone on an idle machine. The interface audit covered 186 and 30 views without a violation. The export from the original 1.0.0 package was restored in this version.

Two of the nine companion checks failed at first, both because of the test. A notice about a managed browser moved the switch in the Chromium extension manager, and the click missed it. The text recognition read `Ctrl+Shnift+9` from a correct picture. Both tools were corrected and passed on both browsers. The full-screen experiment in Firefox counted no action, because the saved point fell on another part of the enlarged page. The controls were visible and Escape ended the run.

The offline rebuild reproduced all four files. The [verification record](TEST_REPORT.md) has the digests, the measured cases before and after, and the list of what was not covered. Windows, macOS, a new timing study, signing and the visibility of the repository remain open.

## December 25 · Merge and tool updates

The owner approved the merge into `main`, and the Verify workflow passed there. The first run of the grouped updates ended with an error. It had tried TypeScript 7.1.2, which the linter does not support yet. TypeScript and the Node types are now raised by hand, and the next run ended without an error.

The owner accepted the two proposals that remained: two workflow actions, and Playwright, typescript-eslint and Vite. Both extension packages stayed byte for byte the same. The [verification record](TEST_REPORT.md) has the new digests of the source archive and the dependency list.

## December 25 · Public repository

The owner approved what the security policy and the code of conduct say on their behalf, made the repository public and turned on private vulnerability reporting.

Checked afterwards from outside, without an account: the introduction and its images, the policies and the project links open, and GitHub accepts both issue forms. The network of the test environment blocks the workflow pages and the report form. The GitHub API confirms that those runs exist and that the form is active. No package has been published.

## December 25 · Desktop version: throwaway probe

The owner asked for a Windows program that keeps clicking in one application, also in games such as Cookie Clicker, while the person works in another. No part of that program has been built. A [throwaway probe](https://github.com/SirOtter0/OpenClick/blob/5e65e46a4548d09f858dea23e03a1d3c548d07c5/spikes/windows-probe/README.md) first answers whether background clicks work at all. It lives on a branch and changes nothing in the extension.

The first build, made on Linux, ended at once on real Windows although it ran under Wine. The linker had written wrong relocations, so the probe is now built with the Microsoft tools. The second measurement found two faults of the probe: it took the keyboard from the person, and its cover did not hide browsers like a normal window does. Both were corrected and measured again.

Pressing the control through accessibility was counted in every program and situation of the test. Mouse messages failed in covered Chromium windows. The README of the probe has the table and what was not measured.

Waiting for the owner: the result of the probe with the real game on their computer. The written design comes after that and needs their approval.

## December 25 · Desktop version: written design

The owner chose the panel of OpenClick with its own click engine and asked for the design. It is [written](superpowers/specs/2026-12-25-desktop-app-design.md), with a [Spanish version](superpowers/specs/2026-12-25-desktop-app-design.es.md) for the owner, and waits for their approval. No part of the program has been built.

Longer measurements came first, because the design promises that the program can be left alone. In seven runs of twenty minutes every one of the 12,000 clicks arrived. The same measurements found a fault of the probe: Firefox answers the first question with its whole window, and the clicks on that were lost. A second version corrects it and also tries the normal speed of ten clicks a second. They also showed that Edge puts a page to sleep that nobody can see, and that nothing tells OpenClick so. The design therefore makes it wait there instead of counting clicks that pile up.

Waiting for the owner: their approval of the design, and the result of the second probe with the real game.

## December 25 · Desktop version: approval and plan

The owner approved the design. They asked for the finished program, and then for a prompt with which Claude Code tries it on their computer and publishes the extension and the program. The [plan](superpowers/plans/2026-12-25-desktop-app.md) says how it is built, task by task. The real Cookie Clicker is tried at the end, before anything is published.

Before the plan, a second throwaway check settled on real Windows what the design had left open. Closing the panel leaves no WebView2 process, so one process is enough. Chrome and Edge tell by themselves whether a page can be seen. In Firefox a click on a point could end in the tab in front, so OpenClick has to ask which one that is. The parts of the panel that both programs share leave the two packages of the extension the same byte for byte.

## December 26 · Desktop version: the program

`desktop/` holds the program, built in the order of the [plan](superpowers/plans/2026-12-25-desktop-app.md). The engine came first: when to click, when to wait and what is remembered, with the same cases for sequences as the extension. The clicks followed, checked from the first day on real Windows desktops in eight programs. After them came the panel, the icon, the shortcuts, several targets, sequences, profiles, the question after a restart and the installer in three languages. The [user guide](desktop/USER_GUIDE.md) says what it does, and the [architecture](ARCHITECTURE.md#openclick-for-windows) how.

The real desktops found what no test on Linux could show. A program that hung held a press, and OpenClick then clicked more often than asked. In Firefox a button that is gone answers like one that is disabled. The panel came back over the game when somebody chose a target within three seconds. The frame went around the whole window of Firefox after it had been minimized. When a program made with Electron was open twice, only one of its windows was offered. The checks now look at each of these cases.

The throwaway probes and their workflows are gone. The links to them lead to the commits that still have them.

## December 26 · Desktop version: review and long check

A review of the whole branch by its author found one fault that a person would notice. Who chose the target with a double click pressed it with the second click. The program now keeps that click, and a double click on **Pick** chooses nothing. A fresh pair of eyes has not read the code.

The long check found a worse one. The design said that other windows may cover Edge, because its page had stayed awake in the earlier measurements. Behind an ordinary window Edge put it to sleep after fifteen minutes, and 2,992 of the 12,000 clicks were missing. With that time set to thirty seconds, the clicks piled up and arrived all at once when somebody looked at the page again. With a strip of the page in sight every click arrived. In Edge OpenClick now waits until a part of the page is in sight, and the panel asks for it.

With both changes every scene passes on the real desktops, and in fifteen sessions of twenty minutes all 12,000 clicks arrived each time. One scene of the panel had failed because it depended on the speed of the machine. It now decides itself when the program answers. The numbers are in the [test report](desktop/TEST_REPORT.md), and what is still open in the [known limits](KNOWN_ISSUES.md#openclick-for-windows).

Waiting for the owner: the real Cookie Clicker on their computer, and then the two releases. Nothing of this is on `main` or published yet.

## December 26 · Desktop version: a panel with less text

The owner asked for a panel that is simpler to use. The first answer was one sentence whose words can be changed, with one button below it. It was built, and its scenes pass in Chromium on Linux. The owner does not like it, because it is still text, and wants drawings and buttons that stand for what they do. Of two proposals they chose a mouse that is plugged into the window of the game. They also want a second way to aim: clicks where the pointer is, turned on and off with a combination of keys.

The sentence stays on this branch only until the mouse replaces it. What is behind it goes on: the state, the questions to Rust, the words, the letters and the checks. None of it has been tried on Windows yet. The installer in the [release steps](releases/README.md) is the one from before, and the program is not published before the new panel has passed the same checks.

## December 26 · Desktop version: the mouse and the pointer

The sentence is gone. The panel is now the mouse that the owner chose: its buttons choose the click, a line between a turtle and a hare the speed, and its cable leads to the window that gets the clicks. In place of the window there can be the pointer. Then **Ctrl + Shift + F7** turns the clicks on and off wherever it is, and they keep out of the way: they wait on OpenClick, on the taskbar and on the desktop, stop for a held mouse button, and begin only when the pointer rests after such a place. The [design](superpowers/specs/2026-12-26-mouse-panel-design.md) says what was asked and what was decided, and the [decisions](DECISIONS.md) why.

A look through the finished panel found three faults, each with a scene that failed first. A notice pushed the line of the speed out of sight. Two labels below the round buttons almost touched in Catalan. A limit went back to 100 when its picture was pressed again. The runs on Windows found three faults of the checks themselves: Firefox asked for a place in the taskbar, right above the icon of OpenClick, and got the click that was meant for the menu. On slow machines one scene looked at a list of the panel before it was drawn, and another one at the list of notices before Windows had filled it.

All scenes pass on the real desktops, and in sixteen sessions of twenty minutes all 12,000 clicks arrived each time, one of them at the pointer. The [test report](desktop/TEST_REPORT.md) has the numbers, and the [release steps](releases/README.md) hold the installer that was tested. The packages of the extension are byte for byte the same as before.

Waiting for the owner: the real Cookie Clicker on their computer, and then the two releases. Nothing of the program is on `main` or published yet.

## December 27 · Desktop version: a package for the Microsoft Store

The owner's computer has Smart App Control, which blocks the installer because it has no signature. The owner chose the way through the Microsoft Store, which signs what it distributes. There is now a package with the same program, a [kit](desktop/STORE.md) with the texts in three languages, the answers for the forms and the pictures, and [steps in Spanish](desktop/STORE.es.md) for what only the owner can do. No account, name or package has been sent.

On a real desktop the package installs, clicks, updates and goes away without a trace, and Microsoft's own certification kit passes it. One thing had to change in the program: from a package Windows showed none of its notices, because it knows the program there under another name. The scene for it failed first. The example policy for Smart App Control in Windows accepts the signature of the store, but no computer that has it on has tried OpenClick.

Three things came up on the way. With Firefox on a slow machine, Start said once that it cannot find the target, because the program had just been opened and OpenClick looked for four seconds only. It now has until twenty seconds after its start, and the scene for it failed first in Firefox, Edge and Chrome. A scene of the panel looked at an animation of 380 ms and was too late on a slow machine, so it now holds the animation. And `zbus` got an advisory. It belongs to the Linux part of Tauri, which cannot use the corrected version yet. The workflow makes sure that it is not in the program for Windows.

The final run holds everything once more with this program: every scene, sixteen sessions of twenty minutes with 12,000 clicks each, the package and Microsoft's kit. The [test report](desktop/TEST_REPORT.md) and the [release steps](releases/README.md) now name its installer.

With the owner's permission the privacy policy, and nothing else, went to `main`, because the store needs it at a fixed address.

The owner has created the account and reserved the name OpenClick. The package now carries the identity that Partner Center gave it. Nothing has been sent to Microsoft yet.

The run with that identity failed twice in the scene with the keyboard alone, always at the first start on a machine. The identity had nothing to do with it: the package before did the same now and then. While the person chooses, the panel is hidden and does not hear that Enter comes up. For two seconds the browser inside then takes the next Enter for one that is still held, and the panel ignored it as such. It now forgets the key as soon as it loses the keyboard. For the same reason Enter chooses a target only when it comes up, or a finger that stays on it could press Start as well. The scenes for both failed first.

That run found something worse on its way. In one of eight runs the icon next to the clock still said "Running" after a stop. While looking for the reason, Explorer was held on purpose, and then the keys for Stop did nothing until it answered again: 6.8 seconds when it hung for eight, 13.8 when it hung for fifteen, each time on three machines. OpenClick writes the count into its icon every second, Windows makes the caller wait for the taskbar, and the caller was the thread that hears the keys. It now asks the taskbar first, on another thread and with a limit, and writes the text later if there is no answer or if Windows did not take it. The new scene failed with the package before on three machines. Whether the old text in the icon had the same cause is not known: it did not come back in 135 more stops.

With both corrections everything ran once more, and all 45 jobs passed the first time: every scene, sixteen sessions of twenty minutes with 12,000 clicks each, the package with the owner's identity and Microsoft's kit. The [test report](desktop/TEST_REPORT.md) and the [release steps](releases/README.md) name this run and its installer. What is left for the store is the owner's: upload the package and submit it.

The owner has submitted the package to the Microsoft Store. Microsoft has not decided yet, and nobody has installed it from there.

The owner has published the extension: [OpenClick 1.2.0](https://github.com/SirOtter0/OpenClick/releases/tag/v1.2.0), with the tag on `e7ee6d0`. Its five files were downloaded without an account. Their digests are those of the tested packages, both manifests say 1.2.0 and ask for the same three permissions, and every link in the notes opens.

Microsoft approved the package. The owner installed it from the store on their own computer, which has Smart App Control, and says that it works. The readmes and the guide on this branch now lead to the store. They go to `main` when the store shows OpenClick to everybody, because the link has to open for whoever reads them.
