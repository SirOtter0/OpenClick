# Windows probe (throwaway)

This folder answers one question before a desktop version of OpenClick is designed: does a Windows program react to clicks that are sent to its window while the person works somewhere else?

It is not part of OpenClick, it is not published, and it is removed when the question is answered. Nothing in the extension depends on it.

## What it does

`probador.exe` has a small Spanish panel. The person points at a place in a program, and the probe sends ten clicks at a time to that place in three situations (in plain sight, covered by another window, minimized) and in two ways:

- **A, messages:** mouse messages addressed to that window only.
- **B, accessibility:** the default action of the control, as a screen reader would call it.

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

Not measured: the real Cookie Clicker, whose site is out of reach of the build environment, programs of the Microsoft Store, games with their own engine, B with a program that runs as administrator, other scalings, other versions of Windows and sessions longer than a few seconds.
