# Windows probe (throwaway)

This folder answers one question before a desktop version of OpenClick is designed: does a Windows program react to clicks that are sent to its window while the person works somewhere else?

It is not part of OpenClick, it is not published, and it is removed when the question is answered. Nothing in the extension depends on it.

## What it does

`probador.exe` has a small Spanish panel. The person points at a place in a program, and the probe sends ten clicks at a time to that place in three situations (in plain sight, covered by another window, minimized) and in two ways:

- **A, messages:** mouse messages addressed to that window only.
- **B, accessibility:** the default action of the control, as a screen reader would call it.

A last trial repeats the second way at ten clicks a second, the normal speed of OpenClick. The report also tells what kind of control the program offers and its size, because the design of the desktop version depends on both.

It never moves the pointer, asks for no elevation, installs nothing, uses no network and does not try to pass as hardware input. The report that it copies has the name of the program file and no window titles.

## Build and check

`build.ps1` builds it with the Microsoft tools. `check/run.mjs` measures it on a Windows desktop against pages served by the same computer and small test windows. The workflow `windows-probe.yml` does both.

A build on Linux with GNU ld 2.41 starts under Wine but not on Windows: the linker writes base relocations for offsets of thread-local data, so every load at another address breaks the program. Do not use it.

## What it showed

