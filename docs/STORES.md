# Store submission kit

**Prepared for OpenClick 1.2.0. Official requirements checked 19 December 2026.** This is draft material for the owner. OpenClick for Windows has [its own kit for the Microsoft Store](desktop/STORE.md). No listing, signature, submission, registration or payment has been made. Recheck the live dashboards before any authorized submission.

## Common listing fields

| Field                    | Draft                                                                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Display name             | OpenClick                                                                                                                                                                                                 |
| Brand line               | Fast. Free. Open Source.                                                                                                                                                                                  |
| Purpose                  | Perform user-configured mouse actions and timed sequences within the currently authorized page.                                                                                                           |
| Suggested classification | Productivity or workflow tools on Chrome, Other or a relevant productivity category on AMO. Select the closest available category at submission.                                                          |
| License and price        | MIT. Free, with no paid tier, account or advertising.                                                                                                                                                     |
| Locales                  | English default, Spanish, Catalan                                                                                                                                                                         |
| Support and policy       | Supply a reachable owner-controlled support contact and publish the reviewed [privacy policy](../PRIVACY.md) at a stable HTTPS URL. A public repository can serve as the support page through its issues. |
| Audience                 | Desktop browser users testing or automating pages where they have permission.                                                                                                                             |
| Flags                    | No remote code, analytics, cloud sync, affiliate links, ads, payments or collection by the developer.                                                                                                     |
| Reviewer access          | No login. Use the local fixture and the steps below.                                                                                                                                                      |

The source is MIT licensed. Before using the brand line in a public listing, make sure that the repository is public or provide another owner-approved way to obtain the source. The visibility of the repository is a decision of its owner.

## English

**Summary**

Automate clicks, timed sequences and mouse macros on the current page. Free, private and fully local.

**Description**

Choose a point, follow the pointer or select a visible HTML element. Set the interval in milliseconds or clicks per second, add a start delay, and stop after a count, a duration or whenever you choose.

Build a sequence with multiple targets, repeats and waits. Record eligible mouse clicks with the visible recorder and edit their timing before playback. Use browser shortcuts or the page controls to pause, resume or stop. Save profiles locally and transfer them as JSON.

OpenClick sends synthetic browser events. A page may ignore them. You can request a 1 ms interval. Actual timing depends on the page and browser. Playback pauses in hidden tabs by default. For one fixed point, confirm Across tabs to continue and stop it from another tab. The browser may slow or suspend delivery. Only use automation where you have permission. No ads, tracking, paid features or account.

## Español

**Resumen**

Automatiza clics, secuencias y macros de ratón en la página actual. Gratis, privado y totalmente local.

**Descripción**

Elige un punto, sigue el cursor o selecciona un elemento HTML visible. Configura milisegundos o clics por segundo, añade un retraso inicial y detén la ejecución por cantidad, duración o cuando quieras.

Combina varios objetivos, repeticiones y esperas. Graba los clics admitidos con el indicador visible y edita los tiempos antes de reproducirlos. Puedes pausar, reanudar y detener desde la página o con los atajos del navegador. Guarda los perfiles en tu dispositivo y transfiérelos mediante JSON.

OpenClick envía eventos sintéticos que la página puede ignorar. Configurar 1 ms de intervalo no garantiza 1.000 clics por segundo. Por defecto, la ejecución se pausa al ocultar la pestaña. Para un solo punto fijo, confirma Segundo plano y podrás detenerlo desde otra pestaña. El navegador puede reducir la velocidad o suspender los clics. Utilízalo solo donde tengas autorización. Sin anuncios, seguimiento, funciones de pago ni cuentas.

## Català

**Resum**

Automatitza clics, seqüències i macros de ratolí a la pàgina actual. Gratuït, privat i totalment local.

**Descripció**

Tria un punt, segueix el cursor o selecciona un element HTML visible. Configura mil·lisegons o clics per segon, afegeix un retard inicial i atura l’execució per nombre de clics, per durada o quan vulguis.

Combina diversos objectius, repeticions i esperes. Grava els clics admesos amb l’indicador visible i edita els temps abans de reproduir-los. Pots posar en pausa, reprendre i aturar des de la pàgina o amb les dreceres del navegador. Desa els perfils al dispositiu i transfereix-los en format JSON.

OpenClick envia esdeveniments sintètics que la pàgina pot ignorar. Configurar un interval d’1 ms no garanteix 1.000 clics per segon. Per defecte, l’execució es posa en pausa quan s’oculta la pestanya. Per a un sol punt fix, confirma Segon pla i podràs aturar-lo des d’una altra pestanya. El navegador pot reduir la velocitat o suspendre els clics. Utilitza’l només on tinguis autorització. Sense anuncis, seguiment, funcions de pagament ni comptes.

## Reviewer instructions

