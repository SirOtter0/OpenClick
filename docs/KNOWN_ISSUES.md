# Known limits and remaining verification

No unresolved critical or high issue is known from the reviewed scope. This file records observable limits so that a private build is not mistaken for universal support.

## Interaction boundaries

| Area                    | Behavior                                                                                                                                                               | Practical guidance                                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Synthetic events        | Actions carry no trusted user activation. A page may ignore, cancel or act on them. Native menus, tabs and privileged actions depend on the browser.                   | Test a short count on an authorized fixture. Check the destination before any repeated action.                                     |
| Timing                  | Actual rates can be far below the configured high-rate target. A slow listener or blocked main thread can delay input and stop handling.                               | Inspect [the measured rates](PERFORMANCE.md). Prefer count or duration limits. Close the tab if the document becomes unresponsive. |
| Fixed point             | Coordinates stay on the document. Reflow, zoom, sticky content or switching sites can put different content there.                                                     | Select an HTML element if identity matters. Check saved coordinates on every new page.                                             |
| Cursor                  | The last observed page position can remain in use after the pointer leaves the document.                                                                               | Pause before moving into unrelated UI. If the run is waiting, move the pointer into the page.                                      |
| Element identity        | A node can be moved, reused for a different purpose, replaced or blocked. New documents require a review. All proposed elements must be visible to review together.    | Inspect numbered markers. Re-select ambiguous or missing nodes. Move the bar if it covers a target.                                |
| Frames and shadow trees | Only the top document is targeted. An open shadow host is rejected. Closed trees can present only their host. Browser controls and protected pages cannot be targeted. | Use a directly accessible document. File access is controlled by the browser.                                                      |
| Page ownership          | The page can intercept input or change its own layout. A protected shadow tree cannot stop a site from modifying the surrounding document.                             | Keep an alternative stop mechanism available. Never run on an untrusted or unauthorized workflow.                                  |

## Storage and lifecycle

- Closing the popup does not stop playback. A hidden tab pauses. A tab still visible in another window may remain visible to the browser. Returning or reloading never starts a fresh session automatically.
- Keyboard commands are browser-scoped. OS shortcuts, menu focus and other extensions can reserve keys. Check actual bindings. Escape in a menu or dialog may close that UI first.
- Only saved profiles and preferences persist. A concurrent library edit can invalidate a pending capture or popup write. OpenClick rejects the stale write, so coordinate profile editing across windows.
- Macros capture eligible clicks and gaps only. Timing is rounded to milliseconds. The recorder excludes ordinary form surfaces, but a custom widget may resemble a generic element. Never record sensitive workflows.
- The extension may be destroyed without a final script callback. On Firefox uninstall an inert host can remain in the document until navigation. Its visual layer expires after roughly 2.8 seconds under normal scheduling. Native tests confirmed that no additional actions were delivered and no stale control accepted pointer input.
- Profiles and exports are local and unencrypted. Removing or moving a development installation may alter its storage. Export profiles before reinstalling.

## Verification scope

- Installed and tested on Debian Linux x86-64 using Chrome for Testing 160.0.8195.19 and Firefox 162.0.1. Windows and macOS, other Chromium derivatives, browser minimum versions, mobile browsers, alternative keyboard layouts and HiDPI display combinations were not exercised natively.
- The Chromium worker was observed terminating during playback. Firefox continued through a 36-second idle period and responded to a command. Its exact event-page unload time was not observed.
- Runtime reload and temporary extension removal exercise context invalidation. An update through a signed store, an enterprise-managed install and a permanent Firefox install remain untested.
- The verified popup width is 394 CSS pixels. Long settings and tracks scroll. Screens smaller than that or unusual browser scaling may require additional review. Automated accessibility scans and visual review do not establish full screen-reader or accessibility certification.
- Browser performance was sampled on one host. The five-minute runs are bounded observations. Whole-browser RSS includes shared mappings, the fixture's arrays and unrelated browser services.

## Outside the private handoff

The owner has not authorized a store submission, public distribution, developer registration, fee or repository visibility change. The Firefox XPI is unsigned. Support contact, hosted policy and proposed listings need owner review. Consult [the store kit](STORES.md).
