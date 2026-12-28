# OpenClick for Windows in the Microsoft Store

**Prepared for 0.1.0. What Microsoft asks for was looked up on 27 December 2026.** The owner submitted it on 27 December 2026, following the [steps in Spanish](STORE.es.md). Microsoft approved it, and the owner installed it from the store on 28 December 2026. Opening it to everybody is the next submission. The kit for the browser stores is [another document](../STORES.md).

- [Why the store](#why-the-store) · [The package](#the-package) · [What is checked](#what-is-checked) · [Answers for Partner Center](#answers-for-partner-center)
- [Texts](#texts): [English](#english) · [Español](#español) · [Català](#català)
- [Pictures](#pictures) · [Update it](#update-it)

## Why the store

The installer has no signature. Windows warns before it runs, and **Smart App Control** blocks it without a way around. Microsoft signs every MSIX package that it distributes in its store, so the owner needs no certificate of their own. Windows comes with an example of the policy behind Smart App Control, `C:\Windows\schemas\CodeIntegrity\ExamplePolicies\SmartAppControl.xml`. In build 26100 it lets programs run that carry the signature of the store. Whether that is so on a real computer is only known once OpenClick has been installed there from the store. That is why the first submission goes to a private audience.

## The package

`desktop/store/package.mjs` packs the same `OpenClick.exe` as the installer. The job **program** of the [workflow](../../.github/workflows/desktop.yml) makes both, and the package is the artifact **store**. It is not signed, because the store does that.

| Part                                                     | What it says                                                                                                                                                                                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [identity.json](../../desktop/store/identity.json)       | The name of the package, the publisher with the name that people see, and the reserved name of the product. They are those that Partner Center shows under **Product identity**, and it accepts no package with others. Everybody can read them in any installed copy |
| [AppxManifest.xml](../../desktop/store/AppxManifest.xml) | A desktop program for Windows 10 (2004) or later, 64 bit, in three languages. The only capability is `runFullTrust`. It does not start with Windows and has no service, file type or address                                                                          |
| Version                                                  | The store wants a first number above 0 and keeps the last one for itself. So the first number is one higher than that of the program: 0.1.0 is `1.1.0.0`                                                                                                              |
| WebView2                                                 | Part of Windows 11. A package cannot bring it along. Where it is missing, OpenClick says so when it starts                                                                                                                                                            |
| Profiles and settings                                    | Windows keeps them in the folder of the package and removes them with the program. The installed program has a file of its own, so a person who changes from one to the other starts with new profiles                                                                |

## What is checked

`desktop/check/store.mjs` signs a copy with a certificate that is made on the throwaway machine, installs it and uses it as a person would: the entry in the Start menu, the first start, choosing, clicking, the notices of Windows, the folder with the profiles, an update and the removal. The scenes of the whole program, of the pointer and of the keyboard run with the installed package too. The job **certify** runs the Windows App Certification Kit of Microsoft. Its result is a pass. One of its optional tests, about Windows in S mode, is not. It finds the function with which Tauri opens the download page of WebView2 when that is missing, and two short words that it takes for programs. The results are in the [test report](TEST_REPORT.md).

## Answers for Partner Center

| Page                         | Answer                                                                                                                                                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pricing and availability** | All markets, free, no trial. Visibility: **Private audience** with a group that only has the owner's own Microsoft account. A product can go from private to public later, but never back                               |
| **Properties**               | Category **Utilities & tools**. Website `https://github.com/SirOtter0/OpenClick`. Support `https://github.com/SirOtter0/OpenClick/issues`. Privacy policy `https://github.com/SirOtter0/OpenClick/blob/main/PRIVACY.md` |
| Personal information         | **Yes**, it accesses some. OpenClick reads the address of the page in a browser and keeps it in memory while it clicks there. It sends and stores none                                                                  |
| Declarations                 | Leave out the backup of the data to OneDrive, because the privacy policy says that everything stays on the computer. Do not declare that it was tested for accessibility: no screen reader has been tried               |
| **Age ratings**              | A utility. No violence, no gambling, no purchases, nothing that people share with each other, no place, no browser                                                                                                      |
| **Packages**                 | `OpenClick-0.1.0-store-x64.msix`, only for Windows desktops                                                                                                                                                             |
| **Submission options**       | The two texts below                                                                                                                                                                                                     |

**Why the product needs `runFullTrust`**

```text
OpenClick is a Win32 desktop program written in Rust. It clicks a button or a point that the person has chosen in another program. For that it uses UI Automation, window messages and, in the mode where the clicks follow the pointer, SendInput. It also needs global shortcuts, so that a run can be stopped from any program, and an icon in the notification area. An app in a sandbox cannot do this. OpenClick runs with the rights of the person, never asks for administrator rights, does not start with Windows, installs no service or driver and makes no network connections.
```

**Notes for certification**

```text
No account is needed. WebView2 has to be present, as on every Windows 11.

1. Open a web page with a button in Chrome, Edge or Firefox. Keep a part of that window in sight.
2. Open OpenClick and select "Choose where". A blue frame shows what would be clicked. Click the button of the page. The page does not notice that click. Esc cancels.
3. Select "Try". OpenClick sends one click.
4. Select "Start". It clicks ten times a second. Close the panel: it goes on, and its icon stays next to the clock.
5. Stop it with Ctrl + Shift + F8, with the menu of the icon or by opening OpenClick again and selecting "Stop".
6. Below the drawn window select "Where the pointer is". Ctrl + Shift + F7 turns the clicks at the pointer on and off. It never clicks on itself, the taskbar, the Start menu or the desktop.

OpenClick never starts a run by itself. A hook for the mouse exists only while a target is being chosen, so that this one click does not reach the other program. There is no hook for the keyboard: the shortcuts, and Enter, Esc and the arrows while choosing, are registered with Windows as hotkeys. The source code is public: https://github.com/SirOtter0/OpenClick
```

## Texts

The texts name no game, because their names belong to others. Each feature is a field of its own. Search terms, the same in each language: `auto clicker`, `autoclicker`, `clicker`, `mouse`, `automation`, `idle games`, `background click`.

**Copyright:** `Copyright (c) 2026 SirOtter0 and OpenClick contributors`. **Additional license terms:** `MIT License: https://github.com/SirOtter0/OpenClick/blob/main/LICENSE`

### English

**Short description**

```text
An autoclicker that works in one window while you work in another. Choose a button, try it, press Start and go on with your day. Your mouse and keyboard stay free.
```

**Description**

```text
OpenClick clicks for you in one program while you use another. Your mouse and your keyboard stay free, and the window that gets the clicks can lie behind others.

The panel is a drawing: a mouse plugged into the window that gets its clicks. Its buttons, its wheel and the number on its back are the controls.

HOW IT WORKS
1. Select the drawn window and click the button that OpenClick should press.
2. Select Try. It sends one click, so you see whether the program reacts.
3. Set the speed and press Start. Close the panel if you like. The icon next to the clock stays.

OR WHERE YOUR POINTER IS
Change to "Where the pointer is" and turn the clicks on and off with Ctrl + Shift + F7. These are clicks of your real mouse, in any program.

IT KNOWS WHEN TO WAIT
When the window has to be in sight, the page loads again or the program hangs, OpenClick waits and tells you why. It ends when you close the program.

STOP FROM ANYWHERE
Ctrl + Shift + F8, the icon, the panel or opening OpenClick again. Nothing ever starts by itself.

YOURS ALONE
No account, no ads, no payments and no connections of its own. OpenClick is free and open source.

GOOD TO KNOW
Use it only where you may. Many online games forbid autoclickers and can close your account, and OpenClick does nothing to get around that. Some programs ignore clicks that no hand has made. In Edge and in some other programs a part of the window has to stay in sight. The panel tells you when. Programs that run as administrator cannot be chosen.
```

**Features**

```text
Clicks in one window while you work in another
Clicks where your pointer is, on and off with a shortcut
Left, right, middle and double click
From one click a day to 100 a second
Stops by itself after a number of clicks or minutes
Several targets, and sequences with clicks and waits
Stop from any program with a shortcut
Profiles, light and dark, in English, Spanish and Catalan
```

### Español

**Descripción breve**

```text
Un autoclicker que trabaja en una ventana mientras tú trabajas en otra. Elige un botón, pruébalo, pulsa Iniciar y sigue con lo tuyo. Tu ratón y tu teclado quedan libres.
```

**Descripción**

```text
OpenClick hace clic por ti en un programa mientras usas otro. Tu ratón y tu teclado quedan libres, y la ventana que recibe los clics puede estar detrás de otras.

El panel es un dibujo: un ratón enchufado a la ventana que recibe sus clics. Los botones, la rueda y el número de su lomo son los mandos.

CÓMO FUNCIONA
1. Selecciona la ventana dibujada y haz clic en el botón que OpenClick debe pulsar.
2. Selecciona Probar. Envía un solo clic y ves si el programa responde.
3. Ajusta la velocidad y pulsa Iniciar. Si quieres, cierra el panel. Queda el icono junto al reloj.

O DONDE ESTÉ TU CURSOR
Cambia a «Donde esté el cursor» y activa o desactiva los clics con Ctrl + Mayús + F7. Son clics de tu ratón de verdad, en cualquier programa.

SABE ESPERAR
Si la ventana tiene que estar a la vista, la página se recarga o el programa se bloquea, OpenClick espera y te dice por qué. Termina cuando cierras el programa.

SE DETIENE DESDE CUALQUIER SITIO
Con Ctrl + Mayús + F8, el icono, el panel o abriendo OpenClick otra vez. Nunca empieza nada solo.

SOLO TUYO
Sin cuenta, anuncios, pagos ni conexiones propias. OpenClick es gratis y de código abierto.

CONVIENE SABERLO
Úsalo solo donde esté permitido. Muchos juegos en línea prohíben los autoclickers y pueden cerrar tu cuenta, y OpenClick no hace nada para evitarlo. Algunos programas ignoran los clics que no hace una mano. En Edge y en algunos otros programas, una parte de la ventana tiene que quedar a la vista. El panel te avisa. No se pueden elegir programas abiertos como administrador.
```

**Características**

```text
Hace clic en una ventana mientras trabajas en otra
Hace clic donde esté tu cursor y se activa con un atajo
Clic izquierdo, derecho, central y doble
Desde un clic al día hasta 100 por segundo
Se detiene solo tras un número de clics o de minutos
Varios objetivos y secuencias con clics y esperas
Se detiene desde cualquier programa con un atajo
Perfiles, claro y oscuro, en español, inglés y catalán
```

### Català

**Descripció breu**

```text
Un autoclicker que treballa en una finestra mentre tu treballes en una altra. Tria un botó, prova’l, prem Inicia i continua amb les teves coses. El ratolí i el teclat et queden lliures.
```

**Descripció**

```text
L’OpenClick fa clic per tu en un programa mentre en fas servir un altre. El ratolí i el teclat et queden lliures, i la finestra que rep els clics pot estar darrere d’altres.

El tauler és un dibuix: un ratolí endollat a la finestra que rep els seus clics. Els botons, la roda i el número del seu llom són els comandaments.

COM FUNCIONA
1. Selecciona la finestra dibuixada i fes clic al botó que l’OpenClick ha de prémer.
2. Selecciona Prova. Envia un sol clic i veus si el programa respon.
3. Ajusta la velocitat i prem Inicia. Si vols, tanca el tauler. La icona queda al costat del rellotge.

O ON SIGUI EL TEU CURSOR
Canvia a «On sigui el cursor» i activa o desactiva els clics amb Ctrl + Maj + F7. Són clics del teu ratolí de debò, en qualsevol programa.

SAP ESPERAR
Si la finestra ha d’estar a la vista, la pàgina es torna a carregar o el programa es bloqueja, l’OpenClick espera i et diu per què. Acaba quan tanques el programa.

S’ATURA DES DE QUALSEVOL LLOC
Amb Ctrl + Maj + F8, la icona, el tauler o obrint l’OpenClick una altra vegada. Mai no comença res tot sol.

NOMÉS TEU
Sense compte, anuncis, pagaments ni connexions pròpies. L’OpenClick és gratuït i de codi obert.

CONVÉ SABER-HO
Fes-lo servir només on estigui permès. Molts jocs en línia prohibeixen els autoclickers i poden tancar el teu compte, i l’OpenClick no fa res per evitar-ho. Alguns programes ignoren els clics que no fa una mà. A l’Edge i en alguns altres programes, una part de la finestra ha de quedar a la vista. El tauler t’avisa. No es poden triar programes oberts com a administrador.
```

**Característiques**

```text
Fa clic en una finestra mentre treballes en una altra
Fa clic on sigui el teu cursor i s’activa amb una drecera
Clic esquerre, dret, central i doble
Des d’un clic al dia fins a 100 per segon
S’atura sol després d’un nombre de clics o de minuts
Diversos objectius i seqüències amb clics i esperes
S’atura des de qualsevol programa amb una drecera
Perfils, clar i fosc, en català, castellà i anglès
```

## Pictures

Four for each language, 1440 × 810, taken by [`check/portrait.mjs`](../../desktop/check/portrait.mjs) on a real Windows desktop. Nothing in them has been put together afterwards. The game is the page of the checks. The names below end in `en`, `es` or `ca`.

| File                                                                                                                                                | English                                  | Español                                       | Català                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------- | -------------------------------------------- |
| `windows-running-….png`: [en](../images/windows-running-en.png), [es](../images/windows-running-es.png), [ca](../images/windows-running-ca.png)     | It clicks there while you write here     | Hace clic ahí mientras escribes aquí          | Fa clic allà mentre escrius aquí             |
| `windows-choose-….png`: [en](../images/windows-choose-en.png), [es](../images/windows-choose-es.png), [ca](../images/windows-choose-ca.png)         | Choose what to click. The frame shows it | Elige dónde hacer clic. El marco te lo enseña | Tria on fer clic. El marc t’ho ensenya       |
| `windows-pointer-….png`: [en](../images/windows-pointer-en.png), [es](../images/windows-pointer-es.png), [ca](../images/windows-pointer-ca.png)     | Or let it click where your pointer is    | O deja que haga clic donde esté tu cursor     | O deixa que faci clic on sigui el teu cursor |
| `windows-sequence-….png`: [en](../images/windows-sequence-en.png), [es](../images/windows-sequence-es.png), [ca](../images/windows-sequence-ca.png) | Join clicks and waits in a sequence      | Une clics y esperas en una secuencia          | Uneix clics i esperes en una seqüència       |

The pictures of the package itself are in [`desktop/store/images`](../../desktop/store/images). `images.sh` makes them again from the icon of the extension. The store uses them when no others are given.

## Update it

1. Raise the version in `desktop/Cargo.toml` and the [changelog](../../desktop/CHANGELOG.md). The number of the package follows, and the store accepts only higher ones.
2. Wait until every job of the [Desktop workflow](https://github.com/SirOtter0/OpenClick/actions/workflows/desktop.yml) has passed on that commit, and take the artifact **store** of the same run.
3. The owner uploads it in a new submission, with the changes in "What's new in this version".
