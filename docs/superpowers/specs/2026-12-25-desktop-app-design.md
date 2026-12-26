# OpenClick for Windows: design

Status: approved by the owner on 25 December 2026. The [plan](../plans/2026-12-25-desktop-app.md) says how it is built and what later measurements changed. The most important change: an Edge window that others cover completely sleeps as well, so a part of it has to stay in sight. Later on 26 December the owner chose another panel and asked for clicks at the pointer: the [addition](2026-12-26-mouse-panel-design.md) names the parts of this document that it replaces. The [Spanish version](2026-12-25-desktop-app-design.es.md) says the same in plain words, without the technical part.

## What it is for

The owner asked for an autoclicker "that you can leave in an app while you do other things": a Windows program instead of a browser extension, which also works in games like Cookie Clicker.

The extension cannot do this. It lives inside one page, browsers slow hidden pages down, and other programs are out of its reach. An autoclicker that uses the real pointer cannot do it either, because the person needs that pointer.

It has succeeded when the owner leaves it on the game for an afternoon, works in other windows, and notices it only when they look at the counter.

### Goals

1. Click in one program without moving the pointer, taking the keyboard or bringing that program to the front.
2. Keep going while the window is covered, minimized or on another desktop, whenever the program allows it. Say so beforehand when it does not.
3. Work in Cookie Clicker, in the browser and in its Steam version.
4. Look and feel like the extension, in English, Spanish and Catalan.
5. Stop at once, from anywhere.

### Not in the first version

Recording macros, pressing keys, following the real pointer, finding things by their picture, importing or exporting profiles, starting with Windows, updating itself, keeping the computer awake, macOS and Linux.

### What would make it a failure

- The person notices it: the pointer jumps, a word lands in the wrong window, the game comes to the front.
- It clicks something that nobody chose.
- It counts clicks while they are being lost.
- It is hard to stop.
- It behaves like something to distrust: administrator rights, connections, or staying behind when it has nothing to do.

## What was measured first

