# Using OpenClick

OpenClick sends synthetic mouse actions to a page you control or have permission to automate. A click handler can still change real data. Start on [the local lab](INSTALLATION.md#first-run-without-a-third-party-site), use a small limit, and keep a stop control within reach.

## Start and stop

1. Open a regular page and select the blue OpenClick action. Opening it authorizes that tab. The default profile starts at 10 CPS with a left click and follows the pointer. Nothing runs until you start. A page that is still loading or does not answer shows a message, and your settings stay editable.
2. Select **Pick** and choose a target. For a point or an element the popup closes. Move over the page and left-click once to select. The picker intercepts that click. Earlier page listeners may still observe input. Press **Esc** to cancel.
3. Reopen the popup, choose **Clicker**, set speed, **Click type** and **Repeat**, then select **Start**. With **Follow cursor**, now rest the pointer on the target. The floating bar displays the current state. Closing the popup leaves the document in control.
4. **Pause** freezes the clock, including a pending delay or wait. **Resume** continues with the remaining time. **Stop** ends the run. A new Start begins at the first instruction. The page controls move to the other edge if they cover a target. Use **↕** to move them yourself. They also stay in view over full-screen content and the dialogs of the page.

**Emergency stop.** With the web page focused, press **Esc**. You can also use **Stop** on the floating bar, the browser stop command or Stop in the popup. If a browser menu, dialog, embedded frame or toolbar has focus, Esc may close that UI instead. Check the indicator. Leaving full screen also stops an ordinary run, because the browser keeps that Esc for itself. A blocked page thread can delay input. **Stop** in the popup never waits for the page and applies as soon as it recovers. Close the tab if it does not. Never depend on instantaneous cancellation of an action already delivered.

The extension icon uses **ON** for playback, **II** for pause, **REC** for recording, **+** for picking or review and **!** for a problem. The popup explains the problem. By default a hidden tab pauses playback. Hiding always cancels an active picker or recording. Returning does not resume automatically. Navigation, refresh and document replacement end playback. A click that starts to open another page ends the run at once, even if a file arrives instead. Links to `#` or to the current address, `download` links and links that the page cancels do not. A page visible in a different window can still be considered visible by the browser.

## Keep one point running across tabs

1. In **Clicker**, use **Pick → Fixed point** on the original page. Leave just one target in **Targets**. Check its location and choose a limit. A count of 20 is a useful first test.
2. Select **Across tabs** beside **Start**. Review the warning and choose **Start** in the dialog while the page is visible. Cancel is selected first. Ordinary **Start** and the start shortcut continue to use the normal pause policy.
3. Switch tabs. The same document keeps dispatching to the original point. Other tabs can show **BG** on the extension icon. Open the action there to check the status, count and measured rate or select **Stop**. This view does not add a script to the new tab. You can also use the browser stop command, normally **Ctrl+Shift+8** in Firefox or **Alt+Shift+S** in Chromium. Esc works on the original page when focused.
4. Return to the original tab to pause or explicitly resume. You can have one such run at a time. Stop ends the choice. Profiles, imports and browser restarts cannot enable it.

The point stays at its document coordinates. OpenClick checks the element there at confirmation time and again for every action. Covering, replacing or disabling that element stops delivery. A page can change what an existing button does, so use a known page and a limit. Reloading, navigating, discarding or closing the original tab ends the run.

Browsers may slow or suspend a hidden page. In the [Linux tab-switch test](TEST_REPORT.md), a request for 10 CPS yielded about 1 CPS while hidden. The engine skips missed beats. A busy or frozen page can also delay a stop command. The run stays listed until the page confirms the stop. If the page does not recover, close the original tab.

**If you need a steadier rate**, place two Firefox windows side by side before picking the point. Leave the first page visible and switch tabs in the other window. A [short test in Firefox 162](evidence/1.1.0/window-firefox.txt) measured 10 CPS with 10 requested. Results vary by page and system.

## Speed, count and delay

- Select **CPS** or **ms**. Type directly into the large number to set fractional rates. The plus and minus buttons adjust one unit, or one digit below 1. The slider covers 1 to 1,000 CPS on a logarithmic scale. For slower speeds type the value or choose milliseconds.
- One interval is `1000 / CPS` milliseconds. For example, 25 CPS requests 40 ms between actions. The display rounds the equivalent value. Changing units preserves the stored interval.
- Choose **Until stopped**, **Click count** or **Duration** in Clicker. A count covers logical actions across all targets. A duration is in milliseconds of active time. The first action is due at the end of the optional start delay. Duration expiry wins over an action due at exactly the end.
- In **Settings → Advanced**, set **Start delay** in ms, the shortcut's picker type and whether to show target markers. The delay also applies to sequences and macros. Waiting for the first cursor position and the start delay do not consume the duration. Pausing never replenishes an action budget.
- The minimum interval is 1 ms. The 1,000 CPS setting is experimental. CPU contention, page listeners, layout and browser policies affect the actual rate. See [measurements](PERFORMANCE.md).

## Targets

| Mode          | Position and behavior                                                                                                                                                                           | When to reselect                                                                                                                                                                 |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed point   | Integer CSS pixels in the document. Selection adds the current scroll offsets. Playback subtracts the current offsets and uses what is under that point.                                        | After reflow, resize, zoom, switching documents or replacing content, a different object can occupy the same point. Use element mode when identity matters.                      |
| Follow cursor | Last trusted pointer move observed in this document's viewport. A start or a resume with the pointer elsewhere waits until it rests on the page for 0.3 seconds. Nothing is clicked on the way. | Movement outside the document, over the popup or in browser controls is unavailable. A running clicker keeps using the last page position. Stop before leaving a sensitive area. |
| HTML element  | The actual selected DOM node plus a relative position in its bounding rectangle. The point follows movement and resizing.                                                                       | Lost, hidden, covered, disabled or replaced nodes stop dispatch. Re-select the new item explicitly.                                                                              |

Choose the target summary or list button to open **Targets**. **Add target** appends. **Pick** on the main screen replaces the first target. Select an existing row to edit, enter X and Y for a point, or **Pick again** to change its kind or position. Set a click type or **Custom** interval per target. **Inherit** uses the profile defaults. Arrows reorder the list. Deleting a target asks for confirmation because dependent click steps are removed too. Long lists show up to 50 rows at a time. Use **Show items** to jump to a range. Editing a step keeps its range in view. Moving a row across a boundary takes keyboard focus to its new position.

Clicker cycles through the entire target list in order. **Sequence** shares this list. Each recorded macro has a separate list. Reordering targets preserves existing step references by ID. Stop before editing a run.

The extension works in the top document. Targets must remain visible and unobstructed. A transparent control that lies over its own drawing, such as a switch, works with a point or the pointer. It never scrolls automatically or enters a child frame. Many sites build their controls as components. In a component with an open shadow tree, a click goes to what the component shows at that place. A closed one gets the click as a whole, and its inner button may not react. Browser UI, desktop apps, protected browser pages and inaccessible frames cannot be controlled. Neither can an image, SVG or XML file that is open on its own.

### Review after navigation or import

A saved element stores its local tag, structural child indexes and relative location. This can only suggest a candidate. If the original binding is unavailable and matching visible candidates exist, inspect the numbered markers. **Confirm** accepts their identities. It sends zero clicks. Start again separately. Cancel if a marker points at the wrong thing. A mismatch or an item outside the viewport may require selecting it again. A point or cursor has no node identity to review. Always inspect the current page before starting a saved profile, especially an imported one.

## Sequences

1. Select **Sequence**. Use **Targets** to create the points or elements you need.
2. Choose **Add click**. Select the target, click type, interval and number of repetitions. Click-step overrides take precedence over target settings, which take precedence over the profile.
3. Choose **Add wait** to insert a timed gap. A wait after a click replaces its normal interval for that transition. Consecutive waits add together. A leading wait delays the first click and a trailing wait is part of the loop.
4. Select a row to edit it, use the arrows to move it, or use its trash button to remove it. In a long track use **Show items** to jump to any group of 50 steps. Select **Once**, **Set loops** or **Until stopped**. A track needs at least one click to start. The Clicker count and duration limits belong only to Clicker.
5. Use Start, Pause, Resume and Stop as usual. The current position and completed loops appear in Statistics.

To reproduce the [lab example](INSTALLATION.md#try-a-complete-sequence) by hand, add a click on A repeated twice, a 350 ms wait, then a click on B. Set two loops. The expected order is **A A B A A B**. B occurs after the 350 ms gap, with no extra A interval added before B.

## Mouse macros

Choose **Macros → Record**, or the recording icon next to an existing macro. The red recording indicator and an action count appear on the page. Perform the intended clicks. Ordinary page actions still happen during capture. Navigation can cancel the recording, so practice on a harmless page first.

- **Save** becomes available after the first eligible click. It creates a new macro in the active profile and selects it. **Cancel** or page Esc discards the unsaved timeline. A save already committed to local storage is removed through the macro editor.
- Recording accepts trusted mouse clicks and auxiliary clicks, positional targets and measured gaps. Nearby consecutive native left clicks recognized as a double click are grouped. Native menus can intercept right or middle input. Movement trails, dragging, scrolling, typing, keyboard shortcuts, text and form values are outside the format.
- Form regions, labels, fields, editable surfaces, common ARIA input widgets and marked private regions are excluded. Custom widgets may be indistinguishable from ordinary page elements. Avoid recording on sensitive pages. Synthetic events from this extension are rejected by the recorder. The page bar shows **Click skipped** when a click cannot be replayed, for example inside a frame. The page still receives it, and the recording goes on.
- Select a saved macro, rename or delete it, edit its targets, insert, reorder, change or remove click and wait steps and choose the loop count. Select Start to replay it. Captured gaps are rounded to whole milliseconds. A double click is replayed as one immediate group.
- When the recorder reaches the target or step cap, it stops accepting additional actions. Save the captured portion or cancel. Large exports and libraries must also meet the byte limits below.

## Profiles and preferences

Open **Profiles** from the header or Settings. Create, rename, duplicate or select a profile. The selected profile is marked. **Reset profile** restores its defaults and removes its targets, sequence and macros while preserving its name. Deleting a profile selects another one. The final profile cannot be deleted. Back up profiles first.

**Export JSON** downloads one profile, including its clicker settings, targets, sequence and macros. **Import JSON** opens a local extension tab. Select **Choose file** to read a UTF-8 OpenClick schema-1 file. Review the name, active mode, targets, limits and settings. Click **Import and select** to save a new profile and activate it. **Choose another** discards the preview. **Cancel** or closing the tab before approval leaves the library unchanged. If a different window edited the library, reload the review tab and select the file again. Close the tab and reopen OpenClick on the intended page. Import never starts a session.

The preview shows the active mode and its settings. Clicker uses its click count or duration. Sequences and macros use their own loop counts, even when Clicker has a limit. Each target and click step can override the default click type and interval. Check the full program before starting. Files with unknown fields, invalid ranges, missing references, invalid names or incompatible versions are rejected. Give imported actions the same review as manually configured actions.

Settings are stored locally. Language and theme apply to the entire library. **System** chooses English, Spanish or Catalan from the browser language, with English as the fallback, and uses the system color scheme. You can override either separately. The panel and the page controls also follow the high-contrast mode of the system. **Help & privacy** includes usage guidance and version information. Use Tab, Shift+Tab, Enter, Space and native select keys for the popup. Selecting a physical page point and recording physical clicks require pointer input.

Changes from different popups have revision checks. If another window changed the library, reload the popup and review the current profile. If storage is damaged, retry loading first. **Save a copy** keeps the unreadable data in a file. The confirmed recovery action then replaces it with a fresh library. A valid library repaired elsewhere is protected against stale recovery attempts. See [privacy](../PRIVACY.md) for what persists.

## Browser shortcuts

| Command                           | Chromium default | Firefox default |
| --------------------------------- | ---------------- | --------------- |
| Open action                       | Alt+Shift+O      | Alt+Shift+O     |
| Start, pause or resume            | Alt+Shift+K      | Alt+Shift+A     |
| Stop or cancel                    | Alt+Shift+S      | Ctrl+Shift+8    |
| Select the primary profile target | Ctrl+Shift+7     | Ctrl+Shift+7    |
| Stop on the focused web page      | Esc              | Esc             |

Open **Settings → Keyboard shortcuts** for actual assignments and the browser configuration button. Chromium uses `chrome://extensions/shortcuts`. In Firefox you can also use the extensions manager gear and **Manage Extension Shortcuts**. If the Firefox action stays above the settings tab, click an empty part of the tab to dismiss it. Reopen the action after editing to see the new keys. Browser versions, keyboard layouts, OS reservations and other extensions can leave a command unassigned. On macOS Alt corresponds to Option and the browser can map Ctrl to Command. Check the displayed assignment. Commands are scoped to the browser. The picker shortcut edits the first main target. To change a recorded macro's targets, use its own editor.

## Read the statistics

Select the footer with **Actions**, **Actual CPS** and **Elapsed**. The page reports logical actions, dispatched events, active elapsed time, the current requested rate, effective rate, mean and maximum scheduling delay, next instruction, completed cycles, run totals and progress where defined. Timing delay measures lateness against scheduled deadlines. A completed run uses the first and last action timestamps for CPS. During a run, the current active time is used so waits affect the rate. Fewer than two actions report zero CPS. Reset clears the measurement window and preserves run limits.

A normal left click emits pointer-down, mouse-down, pointer-up, mouse-up and click events. Middle uses auxclick. Right requests contextmenu and auxclick. Double performs two left groups followed by dblclick. Events have `isTrusted === false`. Page code may act on them, ignore them, prevent default behavior or trigger navigation. The browser does not guarantee a native menu, OS pointer movement, a new tab or privileged user activation. A completed dispatch is not confirmation from the page. The lab records independently received events, so the two displays can differ in units and refresh times.

## Technical limits

| Field                  | Accepted values                                                   |
| ---------------------- | ----------------------------------------------------------------- |
| Interval               | 1–86,400,000 ms, fractional allowed                               |
| Delay / wait           | 0–86,400,000 ms delay, 1–86,400,000 ms wait, whole milliseconds   |
| Duration / click count | 1 ms–7 days, 1–1,000,000,000 actions                              |
| Loops / step repeats   | 1–1,000,000, with 0 reserved internally for unlimited loops       |
| Targets / track        | 256 targets per list, 2,000 steps per sequence or macro           |
| Profiles / macros      | 50 profiles, 40 macros per profile, 60 UTF-16 code units per name |
| Profile / library      | 512 KiB per encoded profile file, 4 MiB total serialized library  |
| Coordinates / address  | ±100,000,000 CSS pixels, at most 256 child indexes                |

The limits keep imports, rendering, timers and storage bounded. A profile still needs a visible, authorized page to run.
