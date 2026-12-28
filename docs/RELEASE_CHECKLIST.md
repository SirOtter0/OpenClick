# OpenClick release gates

This checklist covers the desktop packages. The [verification record](TEST_REPORT.md) identifies the builds and separates installed checks, simulated environments and pending platforms. The [feature matrix](MATRIZ.es.md) records the level of verification for each feature. Earlier candidate results are historical.

## OpenClick for Windows 0.1.0

- [x] The engine, the panel and the clicks have tests, and every scene of `desktop/check` passes on real Windows desktops. See the [test report](desktop/TEST_REPORT.md).
- [x] Twenty minutes in each program, covered and minimized, in Edge with a strip of it in sight, and in Chrome at the pointer. Every click counted, no letter lost.
- [x] No connection of the program, no WebView2 with the panel closed, nothing that starts by itself.
- [x] Installation without administrator rights, update, removal with and without the profiles.
- [x] Audit of the npm and the Rust packages, licenses of everything that the installer contains, and the packages of the extension byte for byte the same.
- [x] Three languages, keyboard, light, dark and high contrast. [Privacy](../PRIVACY.md#openclick-for-windows), [known limits](KNOWN_ISSUES.md#openclick-for-windows) and [user guide](desktop/USER_GUIDE.md).

### Owner steps for the Windows program

The [steps in detail](releases/README.md) hold the commands, the digests and the texts of both releases.

- [x] Publish the extension first, with the tag `v1.2.0` on the commit that was tested.
- [ ] Try the installer with the real Cookie Clicker on a computer of the owner: one hour behind other windows, the counter of the game, the four ways to stop, and the question after both programs were closed.
- [ ] Merge the branch, and check that Verify and Desktop pass on `main`.
- [ ] Create the release with the tag `desktop-v0.1.0`, with exactly the installer that was tried and its `SHA256SUMS`. Say that it has no signature.

### Owner steps for the Microsoft Store

The package, the texts and the pictures are ready. [The steps in Spanish](desktop/STORE.es.md) say what to do on each page.

- [x] The package installs, clicks, shows its notices, updates and goes away without a trace, and the Windows App Certification Kit passes it.
- [x] Create the free account for individual developers and reserve the name.
- [x] Put the three values of _Product identity_ into `desktop/store/identity.json`.
- [x] Take the package from the newest run in which every job passes.
- [x] Bring the privacy policy to `main`, whose address the store shows.
- [x] Submit it, and install it from the store on a computer with Smart App Control.
- [ ] Compare the counter of the real game with that of OpenClick.
- [ ] Open it to everybody.
- [ ] Merge the branch after that, because its readmes link to the store.
- [ ] Download it once from outside and compare the digest.
- [ ] If you like, name the program in the description of the repository too. It speaks only of the extension.

## 1.2.0 audit and public repository

- [x] Every finding with an installed effect has a reproduction, a fix and a regression test. See the [security review](SECURITY.md#120-update-review) and the [changelog](../CHANGELOG.md).
- [x] All [tests](evidence/1.2.0/vitest.json) and [coverage](evidence/1.2.0/coverage.json). Same permissions, content security policy and profile schema as 1.1.0.
- [x] Installed groups on the [recent](evidence/1.2.0/native.txt) and the [minimum](evidence/1.2.0/native-minimum.txt) browser versions, tab changes on all four, [186 and 30 interface scans](evidence/1.2.0/interface.txt) and the [remaining native checks](TEST_REPORT.md#other-native-checks).
- [x] [Profile transfer](evidence/1.2.0/upgrade-firefox.txt) from the original 1.0.0 build to this version.
- [x] Locked installation, audit, format, lint, type check, two builds, package inspection, strict Mozilla lint and byte-identical offline rebuild. The [verification record](TEST_REPORT.md) lists the SHA-256 values.
- [x] Search for credentials, personal data and local paths in every revision, image and workflow log.
- [x] Reporting, contribution and conduct documents, issue forms and grouped dependency updates.

### Owner steps for a public repository

These are decisions and settings of the owner. The open ones are not part of this revision.

- [x] Merge the reviewed branch into `main` and check that the Verify workflow passes there.
- [x] Change the visibility under **Settings → General → Danger Zone**. The whole history, the issues and the old workflow logs become visible with it.
- [x] Turn on **Private vulnerability reporting** in the security section of **Settings**. The [security policy](../SECURITY.md) and the [code of conduct](../CODE_OF_CONDUCT.md) point to it.
- [ ] Turn on **Dependabot alerts**, **Secret scanning** and **Push protection** in the same section.
- [ ] Protect `main` with a ruleset: no force pushes, no deletion, and Verify must pass. Allow other contributors to run workflows only after approval.
- [x] Add a description.
- [ ] Add topics. Turn off the wiki and the projects if they stay empty.
- [x] Create a [release](https://github.com/SirOtter0/OpenClick/releases/tag/v1.2.0) with the five files of `dist/`. Its Firefox package is marked as unsigned.

## 1.1.0 fixed-point update

- [x] Explicit single-point confirmation with the original pause policy for other starts, no profile grant and no new permissions. See the [security review](SECURITY.md#110-update-review).
- [x] 156 [tests](evidence/1.1.0/vitest.json), [coverage](evidence/1.1.0/coverage.json) and the [localized interface checks](evidence/1.1.0/interface.txt).
- [x] [Real tab changes on four browser versions](TEST_REPORT.md#switching-tabs), including both emergency controls, zero activity on the second page, original node checks, navigation, pause and count limits.
- [x] [12 integration groups](evidence/1.1.0/native.txt) on the two primary builds and the [two-window Firefox check](evidence/1.1.0/window-firefox.txt).
- [x] [Six minutes in Firefox](evidence/1.1.0/soak-firefox.txt) and a [profile transfer between the two temporary XPIs](evidence/1.1.0/upgrade-firefox.txt).
- [x] Locked installation, audit, format, lint, type check, two builds, package inspection, strict Mozilla lint and byte-identical offline rebuild. The [verification record](TEST_REPORT.md) lists the four SHA-256 values.

The following entries describe the 1.0.0 release and its own measurements.

## 1.0.0 engineering and usability

- [x] Functional clicker, independent stop controls, exact limits, initial delay, selection, multi-target timing, sequences, recording, editing, profile persistence, JSON transfer and statistics. See [the user guide](USER_GUIDE.md) and [browser checks](evidence/native.txt).
- [x] Confirmed suppression of duplicate starts, cancellation, stale commands, review of saved elements, hidden-tab pause, context loss and repeated stop. No known live orphan timer or unintended restart.
- [x] Localized interface and browser metadata in English, Spanish and Catalan. Real keyboard input, visual checks, [186 automated UI checks](evidence/popup-audit.json) and [selected color pairs](evidence/contrast.json) reviewed. Remaining accessibility scope is documented.
- [x] Locked installation, format, ESLint, TypeScript, 138 tests and [coverage by file](evidence/coverage.json).
- [x] Chromium and Firefox production builds, manifest inspection, strict Mozilla lint and installed tests against loopback pages on Linux.
- [x] [Lower browser bounds](evidence/native-minimum.txt), [invalid files and long editors](evidence/files-minimum.txt), [background suspension](evidence/background.txt), [restart](evidence/restart.txt), [disable and re-enable](evidence/disable.txt), [shortcut reassignment](evidence/shortcuts.txt) and [conflicting imports](evidence/conflict.txt) checked within the documented scope.
- [x] [Performance study](PERFORMANCE.md) and [independent readback](evidence/tables.md) of 120 installed trials and 72 timer trials, including timing distributions, resource use and shutdown observations.
- [x] [Security review](SECURITY.md), second pass and dependency audit. No open critical, high or blocking regression identified. Minimum permission set documented.

## 1.0.0 files and verification

- [x] [Installation](INSTALLATION.md), [privacy](../PRIVACY.md), [contribution](../CONTRIBUTING.md), [store preparation](STORES.md), original assets and [browser captures](images/).
- [x] Chromium ZIP, temporary Firefox XPI, separate [rebuildable sources](../SOURCE.md), local dependency inventory and SHA256SUMS. Compared extracted files and repeated an offline rebuild byte for byte.
- [x] [Verify 50564820205](https://github.com/SirOtter0/OpenClick/actions/runs/50564820205) succeeded on [the tested revision](https://github.com/SirOtter0/OpenClick/commit/5ab4be5d887476851020dfaa34a8cce44077d8be). The remote artifact digest and all five members matched local output.
- [x] Confirmed the destination, main branch synchronization and a clean checkout for the tested revision. Kept build inputs fixed while recording the final evidence.

The workflow runs of 2026 before the publication are linked for the record. GitHub deletes their logs and artifacts after a while. Do not infer the status of a revision from an earlier commit.

## Separate work before a store listing

These actions need the owner. No subscription, registration, signing or submission has been authorized.

- [ ] Obtain explicit owner authorization for the intended distribution path and any fees.
- [ ] Run [desktop checks](DESKTOP_CHECKS.md) on Windows and macOS before presenting those systems as verified. Review keyboard layouts, scaling and assistive technology coverage.
- [ ] Finalize owner-controlled contacts, policy URL, rights, listing languages, screenshots and review instructions. Recheck the [official requirements](STORES.md).
- [ ] Have the owner complete developer verification. Submit packages only through the authorized channels. Obtain Mozilla signing and verify a signed installation and update.
- [ ] Record decisions from store reviewers and recheck installed production behavior.
