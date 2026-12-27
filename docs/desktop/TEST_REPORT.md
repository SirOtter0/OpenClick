# Test report of OpenClick for Windows

## 0.1.0 · 27 December 2026

Everything below ran on real Windows desktops, on throwaway machines of GitHub with Windows Server 2025 (build 26100), a screen of 1920 × 1080 and Windows in English. The code is that of [6759584](https://github.com/SirOtter0/OpenClick/commit/67595847caf9aac49c7ff4ad5ea8a37de2f780bf), and [one workflow run](https://github.com/SirOtter0/OpenClick/actions/runs/52145118010) holds all of it, with its logs. One of its 45 jobs, the store package, had to be played again with the same package: the check had read a notice before Windows gave it a place, and clicked in the corner of the screen. The check now waits for that. Nobody has tried it on a computer at home yet. See [what was not tested](#not-tested).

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
| Chrome        | covered          | 12,000 |     10.000 | 5.9 and 5.9 MB                | 11.2 s in 19 min |
| Chrome        | minimized        | 12,000 |     10.000 | 5.9 and 5.8 MB                | 11.3 s in 19 min |
| Edge          | a strip in sight | 12,000 |     10.000 | 5.8 and 5.8 MB                | 10.0 s in 19 min |
| Firefox       | covered          | 12,000 |      9.983 | 5.8 and 5.7 MB                | 18.4 s in 19 min |
| Firefox       | minimized        | 12,000 |      9.973 | 5.9 and 5.8 MB                | 21.3 s in 19 min |
| Electron 22   | covered          | 12,000 |     10.000 | 5.8 and 5.8 MB                | 3.1 s in 19 min  |
| Electron 22   | minimized        | 12,000 |     10.001 | 5.9 and 5.9 MB                | 5.5 s in 19 min  |
| Electron 30   | covered          | 12,000 |     10.001 | 6.0 and 6.0 MB                | 3.9 s in 19 min  |
| Electron 30   | minimized        | 12,000 |     10.000 | 5.9 and 5.8 MB                | 1.0 s in 19 min  |
| Electron 45   | covered          | 12,000 |     10.000 | 6.0 and 5.9 MB                | 6.5 s in 19 min  |
| Electron 45   | minimized        | 12,000 |     10.000 | 5.8 and 5.8 MB                | 9.5 s in 19 min  |
| Windows Forms | covered          | 12,000 |      9.995 | 6.0 and 5.9 MB                | 1.8 s in 19 min  |
| Windows Forms | minimized        | 12,000 |      9.997 | 5.8 and 5.8 MB                | 8.8 s in 19 min  |
| WPF           | covered          | 12,000 |      9.998 | 6.0 and 5.8 MB                | 10.5 s in 19 min |
| WPF           | minimized        | 12,000 |     10.000 | 5.9 and 5.8 MB                | 7.4 s in 19 min  |

All 12,000 clicks arrived each time, and none came too many. The written text was complete, the pointer moved only by the person, and the number was exactly the limit that had been set.

In a sixteenth session OpenClick clicked where the pointer was, in Chrome. Nobody can write elsewhere then, so the person only moved the pointer a little now and then. Here too all 12,000 clicks arrived, 9.998 a second, with 5.1 to 5.8 MB of memory and one second of processor time.

## What the checks cover

| Part               | Scenes | What they look at                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | -----: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clicks             |    455 | In each of the eight programs: choosing with the mouse, with a double click and with the keyboard. Buttons and points in windows that are in sight, partly covered, covered, minimized, on another desktop and behind another tab, with the screen off and the computer locked. Pages that load again, go elsewhere, hide, disable or draw their button again. A program that hangs or is closed. Clicks where the pointer is: they follow it, wait on the taskbar, on the desktop and over a program of an administrator, and end when the computer is locked |
| Whole program      |     41 | First start, choosing, trying, the four ways to stop, pausing, the counter, the file with the profiles, connections, everything with the keyboard alone and with other shortcuts, and a page that Edge puts to sleep                                                                                                                                                                                                                                                                                                                                           |
| Bigger screens     |      3 | The panel, the frame and the place of a click at 125, 150 and 175 %                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| At the pointer     |      8 | The second way to aim in the whole program: the panel, turning it on and off with the keys, waiting next to the clock with the panel closed                                                                                                                                                                                                                                                                                                                                                                                                                    |
| After a restart    |     28 | The question about the target, two windows of the same game, a program that was just opened and is still busy, a window with another size, a minimized game                                                                                                                                                                                                                                                                                                                                                                                                    |
| Several targets    |      5 | Two programs in turn and sequences with waits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Installer          |     11 | The wizard, the notices of Windows, an update during a run, removal with and without the profiles, an account without administrator rights                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Store package      |     37 | The package for the Microsoft Store, installed: its entry in the Start menu, choosing, clicking, the notices, an update and the removal, and the scenes of the whole program, of the pointer and of the keyboard once more                                                                                                                                                                                                                                                                                                                                     |
| Panel in a browser |    175 | Every view in three languages, light, dark and high contrast, with the rules of WCAG 2.2 AA in axe-core, and what it does when something goes wrong                                                                                                                                                                                                                                                                                                                                                                                                            |

The engine has 101 tests in Rust, and the panel 33 in TypeScript. They use the same cases for sequences and programs, so both parts agree.

## Measurements

| What                                                    | Result                                                                      |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| Request of 100 clicks a second                          | 99.1 to 100.0, depending on the program. Each click was counted             |
| With the panel closed, at 10 clicks a second            | 6 MB of memory and less than 2 % of one processor core                      |
| With the panel open                                     | 7 processes with 107 MB, almost all of it for WebView2                      |
| WebView2 after the panel is closed                      | No process left                                                             |
| Connections of `OpenClick.exe`, as Windows records them | None. WebView2 belongs to Microsoft and made some, one of them to Microsoft |
| Installer and installed program                         | 2.0 MB and 7.1 MB                                                           |

Without the panel, OpenClick needs memory for its icon and little else. The first start of a new installation took longer on these machines, about 12 seconds, because Windows prepares WebView2.

## Packages and licenses

The npm packages have no known vulnerability. Of the 447 Rust packages in the list one has: `zbus`, with [RUSTSEC-2026-0724](https://rustsec.org/advisories/RUSTSEC-2026-0724). Three more are not maintained any more. All four belong to the Linux part of Tauri and are not in the program, which the workflow checks for `zbus` each time. `LICENSES.txt` beside the program holds the licenses of everything that travels with it. Both packages of the browser extension stay byte for byte the same.

| File                                    |     Bytes | SHA-256                                                            |
| --------------------------------------- | --------: | ------------------------------------------------------------------ |
| `OpenClick-0.1.0-windows-x64-setup.exe` | 2,128,602 | `cada4f120cde5558d73daad7fbcbfa7c3f5a0acbb48e6b6d44acd684519aed20` |

The installer stores the time at which the program was built, so another run gives a file with another digest. Only this one was tested.

## Package for the Microsoft Store

The package holds the same program and has the version 1.1.0.0, because the store accepts none that begins with 0. For the checks a copy is signed with a certificate that the throwaway machine makes for itself. In the store Microsoft signs it. The Windows App Certification Kit of Microsoft gives it a pass, with all the required tests and all the optional ones but one. That one is about Windows in S mode: it finds the function with which Tauri opens the download page of WebView2 when that is missing, and two short words that it takes for programs.

Smart App Control was not on in these machines. The example policy for it that comes with Windows accepts programs with the signature of the store, which is a good sign and no proof.

## Not tested

- An installation from the Microsoft Store, and a computer with Smart App Control.
- The real Cookie Clicker, in a browser and on Steam. The owner tries it before the program is published.
- Computers at home with Windows 10 or 11, laptops on battery, touch screens, a second screen and a scaling of 200 %.
- Windows in other languages. The panel, the icon and the installer were looked at in English, Spanish and Catalan, but on an English Windows or without Windows.
- The warning that Windows shows for a file without signature, and the reaction of antivirus programs.
- A computer without WebView2, where the installer has to download it.
- Screen readers. The checks read the panel through the same interface, but nobody has listened to it.
- Clicks at the pointer in games that fill the whole screen, on a second screen and on a scaled one.
- Programs from the Microsoft Store, games with their own engine, and Brave, Opera and Vivaldi, which OpenClick treats like Chrome.
- Runs of more than twenty minutes with the finished program.
