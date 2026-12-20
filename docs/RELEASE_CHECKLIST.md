# OpenClick 1.0.0 release gates

This checklist covers the private desktop packages. The [verification record](TEST_REPORT.md) identifies the builds and separates installed checks, simulated environments and pending platforms. The [feature matrix](MATRIZ.es.md) records the level of verification for each feature. Earlier candidate results are historical.

## Engineering and usability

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
