# Delivery plan for OpenClick

## OpenClick for Windows 0.1 · Clicking while you do something else

1. Measure on real Windows whether a program can be clicked in the background, and write the [design](superpowers/specs/2026-12-25-desktop-app-design.md) for the owner's approval.
2. Build the engine, the clicks, the panel, the icon, the shortcuts and the installer after the [plan](superpowers/plans/2026-12-25-desktop-app.md). Check each part on real desktops.
3. Leave it running for twenty minutes in every program of the tests while somebody writes in another window. No click may get lost, and no letter may land in the wrong place.
4. Try the installer with the real Cookie Clicker on the owner's computer. After that the owner publishes it.
5. Prepare a [package for the Microsoft Store](desktop/STORE.md), because the owner's computer has Smart App Control, which blocks the installer. The owner created the account, reserved the name and submitted it. Microsoft approved it, and it works on the owner's computer.

Open after 0.1: the list of what [nobody has tested](desktop/TEST_REPORT.md#not-tested), a signature for the installer, and updates for it if the owner wants them. Macros, pressing keys, macOS and Linux need a design of their own.

## 1.2 · Audit and public repository

1. Read every source file, try the findings in real browsers at the minimum and at recent versions, and fix them with a regression test each. Keep the permissions and the profile format.
2. Make everyday pages work: frames, single-page applications, slow links, components, icon buttons, full screen, dialogs and pages that block for a while.
3. Prepare the repository for the public: wording, security reporting, contribution guide, templates, dependency updates and a search for private data in the whole history. The owner decides on the visibility.

Open after 1.2: [desktop checks](DESKTOP_CHECKS.md) on Windows and macOS, a new [timing study](PERFORMANCE.md) with this version, a signed Firefox package and store listings. The last two need the owner.

## 1.1 · Opt-in fixed-point playback across tab changes

1. Keep regular starts and shortcuts on the existing pause policy. Add an explicit per-run choice for one fixed point, bind it to the original document and node, and retain every stop condition.
2. Provide an extension badge, an emergency stop from another tab and localized popup controls. Do not store permission to run in a profile or request new permissions.
3. Check both choices with deterministic tests and real tab changes on the local receiver. Measure throttling, verify remote stop after background suspension and package the update.

## 1.0 · Initial delivery

Target a free, offline, MIT-licensed extension for Chromium and Firefox on Windows, Linux and macOS. A release candidate is not offered to users until all acceptance gates pass. Each phase ends with targeted checks, documentation and a Git checkpoint. Dependencies set the order of work, independent verification may overlap.

| Phase                | Deliverable                                                                                                                                                                       | Exit evidence                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 0. Foundation        | Verify private destination, select supported toolchain, lock dependencies, configure strict types, isolated content entry, popup, browser-specific MV3 manifests, reproducible CI | Clean locked install, foundation checks, two builds and manifest inspection. Track remote permission separately.                   |
| 1. Engine            | Define invariants and bounded config, CPS conversion, monotonic clock, correction and cancellation, active-time limits, metrics and lifecycle                                     | Deterministic clock tests including delayed, late, duplicated, stopped, failed and paused work                                     |
| 2. Page and controls | Implement fixed page points, cursor and identity-safe elements, visual picker, indicators, event families, popup, keyboard commands and tab routing                               | DOM tests for detachment, overlays, invalid inputs, message and state boundaries. Inspect real popup.                              |
| 3. Sequences         | Add ordered per-target overrides, editable click and wait steps, bounded repeats, ordered execution, active step and safe tab changes                                             | Exact order, timing, mid-wait pause, cancellation, cyclic and finite tests                                                         |
| 4. Recording         | Capture trusted mouse actions and gaps on request, exclude sensitive surfaces, show recording controls, allow cancel, edit and replay                                             | Privacy tests, timing tests and real record/replay on fixtures                                                                     |
| 5. Personalization   | Versioned profile store, migrations, conflict handling, strict JSON transfer, preferences, EN/ES/CA, help and accessible controls                                                 | Persistence, import, corruption, translation parity, keyboard, layout and theme checks                                             |
| 6. Performance       | Compare timer strategies, measure seven rates and scenarios, tune, soak and retain raw data                                                                                       | Repeatable runs in both browsers, CPU, memory, stop latency, error and distribution with measured limitations                      |
| 7. Compatibility     | Exercise shipped builds on controlled HTTP pages. Check install, commands, popup, profile flows, navigation, visibility and extension lifetime                                    | Browser-specific E2E records, screenshots, regressions or precise outstanding coverage                                             |
| 8. Audit             | Review trust boundaries, races, lifecycle, resources, dependencies, UX and architecture independently from implementation                                                         | Classified findings, fixes, tests after fixes and second pass                                                                      |
| 9. Distribution      | Verify official store guidance, localize readmes, finish installation, privacy, contribution and release documents, package and hash archives, inventory licenses                 | Inspect extracted artifacts, compare rebuilds, verify private remote and CI, Spanish report, complete matrix and explicit GO/NO-GO |

## Status on the 1.0.0 software revision

| Scope | Status and evidence                                                                                                                                                                                                           |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–5   | Implemented. [Architecture](ARCHITECTURE.md), [decisions](DECISIONS.md), [user guide](USER_GUIDE.md), [138 test cases](evidence/vitest.json) and [coverage](evidence/coverage.json).                                          |
| 6     | Timer comparisons, tuning and repeated trials. [Measurement conditions](PERFORMANCE.md) and [independently validated tables](evidence/tables.md).                                                                             |
| 7     | Installed tests on both supported browser families under Linux. See the [verification record](TEST_REPORT.md) for lower version checks and [feature matrix](MATRIZ.es.md) for the scope of each claim.                        |
| 8     | Two-pass [security and lifecycle review](SECURITY.md), UI and keyboard checks, dependency audit and regression tests completed. [Known limits](KNOWN_ISSUES.md) remain explicit.                                              |
| 9     | Private build, packaging and reproducibility workflow implemented. [Release gates](RELEASE_CHECKLIST.md), [store kit](STORES.md), [installation guide](INSTALLATION.md) and owner handoff document the distribution boundary. |

The [delivery log](PROGRESS.md) retains the development history. A failed gate keeps a build a candidate.

Future work requires separate evidence. Use the [desktop verification sheet](DESKTOP_CHECKS.md) for Windows, macOS, alternative keyboard layouts, scaling and screen readers. Signing, store enrollment, payments and the visibility of the repository belong to the owner.
