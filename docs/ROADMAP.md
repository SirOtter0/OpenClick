# Delivery plan for OpenClick 1.0

Target a free, offline, MIT-licensed extension for Chromium and Firefox on Windows, Linux and macOS. A release candidate stays private until all acceptance gates pass. Each phase ends with targeted checks, documentation and a Git checkpoint. Dependencies set the order of work, independent verification may overlap.

| Phase | Deliverable | Exit evidence |
| --- | --- | --- |
| 0. Foundation | Verify private destination, select supported toolchain, lock dependencies, configure strict types, isolated content entry, popup, browser-specific MV3 manifests, reproducible CI | Clean locked install, foundation checks, two builds and manifest inspection. Track remote permission separately. |
| 1. Engine | Define invariants and bounded config, CPS conversion, monotonic clock, correction and cancellation, active-time limits, metrics and lifecycle | Deterministic clock tests including delayed, late, duplicated, stopped, failed and paused work |
| 2. Page and controls | Implement fixed page points, cursor and identity-safe elements, visual picker, indicators, event families, popup, keyboard commands and tab routing | DOM tests for detachment, overlays, invalid inputs, message and state boundaries. Inspect real popup. |
| 3. Sequences | Add ordered per-target overrides, editable click and wait steps, bounded repeats, ordered execution, active step and safe tab changes | Exact order, timing, mid-wait pause, cancellation, cyclic and finite tests |
| 4. Recording | Capture trusted mouse actions and gaps on request, exclude sensitive surfaces, show recording controls, allow cancel, edit and replay | Privacy tests, timing tests and real record/replay on fixtures |
| 5. Personalization | Versioned profile store, migrations, conflict handling, strict JSON transfer, preferences, EN/ES/CA, help and accessible controls | Persistence, import, corruption, translation parity, keyboard, layout and theme checks |
| 6. Performance | Compare timer strategies, measure seven rates and scenarios, tune, soak and retain raw data | Repeatable runs in both browsers, CPU, memory, stop latency, error and distribution with measured limitations |
| 7. Compatibility | Exercise shipped builds on controlled HTTP pages. Check install, commands, popup, profile flows, navigation, visibility and extension lifetime | Browser-specific E2E records, screenshots, regressions or precise outstanding coverage |
| 8. Audit | Review trust boundaries, races, lifecycle, resources, dependencies, UX and architecture independently from implementation | Classified findings, fixes, tests after fixes and second pass |
| 9. Distribution | Verify official store guidance, localize readmes, finish installation, privacy, contribution and release documents, package and hash archives, inventory licenses | Inspect extracted artifacts, compare rebuilds, verify private remote and CI, Spanish report, complete matrix and explicit GO/NO-GO |

No store submission, payments or public release. Keep version 1.0.0-rc.1 while a required check is blocked. A passing build alone never closes a browser test.
