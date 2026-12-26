# Test report of OpenClick for Windows

## 0.1.0 · 26 December 2026

Everything below ran on real Windows desktops, on throwaway machines of GitHub with Windows Server 2025 (build 26100), a screen of 1920 × 1080 and Windows in English. The code is that of [a970082](https://github.com/SirOtter0/OpenClick/commit/a9700828105d16d77573ff942135117281396e29), and [one workflow run](https://github.com/SirOtter0/OpenClick/actions/runs/51928873845) holds all of it, with its logs. Nobody has tried it on a computer at home yet. See [what was not tested](#not-tested).

The clicks went to a page of the project that counts them like Cookie Clicker, and to two small Windows programs with a button. No check used the real game or a page of somebody else.

| Program that gets the clicks               | Version                           |
| ------------------------------------------ | --------------------------------- |
| Google Chrome                              | 159.0.8154.59                     |
| Microsoft Edge                             | 159.0.4402.55                     |
| Firefox                                    | 162.0                             |
| Electron, which games on Steam are made of | 22.3.27, 30.5.1 and 45.8.2        |
| Windows Forms and WPF                      | .NET Framework, in PowerShell 5.1 |

A second program plays the person: it moves the pointer, clicks, types and reads what the screen says, as a screen reader does. So the checks use the same buttons, keys and icon as a person.

## Twenty minutes while the person writes

OpenClick clicked ten times a second with its panel closed. The person wrote in another window and moved the pointer. The program that got the clicks was covered completely or minimized. Of Edge a strip stayed in sight, because OpenClick waits without it.

| Program       | Window           | Clicks | Per second | Memory after 2 and 20 minutes | Processor time   |
| ------------- | ---------------- | -----: | ---------: | ----------------------------- | ---------------- |
| Chrome        | covered          | 12,000 |     10.001 | 5.8 and 5.7 MB                | 4.8 s in 19 min  |
| Chrome        | minimized        | 12,000 |     10.000 | 5.8 and 5.7 MB                | 7.7 s in 19 min  |
| Edge          | a strip in sight | 12,000 |     10.000 | 5.9 and 5.8 MB                | 11.0 s in 19 min |
| Firefox       | covered          | 12,000 |      9.984 | 6.0 and 5.9 MB                | 12.2 s in 19 min |
| Firefox       | minimized        | 12,000 |      9.970 | 5.9 and 5.8 MB                | 6.1 s in 19 min  |
| Electron 22   | covered          | 12,000 |     10.000 | 5.9 and 5.9 MB                | 0.9 s in 19 min  |
| Electron 22   | minimized        | 12,000 |     10.000 | 6.2 and 5.9 MB                | 1.4 s in 19 min  |
| Electron 30   | covered          | 12,000 |     10.001 | 6.0 and 5.9 MB                | 0.9 s in 19 min  |
| Electron 30   | minimized        | 12,000 |     10.001 | 5.8 and 5.8 MB                | 3.1 s in 19 min  |
| Electron 45   | covered          | 12,000 |     10.000 | 5.9 and 5.7 MB                | 8.6 s in 19 min  |
| Electron 45   | minimized        | 12,000 |     10.000 | 6.0 and 5.7 MB                | 15.7 s in 19 min |
| Windows Forms | covered          | 12,000 |      9.993 | 6.0 and 5.9 MB                | 1.3 s in 19 min  |
| Windows Forms | minimized        | 12,000 |     10.000 | 6.0 and 5.8 MB                | 2.4 s in 19 min  |
| WPF           | covered          | 12,000 |     10.000 | 5.9 and 5.8 MB                | 5.2 s in 19 min  |
| WPF           | minimized        | 12,000 |     10.000 | 6.1 and 5.8 MB                | 11.6 s in 19 min |

All 12,000 clicks arrived each time, and none came too many. The written text was complete, the pointer moved only by the person, and the number was exactly the limit that had been set.

## What the checks cover

| Part               | Scenes | What they look at                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clicks             |    342 | In each of the eight programs: choosing with the mouse, with a double click and with the keyboard. Buttons and points in windows that are in sight, partly covered, covered, minimized, on another desktop and behind another tab, with the screen off and the computer locked. Pages that load again, go elsewhere, hide, disable or draw their button again. A program that hangs or is closed |
| Whole program      |     44 | First start, choosing, trying, the four ways to stop, pausing, the counter, the file with the profiles, connections, everything with the keyboard alone and with other shortcuts, and a page that Edge puts to sleep                                                                                                                                                                             |
| Bigger screens     |      3 | The panel, the frame and the place of a click at 125, 150 and 175 %                                                                                                                                                                                                                                                                                                                              |
| After a restart    |     24 | The question about the target, two windows of the same game, a window with another size, a minimized game                                                                                                                                                                                                                                                                                        |
| Several targets    |      5 | Two programs in turn and sequences with waits                                                                                                                                                                                                                                                                                                                                                    |
| Installer          |     11 | The wizard, the notices of Windows, an update during a run, removal with and without the profiles, an account without administrator rights                                                                                                                                                                                                                                                       |
| Panel in a browser |    114 | Every view in three languages, light, dark and high contrast, with the rules of WCAG 2.2 AA in axe-core, and what it does when something goes wrong                                                                                                                                                                                                                                              |

The engine has 81 tests in Rust, and the panel 23 in TypeScript. They use the same cases for sequences and programs, so both parts agree.

## Measurements

| What                                                    | Result                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| Request of 100 clicks a second, counted by the program  | 96.9 to 100.0, depending on the program                                     |
| With the panel closed, at 10 clicks a second            | 6 MB of memory and less than 2 % of one processor core                      |
| With the panel open                                     | 7 processes with 110 MB, almost all of it for WebView2                      |
| WebView2 after the panel is closed                      | No process left                                                             |
| Connections of `OpenClick.exe`, as Windows records them | None. WebView2 belongs to Microsoft and made some, one of them to Microsoft |
| Installer and installed program                         | 2.0 MB and 7.1 MB                                                           |

Without the panel, OpenClick needs memory for its icon and little else. The first start of a new installation took longer on these machines, about 12 seconds, because Windows prepares WebView2.

## Packages and licenses

The npm packages and the 447 Rust packages have no known vulnerability. Three Rust packages are not maintained any more. They belong to the Linux part of Tauri and are not in the program. `LICENSES.txt` beside the program holds the licenses of everything that travels with it. Both packages of the browser extension stay byte for byte the same.

| File                                    |     Bytes | SHA-256                                                            |
| --------------------------------------- | --------: | ------------------------------------------------------------------ |
| `OpenClick-0.1.0-windows-x64-setup.exe` | 2,118,006 | `c82828abe7c87e30ae3b92c4aa4290f9eb56a05ab5fd00a4833419203d1505cc` |

The installer stores the time at which the program was built, so another run gives a file with another digest. Only this one was tested.

## Not tested

- The real Cookie Clicker, in a browser and on Steam. The owner tries it before the program is published.
- Computers at home with Windows 10 or 11, laptops on battery, touch screens, a second screen and a scaling of 200 %.
- Windows in other languages. The panel, the icon and the installer were looked at in English, Spanish and Catalan, but on an English Windows or without Windows.
- The warning that Windows shows for a file without signature, and the reaction of antivirus programs.
- A computer without WebView2, where the installer has to download it.
- Screen readers. The checks read the panel through the same interface, but nobody has listened to it.
- Programs from the Microsoft Store, games with their own engine, and Brave, Opera and Vivaldi, which OpenClick treats like Chrome.
- Runs of more than twenty minutes with the finished program.
