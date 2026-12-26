# Trying and publishing on the owner's computer

For whoever does it there, for example Claude Code. It covers the extension 1.2.0 and OpenClick for Windows 0.1.0. The [release gates](../RELEASE_CHECKLIST.md) say what was checked before. Go on only with the owner's instruction, and stop when something is not as described here.

**Wait with the program.** On 26 December the owner asked for another panel, made of drawings, and for clicks where the pointer is. Neither is finished. Leave out parts 3 and 4, and do not bring this branch to `main`, until this paragraph is gone. For the extension parts 1, 2 and 5 hold as they are.

- Speak with the owner in Spanish, in plain words. Say at the start that the trial takes one hour in which they can work as usual. It can wait for another day, because GitHub keeps the installer for 90 days.
- The owner looks at the screen, clicks and signs in. You do the rest in PowerShell. Ask for one thing at a time and wait for the answer.
- Never ask for a password or a key. The owner alone decides about warnings and protections of Windows. Leave the antivirus on.
- Publish only the files with the digests below. Do not change the visibility, the settings or other branches of the repository.
- Write nothing personal into files that are pushed: no names, folders, addresses or pictures of the screen.

The programs speak Spanish on the owner's computer, so the names below are the ones that they see there.

## 1. Prepare

Git and the GitHub CLI are needed. If one of them is missing, install it and read the new `Path`. If winget asks something, the owner runs that line in a PowerShell window of their own.

```powershell
winget install --id Git.Git --exact
winget install --id GitHub.cli --exact
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
```

`gh auth status` says whether the owner is signed in and with which rights. The merge changes workflows, and that needs the right `workflow`. If the account or that right is missing, the owner opens PowerShell from the Start menu and signs in there, because this command asks questions and opens the browser:

```powershell
gh auth login --hostname github.com --git-protocol https --web --scopes workflow
```

Take a new clone. Use one that is already there only if `git status` shows no changes in it. The two lines with the name write commits with the address that the public history already uses, and only in this clone.

```powershell
gh auth setup-git
gh repo clone SirOtter0/OpenClick
cd OpenClick
git switch claude/friendly-feynman-owzvpz
git config user.name SirOtter0
git config user.email 291590028+SirOtter0@users.noreply.github.com
gh api repos/SirOtter0/OpenClick --jq .visibility
gh release list
```

The visibility is `public`, and there is no release yet. Then get both downloads into a folder outside the repository.

```powershell
gh run download 51778994704 --name openclick-unsigned --dir ..\release\extension
gh run download 51928873845 --name installer --dir ..\release\windows
Get-FileHash ..\release\extension\*, ..\release\windows\* | ForEach-Object { '{0}  {1}' -f $_.Hash.ToLower(), (Split-Path $_.Path -Leaf) }
```

| File                                    | SHA-256                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| `OpenClick-1.2.0-chromium.zip`          | `ce8d05be7bb00c96d18c0afc4167dec26a38c0be09806b289ec359aafc736ca6` |
| `OpenClick-1.2.0-firefox-unsigned.xpi`  | `7be1c7d8be5d275baaf5b33c2c6d67c4a6e319a66a1912249a482cc081fb158e` |
| `OpenClick-1.2.0-source.zip`            | `40d452a31d556f1716d6c8c9d95480bfc44a5ba704b991a0028b144ed746a5b1` |
| `dependencies.json`                     | `195578743997dd1795a82817296cc22b4595b7501b8e19226cf11776e363ac42` |
| `OpenClick-0.1.0-windows-x64-setup.exe` | `c82828abe7c87e30ae3b92c4aa4290f9eb56a05ab5fd00a4833419203d1505cc` |

Each folder also has a `SHA256SUMS` with the same values. GitHub keeps the files of the extension until 1 January 2027. If they are gone, `gh run rerun 51778994704` makes the same ones again from the same commit, and `gh run watch 51778994704` waits for them. That works for 30 days after 25 December 2026.

## 2. Try and publish the extension

