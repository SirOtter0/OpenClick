# Desktop verification sheet

Use this sheet to check a new operating system, browser, display scale or keyboard layout. The [test report](TEST_REPORT.md) records completed runs. The blank result cells below are a template. A successful build alone cannot establish browser behavior.

## Environment

Use a fresh browser profile with no other extension. Follow the [installation guide](INSTALLATION.md), verify the hashes and open only the local Click Lab. Use temporary data. Stop before replacing or unloading the extension. Never change signature enforcement or timer protections.

| Record                                                   | Entry |
| -------------------------------------------------------- | ----- |
| OS version, architecture and build                       |       |
| Browser, channel and exact version                       |       |
| Package file and SHA-256                                 |       |
| Installation method                                      |       |
| Screen size, display scale and page zoom                 |       |
| Keyboard layout, language and actual command assignments |       |
| Date and tester                                          |       |

On Windows, check which Alt and Shift combinations the active keyboard layout reserves. On macOS, Alt is Option and the displayed command may use Command in place of Ctrl. For a keyboard-only pass, record the system's keyboard navigation setting. On Linux, record the window system and any compositor shortcuts. Use the actual assignments listed by **Settings → Keyboard shortcuts**. Check operation after remapping a conflicting command in the browser.

## Local exercises

Record pass, fail or blocked for each row and note the first step that differs. Reset the laboratory counters before each playback test. Keep the page in focus for Escape. After every stop, check that the indicator disappears and that the counters remain unchanged for at least one second.

| Exercise                                                                     | Expected result                                                                                                                                                                                                                 | Result |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Open and reopen the action                                                   | The panel is usable. Opening it does not start a run.                                                                                                                                                                           |        |
| Select A as a fixed point, set 10 CPS and a limit of 7                       | The confirmation counts as zero. After Start, A reaches 7 and B stays at zero.                                                                                                                                                  |        |
| Choose a 1,000 ms initial delay and pause immediately                        | No click arrives while paused. Resume preserves the remaining delay.                                                                                                                                                            |        |
| Run until stopped and close the popup                                        | The visible page keeps receiving actions. Pause freezes the count. Test the bar, Escape and the stop shortcut on separate runs.                                                                                                 |        |
| Use ordinary Start, switch tabs and return                                   | The original count stays still until explicit resume. The new tab receives nothing.                                                                                                                                             |        |
| Select one fixed point, choose **Across tabs**, cancel                       | The first focusable action cancels safely. The counters stay unchanged.                                                                                                                                                         |        |
| Confirm **Across tabs → Start**, then switch tabs                            | The original lab can advance at a reduced rate. A second lab stays at zero. OpenClick shows the original count. **Stop** ends it. Repeat with the stop command.                                                                 |        |
| Return and pause a confirmed run                                             | Switching tabs again does not resume a manual pause. A new ordinary run pauses on hide.                                                                                                                                         |        |
| Leave **Follow cursor**, press **Start** in the panel, cross B and rest on A | B stays at zero. A begins after a short rest of the pointer.                                                                                                                                                                    |        |
| Select A as an HTML element and enable Dynamic DOM                           | The selected node keeps receiving clicks as it moves. **Replace A** stops playback. A new node needs selection.                                                                                                                 |        |
| Pick B as an HTML element and hide or disable it                             | No click reaches a hidden or disabled target. Restoring it does not restart playback.                                                                                                                                           |        |
| Import [Lab-AAB.json](examples/Lab-AAB.json)                                 | Review the file in the new tab, import and close it. File import and target confirmation each send zero actions. Explicit Start delivers **A A B A A B**. See [the complete exercise](INSTALLATION.md#try-a-complete-sequence). |        |
| Record A and B, then cancel                                                  | The recording indicator is visible and no new macro is saved.                                                                                                                                                                   |        |
| Record A, the test form button and B, then save                              | The editable recording contains A and B only. Replay once, then change the first step to repeat twice. Replay should now send A A B.                                                                                            |        |
| Duplicate, rename, export and reimport a profile                             | A new local profile appears. No action runs on import. Profile selection survives popup closure.                                                                                                                                |        |
| Review statistics in a count-limited session                                 | Reset while paused. The visible counters clear. The original action budget remains in force.                                                                                                                                    |        |
| Put a page of your own in full screen during a run                           | The page controls stay in view and work. Leaving full screen stops the run.                                                                                                                                                     |        |
| Run on a link of your own to a slow page                                     | One request arrives. The run ends and the new page opens. A link to `#` keeps receiving clicks.                                                                                                                                 |        |
| Refresh, navigate or close an active tab                                     | The old run ends. Returning does not restart it. A saved element needs review in a new document.                                                                                                                                |        |
| Open the browser's own extension manager                                     | OpenClick reports a restricted context. It does not inject the page controls.                                                                                                                                                   |        |

## Accessibility and appearance

- In English, Spanish and Catalan, check the clicker, targets, tracks, profiles, statistics, shortcuts, help, a validation error and a confirmation dialog. Check both fixed themes and the automatic theme after changing the system preference.
- Use Tab, Shift+Tab, Enter, Space and Escape. Check visible focus, logical order, dialog cancellation and the ability to reach the final control inside a scrolling panel.
- Repeat on the display scales intended for release. Record text clipping, overlap and controls that require horizontal scrolling. Try the screen reader available on the test system and record its name, version and any missing control names or state changes.
- Record only the test UI in screenshots. Keep credentials, personal data and unrelated tabs outside the test. Report any uncontrolled run, extra action after stop, silent target substitution or unexpected persistence using the [private reporting guidance](../SECURITY.md).