Measured on 2026-12-25 on the Windows Server 2025 machines of GitHub (build 26100, 96 dpi), in [run 51797770254](https://github.com/SirOtter0/OpenClick/actions/runs/51797770254) and again in [run 51798592658](https://github.com/SirOtter0/OpenClick/actions/runs/51798592658), with the same table and the same program file (SHA-256 `4f3f8e90c6f48e7cdf2e689e92bbe41c6d05e796eb32a3fd5d8c9ba74456a2ca`). The browsers and Electron opened `check/cookie.html`, a page that counts clicks like a clicker game. A real click was the control in every program. The table has the clicks that were counted out of ten.

| Program                 | A, in sight | A, partly covered | A, covered | A, minimized | B, in all four |
| ----------------------- | ----------- | ----------------- | ---------- | ------------ | -------------- |
| Chrome, Edge            | 10          | 10                | 1          | 0            | 10             |
| Firefox                 | 10          | 10                | 10         | 10           | 10             |
| Electron 13.6.9         | 10          | 10                | 10         | 0            | 10             |
| Electron 22, 30 and 45  | 10          | 10                | 0          | 0            | 10             |
| Button of Windows Forms | 10          | 0                 | 0          | 0            | 10             |
| Button of WPF           | 0           | 0                 | 0          | 0            | 10             |

- **B is the dependable way.** In each run it sent 1935 clicks in 57 trials and all were counted, also at 40 per second in covered windows. The page took them as trusted mouse clicks. The program never came to the front, and text typed in another window at the same time stayed intact.
- **B presses the middle of the control**, not the chosen point. A program that draws everything on one surface needs A, and in Chromium A needs a part of the window in sight.
- **A is not steady in covered windows.** In the first run Electron 13 counted 10 of 10, then 1 of 75, then 120 of 120.
- **Older Electron needs another route for B.** When the window is covered or minimized, Windows reports the control as disabled (`0x80040200`) and presses nothing. The `IAccessible` interface of the same control still accepts the action.
- **`SetAutoSetFocus(false)` is necessary.** Without it every action of B takes the keyboard, and what the person types ends in the program.
- A program that runs as administrator refuses A, and the probe says so.

## What a longer session brings

Measured on the same day and the same kind of machine for the [design of the desktop version](../../docs/superpowers/specs/2026-12-25-desktop-app-design.md). The long runs, the speeds, the other desktop and the pages that change come from [run 51800603838](https://github.com/SirOtter0/OpenClick/actions/runs/51800603838). The speeds of Firefox, the double clicks, the typing, the pages that sleep and the confirmations come from [run 51806877201](https://github.com/SirOtter0/OpenClick/actions/runs/51806877201) with the final probe (SHA-256 `1bd7071109377c25a9b2f446c91ab056d44a7cd5e9beb6dd8e3cb06a1da4477d`). Everything uses B unless it says A.

| Condition                                                                                                                                         | Clicks counted                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Twenty minutes at 10 per second on a busy page: Chrome covered and minimized, Edge, Electron 22 and 45 covered, Firefox and Electron 30 minimized | 12000 of 12000 in each of the seven runs, at 10.0 per second                                                                                                                                                    |
| Computer locked, 20 seconds                                                                                                                       | 80 of 80 in Chrome, Electron 30 and Windows Forms                                                                                                                                                               |
| Another Windows desktop in front                                                                                                                  | 60 of 60 in Chrome, Edge, Firefox, Electron 22, 30 and 45, Windows Forms and WPF                                                                                                                                |
| Another tab in front, 10 seconds                                                                                                                  | 40 of 40 in Chrome, Edge and Firefox                                                                                                                                                                            |
| Computer locked, five minutes                                                                                                                     | 1200 of 1200 in Chrome, Firefox and Electron 45                                                                                                                                                                 |
| Another tab in front, twenty minutes, usual settings                                                                                              | 4800 of 4800 in Chrome and Firefox. Edge fell asleep after 15 minutes, at 3611                                                                                                                                  |
| Edge minimized, twenty minutes, usual settings                                                                                                    | Fell asleep after 15 minutes                                                                                                                                                                                    |
| Edge with its sleep time set to 30 seconds, five minutes                                                                                          | Covered, 1200 of 1200. Behind another tab, minimized, on another desktop and with the computer locked it fell asleep after 108 to 133                                                                           |
| 100 and 200 per second                                                                                                                            | All in Chrome, Edge, Firefox, Electron, Windows Forms and WPF                                                                                                                                                   |
| As fast as possible                                                                                                                               | Per second: Chrome 458, Edge 352, Firefox 108 to 304, Electron 45 534, Windows Forms 430, WPF 263                                                                                                               |
| The page draws its button again                                                                                                                   | 35 to 40 of 40, and the control was found again within 60 ms                                                                                                                                                    |
| The page loads again                                                                                                                              | 59 or 60 of 60 once somebody looked at the window. Without that, covered Chrome, covered Edge, Electron 22 and Firefox went on by themselves. Minimized Chrome and Edge, and Electron 30 and 45, waited in vain |
| A, right and middle click, in sight                                                                                                               | 10 of 10 in every browser and Electron                                                                                                                                                                          |
| A, double click, in sight                                                                                                                         | 10 of 10 everywhere at 700 ms. At 250 ms the browsers built on Chromium saw one long chain and only 1 of 10                                                                                                     |

- **Clicks never came marked as keyboard clicks.** The page tells them apart by `event.detail`, because games can limit those.
- **Edge puts a page to sleep that nobody can see.** It counts nothing meanwhile. When somebody looks at it again, all the clicks arrive in one go.
- **Confirmations do not tell whether a page sleeps.** Chrome, Edge, Firefox, Electron 45 and WPF tell Windows about every press (`UIA_Invoke_InvokedEventId`). Windows Forms and Electron 13, 22 and 30 never do. Edge confirmed 1199 presses of a sleeping page that had counted 122. In a tab behind another one, Chrome and Edge confirm nothing although the clicks arrive.
- **The clicks cost little, the list of controls more.** In twenty minutes the probe used up to 11.5 seconds of processor time. The busy page needed between 2 and 19 points more of one processor after the first question. Memory did not grow.
- **A drawing is one control.** A `canvas` takes the press in its middle, so a drawn game needs A. A plain `div` that listens to clicks is a control in Chrome, Edge, Firefox and Electron 45, but not in Electron 22 and 30.
- **Firefox answers the first question with its whole window**, which claims that it can be pressed. The first version of the probe believed it and lost those clicks. Windows, panes and documents do not count as controls now.
- **A control is found again by its name.** Without one, its type and place have to be the same. It is lost when the page draws it again under another name.
- **Typing meanwhile.** Text typed in another window or another tab of the same browser stayed intact in Chrome, Edge and Firefox. In the page of the control itself the letters were lost, and its spaces pressed the button.

Not measured: the real Cookie Clicker, whose site is out of reach of the build environment, programs of the Microsoft Store, games with their own engine, B with a program that runs as administrator, other scalings, several screens and other versions of Windows.