1. Extract the Chromium ZIP into a new folder. The owner loads it in Chrome or Edge as the [installation guide](../INSTALLATION.md#chromium) says.
2. In Cookie Clicker, the owner notes the number of cookie clicks in the statistics of the game. In the extension they choose **Elegir → Punto fijo** and the cookie, set 10 CPS and a limit of 7 clicks, and start. The number has to grow by 7.
3. They start again without a limit and stop it with the button and with the keyboard shortcut.

If that works, publish it. The tag has to be on this commit, because its files come from there.

```powershell
gh release create v1.2.0 --target e7ee6d0aa1e35c98c3dac11a896ec53285ff47df --title "OpenClick 1.2.0" --notes-file docs/releases/1.2.0.md (Get-ChildItem ..\release\extension\*).FullName
```

Then the owner removes the extension or turns it off, so that only one program clicks in the next part.

## 3. Try the program with the real game

`(Get-MpComputerStatus).SmartAppControlState` shows whether Smart App Control is on. It blocks programs without a signature, and Windows allows no exception for a single one. If it says `On`, or if the antivirus removes the file, do not look for a way around it. Tell the owner, publish only the extension and leave the branch as it is.

The owner opens `..\release\windows\OpenClick-0.1.0-windows-x64-setup.exe`. Windows can show a warning because it has no signature: **Más información → Ejecutar de todas formas**. Then they open Cookie Clicker in a window of its own, in the browser or the Steam version that they use.

| Step                                                                                                                                                              | What has to happen                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Elegir dónde** and a click on the big cookie                                                                                                                    | The frame is around the cookie, and the click that chooses does not count in the game                              |
| **Probar**                                                                                                                                                        | One more cookie click in the statistics. If not: **¿No ha pasado nada?**, which tries another way                  |
| Note both counters, **Iniciar** at 10 a second, close the panel and cover the game with other windows. In Edge leave a strip of it in sight                       | The icon next to the clock says that it is running                                                                 |
| Work for an hour in other windows without clicking in the game                                                                                                    | The pointer does not jump, no letter gets lost, the game does not come to the front                                |
| Compare both counters                                                                                                                                             | The game has counted what OpenClick says. Up to one in a hundred may be missing                                    |
| Minimize the game for a minute                                                                                                                                    | It goes on, or waits and says why. In Edge it waits                                                                |
| Stop it four times: **Ctrl + Mayús + F8**, icon, panel, and opening OpenClick once more                                                                           | It stops each time. After opening it once more the panel is in front, and **Detener** is there                     |
| Below the drawn window choose **Donde esté el cursor**, take the pointer to the cookie and press **Ctrl + Mayús + F7**, and the same keys again after ten seconds | The clicks start and stop with the keys, and follow the pointer. Nothing is clicked on OpenClick or on the taskbar |
| Turn that on again, close the panel, and choose **Salir** in the menu of the icon                                                                                 | The keys also work with the panel closed. After **Salir** the icon is gone                                         |
| Change back to **En un sitio fijo**. Close the game and OpenClick, open both, **Iniciar**                                                                         | It marks the cookie and asks **¿Es este tu objetivo?** before the first click                                      |

During the hour, `Get-Process OpenClick | Select-Object WorkingSet64, CPU` shows memory and processor time. OpenClick must not start with Windows, so these lines have to find nothing:

```powershell
Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' | Out-String -Stream | Select-String OpenClick
Get-ChildItem ([Environment]::GetFolderPath('Startup')), ([Environment]::GetFolderPath('CommonStartup')) -Filter *OpenClick*
Get-ScheduledTask | Where-Object TaskName -Match OpenClick
```

If the game counts much less than OpenClick says, open **Ajustes → Objetivos**, select the target, set **Cómo hacer clic** to **Clic en el punto**, keep a part of the game in sight and compare again.

**If the game does not count the clicks, or the pointer or the keyboard are disturbed, do not publish the program.** Write down the browser and its version, what the panel said and which way was tried, tell the owner, and leave the branch as it is.

## 4. Publish the program

1. Write the result into the [test report](../desktop/TEST_REPORT.md) under a heading "On a computer at home", with the versions of Windows and of the browser and the two counters. Take the real game out of the list of what was not tested. Tick the steps in the [release gates](../RELEASE_CHECKLIST.md) and add a line to the [progress record](../PROGRESS.md).
2. Show the owner the changes, commit them and push the branch. `gh run list --branch claude/friendly-feynman-owzvpz --limit 1` shows the number of the run of **Verify**, and `gh run watch NUMBER --exit-status` waits for it. The files of the program stay as they are, so its installer stays the same.
3. Bring the branch to `main` without rewriting anything, and wait there for **Verify** and **Desktop**.

```powershell
git fetch origin
git merge-base --is-ancestor origin/main HEAD; $?
git push origin HEAD:main
gh run list --branch main --limit 4
```

The second line has to say `True`. If it does not, stop and ask the owner. Wait for both runs with `gh run watch`, as above. If one of them fails, read why before you go on, and do not publish the program until it is clear.

4. Publish exactly the installer that was tried.

```powershell
gh release create desktop-v0.1.0 --target main --title "OpenClick for Windows 0.1.0" --notes-file docs/releases/desktop-0.1.0.md (Get-ChildItem ..\release\windows\*).FullName
```

## 5. Look at it from outside

1. In a private window of the browser, without signing in, open the [releases](https://github.com/SirOtter0/OpenClick/releases), download every file and compare the digests with the table.
2. Open the three READMEs and the links in both releases.
3. Tick the last steps in the release gates and push that to `main`. Give the owner both links and say what was not tried.