1. Examine the minimum permission set and compiled manifest. Rebuild using [SOURCE.md](../SOURCE.md) inside the separate source archive.
2. Run `node tests/browser/server.mjs` from the extracted source directory and open `http://127.0.0.1:4173/`. This is a local HTTP fixture with no third-party page or login.
3. Open the action, select a fixed point on A, choose 10 CPS and seven clicks, then start. Confirm the page receives seven clicks. Try indefinite operation, close the popup and stop via Escape on the page.
4. Add element B as a second target. Try A twice, a wait and B in Sequence. In Macros record A and B, save and replay. Replacing a bound node stops playback. A new document needs a separate review and start for saved element candidates.
5. Open Profiles and test a local JSON round trip. Inspect the Settings, shortcut list, language, theme, help and privacy controls. No remote service or account is required.

## Chrome Web Store

- Use the **Chromium ZIP** with the manifest at its root. The unpacked local copy is for testing. The store will process its own signed distribution.
- A [registered developer account](https://developer.chrome.com/docs/webstore/register), the registration fee where applicable and [two-step verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification) are owner tasks. Never assume that enrollment has occurred.
- Supply the single purpose above. For **activeTab**, state that the user grants temporary access to the chosen page to select targets and run actions. For **scripting**, explain the packaged, on-demand top-frame engine. For **storage**, explain local profiles, timing, preferences and the session-only identifiers for stopping a point from another tab. These are the only permissions. The commands key registers browser shortcuts.
- On the [privacy tab](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), explain local mouse and page interaction processing, local retention and explicit JSON export. No remote code executes. Complete the live disclosures and certifications consistently with the [user data policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) and the hosted privacy URL. Describe actual data use even though the developer receives nothing.
- [Image specifications](https://developer.chrome.com/docs/webstore/images) call for a 128 × 128 icon with transparent padding and at least one of up to five screenshots. Prefer 1280 × 800. The [icon](../public/icons/128.png) uses a 96 × 96 drawing with 16 px margins. Optional text-free [small](images/promo-440x280.png) and [marquee](images/promo-1400x560.png) tiles use the original mark. To reproduce them with librsvg run `node docs/tools/promo.mjs`. Review all imagery for browser-specific UI before upload.
- Check [package preparation](https://developer.chrome.com/docs/webstore/prepare), [publication steps](https://developer.chrome.com/docs/webstore/publish) and [program policies](https://developer.chrome.com/docs/webstore/program-policies/policies). Set contact information, language, distribution, audience and any applicable trader declarations with the owner. A submission can lead to publication. Keep the draft unpublished until authorized.

## Mozilla Add-ons

- The Firefox manifest uses `openclick@sirotter0.github.io`, minimum Firefox 142 and `data_collection_permissions.required = ["none"]`. New extensions have had to declare data practices since 3 November 2025 under [Firefox built-in consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/). The add-on sends no data to the developer or an external processor.
- Use the **unsigned Firefox XPI** for validation and signing submission only after authorization. Choose listed distribution or unlisted self-distribution deliberately. Both need Mozilla signing to work permanently in ordinary release Firefox and both can receive review. The temporary installation path is in [INSTALLATION.md](INSTALLATION.md).
- WXT bundles and minifies code. Supply the separate **source ZIP** with the lockfile, complete local build instructions and the specified Node and pnpm versions. Include the reviewer instructions and a clear statement about the absence of remote code. Rebuild and compare before upload. The source archive is well under the 200 MB review limit.
- Check Mozilla's [source submission instructions](https://extensionworkshop.com/documentation/publish/source-code-submission/), [signing and distribution](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/), [add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/) and [listing guidance](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/). Use an owner-approved contact, name and support URL, category, platform selection, license, privacy disclosures, localized descriptions and screenshots. No store availability of the display name or ID is asserted.

## Image captions

The [image directory](images/) contains captures from the installed extension and the local fixture. Choose a set for the corresponding browser. Chromium captures include the genuine Chrome for Testing banner at the top. Review it before submission or recapture in an authorized regular browser if appropriate. None of these images has been composited. The independent counters refresh at different rates. The recordings demonstrate local input only. Verify each screenshot in the dashboard's reduced preview.

| View      | English                                     | Español                                     | Català                                       |
| --------- | ------------------------------------------- | ------------------------------------------- | -------------------------------------------- |
| Clicker   | Set the rate and stop from the page         | Ajusta la velocidad y detén desde la página | Ajusta la velocitat i atura des de la pàgina |
| Sequence  | Repeat a target and wait between actions    | Repite un objetivo y añade esperas          | Repeteix un objectiu i afegeix esperes       |
| Recording | Record with Save and Cancel always in reach | Graba con Guardar y Cancelar a la vista     | Grava amb Desa i Cancel·la a la vista        |
| Macro     | Edit captured mouse actions                 | Edita los clics grabados                    | Edita els clics gravats                      |
| Theme     | Choose the language and theme               | Elige el idioma y el tema                   | Tria la llengua i el tema                    |
