# OpenClick release gates

This checklist covers the private desktop packages. The [verification record](TEST_REPORT.md) identifies the builds and separates installed checks, simulated environments and pending platforms. The [feature matrix](MATRIZ.es.md) records the level of verification for each feature. Earlier candidate results are historical.

## 1.1.0 fixed-point update

- [x] Explicit single-point confirmation with the original pause policy for other starts, no profile grant and no new permissions. See the [security review](SECURITY.md#110-update-review).
- [x] 156 [tests](evidence/1.1.0/vitest.json), [coverage](evidence/1.1.0/coverage.json) and the [localized interface checks](evidence/1.1.0/interface.txt).
- [x] [Real tab changes on four browser versions](TEST_REPORT.md#switching-tabs), including both emergency controls, zero activity on the second page, original node checks, navigation, pause and count limits.
- [x] [12 integration groups](evidence/1.1.0/native.txt) on the two primary builds and the [two-window Firefox check](evidence/1.1.0/window-firefox.txt).
- [x] [Six minutes in Firefox](evidence/1.1.0/soak-firefox.txt) and a [profile transfer between the two temporary XPIs](evidence/1.1.0/upgrade-firefox.txt).
- [x] Locked installation, audit, format, lint, type check, two builds, package inspection, strict Mozilla lint and byte-identical offline rebuild. The [verification record](TEST_REPORT.md) lists the four SHA-256 values.

Use the 1.1.0 handoff report for the final revision, private workflow and downloaded artifact comparison. The following entries describe the 1.0.0 release and its own measurements.

## 1.0.0 engineering and usability

- [x] Functional clicker, independent stop controls, exact limits, initial delay, selection, multi-target timing, sequences, recording, editing, profile persistence, JSON transfer and statistics. See [the user guide](USER_GUIDE.md) and [browser checks](evidence/native.txt).
- [x] Confirmed suppression of duplicate starts, cancellation, stale commands, review of saved elements, hidden-tab pause, context loss and repeated stop. No known live orphan timer or unintended restart.
- [x] Localized interface and browser metadata in English, Spanish and Catalan. Real keyboard input, visual checks, [186 automated UI checks](evidence/popup-audit.json) and [selected color pairs](evidence/contrast.json) reviewed. Remaining accessibility scope is documented.
- [x] Locked installation, format, ESLint, TypeScript, 138 tests and [coverage by file](evidence/coverage.json).
- [x] Chromium and Firefox production builds, manifest inspection, strict Mozilla lint and installed tests against loopback pages on Linux.
- [x] [Lower browser bounds](evidence/native-minimum.txt), [invalid files and long editors](evidence/files-minimum.txt), [background suspension](evidence/background.txt), [restart](evidence/restart.txt), [disable and re-enable](evidence/disable.txt), [shortcut reassignment](evidence/shortcuts.txt) and [conflicting imports](evidence/conflict.txt) checked within the documented scope.
- [x] [Performance study](PERFORMANCE.md) and [independent readback](evidence/tables.md) of 120 installed trials and 72 timer trials, including timing distributions, resource use and shutdown observations.
- [x] [Security review](SECURITY.md), second pass and dependency audit. No open critical, high or blocking regression identified. Minimum permission set documented.

## Files and private verification

- [x] [Installation](INSTALLATION.md), [privacy](../PRIVACY.md), [contribution](../CONTRIBUTING.md), [store preparation](STORES.md), original assets and [browser captures](images/).
- [x] Chromium ZIP, temporary Firefox XPI, separate [rebuildable sources](../SOURCE.md), local dependency inventory and SHA256SUMS. Compared extracted files and repeated an offline rebuild byte for byte.
- [x] [Verify 50564820205](https://github.com/SirOtter0/OpenClick/actions/runs/50564820205) succeeded on [the tested revision](https://github.com/SirOtter0/OpenClick/commit/5ab4be5d887476851020dfaa34a8cce44077d8be). The remote artifact digest and all five members matched local output.
- [x] Confirmed private destination, main branch synchronization and a clean checkout for the tested revision. Kept build inputs fixed while recording the final evidence.

The final handoff repeats the private-origin, exact HEAD, clean tree, workflow and remote artifact checks **after** committing these records. The owner's Spanish report contains the resulting revision, workflow link, installation steps, exact digests and GO/NO-GO decision. Do not infer the final workflow status from an earlier commit. A failed gate keeps the delivery at NO-GO.

## Separate work before public distribution

These actions are outside the private handoff. No public release, subscription, registration, signing or visibility change has been authorized.

- [ ] Obtain explicit owner authorization for the intended distribution path and any fees.
- [ ] Run [desktop checks](DESKTOP_CHECKS.md) on Windows and macOS before presenting those systems as verified. Review keyboard layouts, scaling and assistive technology coverage.
- [ ] Finalize owner-controlled contacts, policy URL, rights, listing languages, screenshots and review instructions. Recheck the [official requirements](STORES.md).
- [ ] Have the owner complete developer verification. Submit packages only through the authorized channels. Obtain Mozilla signing and verify a signed installation and update.
- [ ] Record decisions from store reviewers and recheck installed production behavior. A later GitHub publication or visibility change requires its own owner authorization.