A throwaway probe ([code and results](https://github.com/SirOtter0/OpenClick/blob/5e65e46a4548d09f858dea23e03a1d3c548d07c5/spikes/windows-probe/README.md)) tried two ways to click in a window that is not in front. It ran on GitHub's machines with Windows Server 2025, at 100 % scaling:

- **Press the control.** Windows asks the program to press its own button, the function that screen readers use. The press goes to the middle of the control.
- **Click the point.** The program gets the messages of a mouse click at an exact point.

| Clicks that arrive     | Press the control                       | Click the point                     |
| ---------------------- | --------------------------------------- | ----------------------------------- |
| Chrome, Edge           | Always                                  | Only while part of the window shows |
| Firefox                | Always                                  | Always                              |
| Electron 22, 30 and 45 | Always, if the program offers a control | Only while part of the window shows |
| Windows Forms          | Always                                  | Only while the point itself shows   |
| WPF                    | Always                                  | Never                               |

"Always" means with the window in sight, partly covered, covered and minimized. Pressing the control also worked on another desktop, in a browser tab behind another one and with the computer locked, but Edge does not keep that up (see below). Electron 22 and 30 offer buttons and drawings as controls, but not plain areas that react to clicks.

- **It holds.** In seven runs of twenty minutes at 10 clicks a second, every one of the 12,000 clicks arrived, at 10.0 a second and with no growth in memory: Chrome covered and minimized, Edge, Electron 22 and 45 covered, Firefox and Electron 30 minimized.
- **Edge puts pages to sleep that nobody can see.** With its usual settings it did so after 15 minutes, with a minimized window and with a tab behind another one. With the time set to 30 seconds it did the same on another desktop and with the computer locked, but never with a covered window. The sleeping page counted nothing. When somebody looked at it again, all the clicks arrived in one go.
- **Others stay awake.** A tab behind another one got all its 4,800 clicks in twenty minutes in Chrome and Firefox. Chrome, Firefox and Electron 45 also went on through five minutes with the computer locked.
- **No sign tells that a page sleeps.** Windows has an event for a pressed control, and Chrome, Edge, Firefox, Electron 45 and WPF send it. But Edge also sent it for a sleeping page: 1,199 confirmed presses, of which the page had counted 122. So OpenClick has to know this about Edge.
- **Speed.** Up to 200 clicks a second arrived in every program of the table.
- **Games ignore clicks that come too fast.** The page of the probe copies a rule that I remember from Cookie Clicker: a click counts only if the one before was at least 20 ms earlier. At 100 a second it counted between 1 and 3 of 300. The real game has to confirm the number.
- **A game that draws its button again** is no problem: the control was found again within 60 ms, and at most five clicks were lost in the change.
- **A game that loads again** is found at once in covered Chrome and Edge and in Electron 22, and after about a second in Firefox. Chrome and Edge while minimized, and Electron 30 and 45 while covered or minimized, offer their controls again only when somebody looks at the window. From then on the run went on by itself.
- **Double clicks on a point** arrive as such when they are 700 ms apart. At 250 ms the browsers built on Chromium joined them into one long chain and saw only one of ten.
- **Typing meanwhile.** Text typed in another window or another tab of the same browser stayed intact. In the page of the control itself the letters were lost, and every space pressed the control.
- **The first question is special.** Browsers build their list of controls only after somebody asks. Until then Firefox offers its whole window as if it were a button, and Electron 22 and 30 wake up only when the window and what is around it are asked too.
- **Programs that run as administrator** refuse clicks on a point. Pressing their controls was not measured.

Not measured yet: the real Cookie Clicker, Windows 10 and 11 at home, scaling other than 100 %, several screens, and games with an engine of their own.

## The three ways to build it

|                                                                                 | What it gives                                                                                                                  | What it costs                                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| **1. The panel of OpenClick with its own click engine** (Tauri, engine in Rust) | Looks and works like the extension, in its three languages. The engine keeps its rhythm with the panel closed. Small download. | An open panel needs as much memory as a browser tab. A second language in the repository. |
| 2. A classic Windows program                                                    | The lightest one.                                                                                                              | Screens, languages and profiles start from zero, and every improvement is made twice.     |
| 3. A whole browser inside (Electron)                                            | Reuses nearly everything.                                                                                                      | More than 100 MB to download, and much memory for something that stays open all day.      |

The owner picked the first one on 25 December 2026.

## What the person sees

### Choose

![The chosen button has a blue frame and a label names the program](2026-12-25-desktop-app/choose.webp)

**Pick** hides the panel. A frame marks the control that would be pressed. Where there is none, a cross marks the point. A label names the program and the kind of control. A click chooses it, and that click never reaches the program. The keyboard works too: the arrows move the pointer by one pixel, or by ten with Shift, Enter chooses and Esc cancels.

OpenClick itself, the taskbar, the Start menu, the desktop and programs that run as administrator cannot be chosen. The label says why.

### Try and start

![The panel with a chosen button, ready to start](2026-12-25-desktop-app/panel.webp)

The panel is the one of the extension with four changes:

- There is no Macros tab.
- The target shows the program and the kind of control, or the program and the point.
- One line below it says what the person may do with the window: "You can cover or minimize the window", "Keep part of the window in sight" or "Keep the chosen point in sight". In Edge it is "You can cover the window, but do not minimize it".
- **Try** takes the place of Across tabs. It sends one click exactly as Start would, with the panel in front, so the person sees whether the program reacts. The line then offers "Nothing happened? Try another way", which changes the way for this target and sends one more click. When no way is left, it says that this program does not respond while another one is in use.

With several targets, Try is in the editor of each one. That editor can also set the way by hand: automatic, press the control or click the point.

### Leave it and stop it

![The game is covered by other work and the icon next to the clock offers Stop](2026-12-25-desktop-app/running.webp)

The icon next to the clock is there while the program is open. Its colour and its text tell the state. A click opens the panel. Its menu has the look of Windows and offers open, pause, stop and exit.

Closing the panel during a run leaves the icon and the run. The first time, a notification explains this, because Windows may tuck the icon away. Closing the panel with nothing running ends the program. After a run that ends with the panel closed, the icon stays until the person opens the panel or exits, so that they can see how it ended.

There are four ways to stop: the panel, the icon, a shortcut that works everywhere (Ctrl + Shift + F8, can be changed) and opening OpenClick again, which brings the panel back. If another program already uses the shortcut, the panel says so and asks for a different one. A second shortcut for start and pause exists without a key.

Stop counts at once, even while a program does not answer. Only a click that is already on its way can still arrive.

The other screens are those of the extension: targets, sequence, profiles, statistics, settings and help. Language and theme follow Windows until the person sets them.

## How it behaves

### Which way it clicks

1. For a left click it presses the control: the thing under the pointer, or the closest one around it, that can be pressed. If that thing is not a button, link, box, tab or list item and takes up more than a quarter of the window, the exact point probably matters, as in a drawn game. Then it clicks the point.
2. For everything else it clicks the point. Right, middle and double clicks have no other way.
3. A window or a page as a whole is never a control.

Clicking the point needs something in sight, and the kind of window tells what: nothing in Firefox, any part of the window in programs built on Chromium, and the point itself in all others. The line under the target and the waiting state follow the same rule.

### While it runs

There is one run at a time. Its state is running, waiting, paused or ended, and the line under the target says what it waits for or why it ended.

| What happens                                                                                                 | What OpenClick does                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The person covers, minimizes or moves the window, uses another desktop or locks the computer                 | Goes on if it presses the control. If it clicks the point, waits until enough of the window is in sight                                                                                                                                            |
| In Edge, nobody can see the page: minimized window, another tab in front, another desktop or locked computer | Waits until the page is back, because Edge puts it to sleep after a while and the clicks would pile up. The notification advises to cover the window instead                                                                                       |
| The control is gone, because the game loads again or hides it, or because the browser shows another page     | Waits and looks for it, first every quarter of a second and later every five. Goes on when the same page or window has it again. The notification asks to show the window for a moment, because some browsers offer their controls again only then |
| The program does not answer for three seconds                                                                | Waits in the same way                                                                                                                                                                                                                              |
| The control is disabled                                                                                      | Leaves this click out and goes on with the next                                                                                                                                                                                                    |
| It clicks the point and the window has another size or scaling                                               | Pauses. The person checks the point and resumes                                                                                                                                                                                                    |
| The computer sleeps                                                                                          | Pauses until the person resumes                                                                                                                                                                                                                    |
| The program closes                                                                                           | Ends                                                                                                                                                                                                                                               |
| The limit is reached or the sequence ends                                                                    | Ends                                                                                                                                                                                                                                               |

- With several targets, or in a sequence, the run waits at the one that is missing. It never skips it.
- Waiting and pausing stop the clock and the time limit. Clicks that were not sent are never made up for.
- If a run ends, pauses or waits for more than ten seconds on its own, one silent notification says why.
- Nothing starts by itself: not with Windows, not after an update, not after a crash.
- The counter shows clicks that the program has accepted from Windows. The game can still ignore them, and the help says so.
- Pressing a control gives it the focus inside its own page or window. Typing in the page of the game itself does not work meanwhile, and the help says to pause first.

### How it finds a target again

- During a run it is the same window, and in it the control with the same type and identifier. Without an identifier it has to be the same type, place and size. Identifiers that are only a number do not count, because some programs make them up on every start. If several controls fit, the one closest to the old place counts.
- In a browser the address of the page has to be the same up to the `#`. It is compared in memory and never stored.
- After a restart of the game or of OpenClick, it looks for the same program, the same kind of window and the same control. For a point the window also has to have the size that it had. If it finds none, it asks the person to open the program or to choose again. If several fit, the person chooses. It never guesses.
- The first Start after that brings the window to the front once, frames what was found and asks the person to confirm it. Another page can have a button with the same name, and the extension asks in the same way before it uses a saved element.

### Speed, limits and sequences

- The options are those of the extension: clicks per second or milliseconds, type of click, limit by number or by time, delay at the start, and an own speed and type for each target or step. Their limits are those of `src/core/model.ts`, except for the speed.
- From one click a day to 100 a second. The default is 10. Above 40 the panel says that some games ignore clicks that come so fast.
- Double clicks start at 700 ms.
- Several targets run in order. Sequences have clicks, waits and loops. Each target has its own program, so one sequence can use two programs.
- Late clicks are dropped, never sent in a burst.

## Safety and privacy

- It runs with the rights of the person and never asks for more.
- It never types, never reads what a program shows and never takes pictures of the screen.
- It asks a program only for the type, identifier, place and size of a control, whether it is enabled, and, in a browser, the address to compare.
- It stores settings and profiles in one file of the person's account: file name of the program, kind and size of the window, point, type and identifier of the control. It never stores window titles, texts, addresses, folders or a history, and it writes no log. The file is checked when it is read. A damaged one is kept, and only the person can replace it.
- OpenClick makes no connections and has no analytics. The installer downloads WebView2, the part of Windows that draws the panel, only if it is missing. Windows 11 has it.
- WebView2 belongs to Microsoft and sends it the diagnostic data that the settings of Windows allow, as in any other program that uses it ([Microsoft](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy)). The panel shows only its own files, its SmartScreen check stays off so that nothing about them is sent, and with the panel closed WebView2 is not running. The help says this too.
- It installs no driver, enters no other program and hides nothing. It does nothing to get around protections against autoclickers. The help says that many online games forbid them.
- **For the owner to know:** browsers mark a pressed control as a normal click of a person, and a page cannot tell the difference. That comes from Windows, not from a trick, and the help says it. The rule of this project against forged trust stays as it is for the extension.

## How it is built

These are my calls, because the owner has left them to me.

```mermaid
flowchart LR
  P[Panel: TypeScript in WebView2] -->|closed list of commands| S[Shell: panel, icon, shortcut, notifications]
  S --> E[Engine: clock, order, limits, counts]
  E --> C[Clicks: press or point]
  C --> F[Finder: choose, find again, in sight]
  S --> D[(One file of profiles)]
```

- **Systems.** Windows 11 and Windows 10 22H2, 64 bit. Windows on ARM can run the same file, but nobody has tested it.
- **Place.** A new folder `desktop/` in this repository, with its own version (0.1.0) and tags such as `desktop-v0.1.0`. The packages of the extension stay the same byte for byte, and a check compares them.
- **Shared with the extension.** Building blocks, styles, words and the parts of the panel that do not know the browser. Types that tie them to the popup become a small interface.
- **Engine.** Written in Rust without any call to Windows, so its tests use a fake clock on any system. Test cases exported from `src/core` give both engines the same programs and expect the same beats.
- **Clicks and finder.** The only part that talks to other programs. It has its own thread, so a slow program never holds up the panel or Stop. A failure that comes before the press may try another route. Any other one may not, so that no beat clicks twice.
- **Shell.** Tauri with its tray icon and its plugins for global shortcuts, a single instance and notifications. The keyboard is never watched. The mouse is caught only while the person chooses.
- **Panel.** It can call only the listed commands, and the Rust side checks every value. Closing it has to leave no WebView2 process behind. If Tauri cannot do that in one process, the panel becomes a second process of the same file.
- **Installer.** For one person, without administrator rights, in the three languages. The Catalan texts are ours, because Tauri has none. A newer installer replaces the program and keeps the file of profiles, and the uninstaller asks whether to delete it. It is not signed, so Windows shows a warning. Signing is up to the owner.
- **Versions** of everything are pinned, as in the rest of the project, and Dependabot and the audit also cover the Rust packages.

`AGENTS.md` gets a short section for the desktop version: Rust for the engine, these safety rules and these checks. The probe, its page and its workflow go away when their checks have been written again for the real program. No code is copied from it.

### Order of work

1. Engine, with the shared cases.
2. Clicks and finder, with checks on real Windows desktops.
3. Panel with choose, try, start and stop, plus the icon. **The owner gets a first build to try.**
4. Several targets, sequences, profiles, settings and help.
5. Installer and documents. The owner tries it on their computer.

### What has to be true before version 0.1.0

- On Windows machines, twenty minutes at 10 clicks a second in Chrome, Edge, Firefox, three versions of Electron, Windows Forms and WPF, covered and minimized (Edge only covered), without a lost click, a moved pointer or a wrong letter. The real speed differs from the chosen one by less than 1 %.
- Text typed in another window, and in another tab or window of the same browser, stays intact during a run.
- The point that receives the click is the one that was chosen, also at 125, 150 and 200 % scaling and on a second screen with another scaling. Whatever the machines cannot imitate is tried on the owner's computer or listed as not tested.
- One hour in the real Cookie Clicker on the owner's computer.
- Every row of the table "While it runs" has a check of its own, and so has each way to stop.
- With the panel closed, no WebView2 process is left. Memory and processor use are written down.
- No connection of `OpenClick.exe` during a run.
- The panel works with the keyboard alone, in three languages, light, dark and high contrast, from 100 to 200 % scaling. Whatever nobody could test, such as a screen reader, is listed as not tested.
- The installer has less than 10 MB.
- The packages of the extension are the same byte for byte as before.

## Who decided what

**The owner:** a Windows program to leave in an app while doing other things. Games like Cookie Clicker. The first of the three ways. Choose, try, start and stop, with several points in order, waits, profiles and three languages. No macros, keys, macOS or Linux at first. Stopping from anywhere, ending when the app closes and never starting with the computer.

**My calls, to be checked while reading:**

1. The code lives in this repository, in its own folder and with its own version. The extension does not change.
2. OpenClick picks the way to click and says what the person may do with the window.
3. When the game loads again, it waits and goes on instead of ending. In Edge it also waits while nobody can see the page.
4. After sleep it pauses until the person resumes, and after a restart it asks the person to confirm the target.
5. The highest speed is 100 a second, with a note above 40.
6. The shortcut for Stop is Ctrl + Shift + F8.
7. Closing the panel with nothing running ends the program.
8. Profiles of the extension do not work here, because their targets are parts of web pages. There is no import or export for now.
9. No signature and no automatic updates for now.
10. Windows 11 and Windows 10, 64 bit.

**Left to the builder:** names, the format of the file, texts of the screens, how the click that chooses is caught, how exact timers are made, and the layout inside `desktop/`, within the rules above.

**Only the owner:** merging into `main`, publishing, signing and changing the stores.

## What could still change this design

- **The real game.** The owner has the probe. If Cookie Clicker reacts to no way of clicking, or only while it is in sight, we talk before anything is built.
- **Games with their own engine** often read the real mouse. Some will never work, and Try has to say so.
- **Antivirus and Windows warnings.** A new autoclicker without a signature can be blocked. The first build will tell.
- **Pages that sleep.** Edge lets the person keep a site always active, and then OpenClick would wait for nothing. If the owner uses Edge like that, a setting can be added. Chrome can put a hidden tab to sleep [while the computer saves energy](https://developer.chrome.com/blog/freezing-on-energy-saver). That was not measured. The help advises to give the game a window of its own.
- **The cost for the browser.** Once a program is asked for its controls, it keeps the list of them up to date. On a busy test page, with 3,000 parts and 40 of them changing thirty times a second, that took between 2 and 19 points more of one processor. The clicks themselves took less than one. A very large game could need more.
