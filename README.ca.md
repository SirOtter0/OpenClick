<p align="center"><img src="public/icons/128.png" width="104" height="104" alt=""></p>

# OpenClick

**Fast. Free. Open Source.**

[English](README.md) · [Español](README.es.md) · [Català](README.ca.md)

OpenClick és un autoclicker gratuït que funciona només al teu ordinador. Existeix com a extensió del navegador i com a programa per al Windows. Totes les funcions estan disponibles sense comptes, anuncis, analítica ni subscripcions.

|                      | [Extensió del navegador](#installa-lextensió-i-prova-set-clics)   | [OpenClick per al Windows](#openclick-per-al-windows)                         |
| -------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Fa clic a**        | La pàgina web que tens oberta                                     | Un joc del navegador, un joc de Steam o un altre programa                     |
| **Mentrestant**      | Mires aquesta pàgina o deixes un punt en marxa a la seva pestanya | Treballes en altres finestres, amb el ratolí i el teclat lliures              |
| **A més**            | Segueix el cursor i grava macros                                  | S’atura des de qualsevol programa amb una drecera o la icona vora el rellotge |
| **Versió i sistema** | 1.2.0 per al Chromium i el Firefox d’escriptori                   | 0.1.0 per al Windows 11 i 10                                                  |

Tots dos combinen clics i esperes en seqüències, desen perfils i parlen català, castellà i anglès. Els fitxers són a les [versions publicades](https://github.com/SirOtter0/OpenClick/releases), o els pots [compilar](#compilació). L’OpenClick no és a cap botiga. Per instal·lar l’extensió de manera permanent a les versions habituals del Firefox cal la signatura de Mozilla.

## OpenClick per al Windows

Deixa’l fent clic en un programa mentre fas altres coses. La finestra que rep els clics pot ser darrere d’altres.

![El tauler de l’OpenClick per al Windows mentre fa clic al joc de les proves](docs/images/windows-running-ca.png)

1. Baixa `OpenClick-0.1.0-windows-x64-setup.exe` i obre’l. No està signat, i per això el Windows pot mostrar un avís. [Comprova el fitxer](docs/desktop/USER_GUIDE.md#install) i prem **Més informació → Executa de totes maneres**. Si el bloqueja l’antivirus, no el desactivis i explica-ho en una [incidència](https://github.com/SirOtter0/OpenClick/issues).
2. Obre el joc en una finestra pròpia. A l’OpenClick prem **Tria on** i fes clic al botó del joc. **Prova** envia un sol clic.
3. Prem **Inicia**, tanca el tauler i continua amb la teva feina. El tauler diu si pots tapar o minimitzar el joc.
4. Atura’l amb **Ctrl + Maj + F8** des de qualsevol programa, amb la icona vora el rellotge o al tauler.

La primera vegada que premis **Inicia** després de tancar l’OpenClick o el joc, t’ensenya el botó marcat i et pregunta si és aquest. A l’Edge deixa sempre a la vista una part del joc, perquè l’Edge adorm les pàgines que ningú no veu.

També pot fer clic **on sigui el cursor**, en qualsevol programa. Canvia l’interruptor que hi ha sota la finestra dibuixada, i **Ctrl + Maj + F7** activa i desactiva els clics.

No necessita permisos d’administrador, no es connecta a internet i mai no comença sol. S’ha [provat en màquines amb Windows](docs/desktop/TEST_REPORT.md) amb Chrome, Edge, Firefox, Electron, Windows Forms i WPF. Els jocs que llegeixen el ratolí de debò no reaccionen als clics en un lloc fix, i molts jocs en línia prohibeixen els autoclickers. La [guia d’ús](docs/desktop/USER_GUIDE.md), en anglès, explica la resta.

## Instal·la l’extensió i prova set clics

L’extensió del navegador pot fer clic en un punt o en un element, seguir el cursor o repetir una seqüència. També grava clics del ratolí, que pots editar i desar en perfils.

![OpenClick en català amb el tema clar a la pàgina de proves](docs/images/firefox-light-ca.png)

1. **Chromium** — descomprimeix `OpenClick-1.2.0-chromium.zip`. Obre `chrome://extensions/`, activa el mode de desenvolupador, tria l’opció per carregar una extensió descomprimida i selecciona la carpeta que conté manifest.json.
2. **Firefox** — obre `about:debugging#/runtime/this-firefox`, tria l’opció per carregar un complement temporal i selecciona `OpenClick-1.2.0-firefox-unsigned.xpi`. La instal·lació temporal acaba quan reinicies el navegador.
3. En una pàgina que controlis, obre la icona blava i selecciona **Tria → Punt fix**. Fes clic al punt que vulguis. Torna a obrir l’extensió, selecciona **10 CPS → Nombre de clics → 7** i prem **Inicia**.
4. Si vols aturar l’execució abans, prem **Esc** amb el focus a la pàgina o fes servir **Atura** a la barra flotant o al tauler. Tancar el tauler manté l’execució. Amb l’inici habitual, amagar la pestanya posa l’execució en pausa fins que la reprenguis.

### Continuar fent clic quan canvies de pestanya

A **Clics**, deixa un sol **Punt fix** i prem **Segon pla → Inicia**. Canvia de pestanya. Obre l’OpenClick a la nova pestanya per veure el comptador de l’original o prem **Atura**. La drecera predeterminada per aturar és **Ctrl+Maj+8** al Firefox i **Alt+Maj+S** al Chromium.

L’opció només s’aplica a aquesta execució. Si un altre element ocupa el punt, tornes a carregar la pàgina o navegues a una altra adreça, l’execució s’atura. El navegador pot reduir la velocitat o suspendre la pestanya. Abans d’actualitzar, desa els perfils que necessitis amb **Perfils → Exporta JSON**.

**Si necessites més velocitat**, col·loca dues finestres del Firefox l’una al costat de l’altra abans de triar el punt. Deixa la pàgina original visible i canvia de pestanya a la segona finestra. En una [prova amb el Firefox 162](docs/evidence/1.1.0/window-firefox.txt) es van mantenir 10 CPS amb 10 de sol·licitats. El resultat depèn de l’equip i de la pàgina.

Consulta la [guia d’instal·lació](docs/INSTALLATION.md) per verificar els fitxers. Amb el codi font extret, executa `node tests/browser/server.mjs` per obrir el [laboratori local](http://127.0.0.1:4173/). Prova els objectius A i B abans de fer servir altres pàgines.

Per provar una seqüència en aquest laboratori, posa els comptadors a zero. Obre **Perfils → Importa JSON** i tria [el perfil d’exemple](docs/examples/Lab-AAB.json) a la pestanya nova. Revisa la configuració, prem **Importa i selecciona** i tanca aquesta pestanya. Torna a obrir l’OpenClick al laboratori. Prem **Inicia** i confirma només si els marcadors assenyalen A i B. Torna a prémer **Inicia**. La seqüència s’atura després de quatre esdeveniments a A i dos a B.

## Funcions de l’extensió

| Àrea          | Què pots fer                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Clics         | Configurar CPS o mil·lisegons, retard inicial, quantitat, durada o execució indefinida. Triar el clic esquerre, dret, central o doble. |
| Objectius     | Fixar coordenades del document, seguir el cursor o triar un element. Canviar l’ordre i els intervals per objectiu.                     |
| Seqüència     | Afegir clics i esperes, editar passos, canviar-ne l’ordre i configurar repeticions o cicles indefinits.                                |
| Macros        | Gravar amb l’indicador visible, desar o cancel·lar i editar accions i intervals.                                                       |
| Perfils       | Crear, activar, duplicar, canviar el nom, restablir, eliminar, importar i exportar en JSON.                                            |
| Estadístiques | Consultar la velocitat demanada i efectiva, accions, esdeveniments enviats, temps, desviació, pas i progrés.                           |
| Interfície    | Fer servir l’anglès, el castellà o el català, triar el tema automàtic, clar o fosc i configurar les dreceres del navegador.            |

## Dreceres inicials

| Acció                               | Chromium   | Firefox    |
| ----------------------------------- | ---------- | ---------- |
| Obrir el tauler                     | Alt+Maj+O  | Alt+Maj+O  |
| Iniciar, posar en pausa o reprendre | Alt+Maj+K  | Alt+Maj+A  |
| Aturar o cancel·lar                 | Alt+Maj+S  | Ctrl+Maj+8 |
| Triar un objectiu                   | Ctrl+Maj+7 | Ctrl+Maj+7 |

Consulta les assignacions reals a **Ajustos → Dreceres de teclat**. El navegador, el sistema operatiu o una altra extensió poden reservar alguna combinació. Les dreceres funcionen dins del navegador.

**Fes-ho servir només on tinguis autorització.** Els esdeveniments són sintètics. Una pàgina pot ignorar-los o executar accions reals quan els rep. Si canvia la disposició de la pàgina, un punt fix pot coincidir amb un altre control. Si es perd la referència a un element desat, revisa els marcadors, confirma’ls i torna a prémer Inicia. Hi ha restriccions a les pàgines internes i als marcs.

L’interval mínim és d’1 ms. Demanar 1.000 CPS no garanteix que la pàgina els rebi. Consulta els [resultats mesurats](docs/PERFORMANCE.md). Les [proves d’instal·lació al Linux](docs/TEST_REPORT.md) d’aquesta versió cobreixen Chrome for Testing 120 i 160 i Firefox 142 i 162. Les mesures de rendiment corresponen a la versió 1.0.0. Queda pendent la comprovació nativa al Windows i al macOS.

## Compilació

Empra Node.js 24.22.3 i pnpm 11.25.0 a l’arrel del projecte.

```sh
pnpm install --frozen-lockfile
pnpm audit
pnpm verify
pnpm package
```

La [pàgina del programa per al Windows](desktop/README.md), en anglès, explica com es compila. La resta és sobre l’extensió.

Les carpetes per carregar l’extensió són `.output/chrome-mv3/` i `.output/firefox-mv3/`. Els paquets, l’inventari i les sumes de verificació es generen a `dist/`. Els únics permisos són activeTab, scripting i storage. OpenClick desa els perfils al dispositiu i no envia dades al desenvolupador.

## Dubtes, errors i contribucions

Obre una [incidència](https://github.com/SirOtter0/OpenClick/issues) si trobes un error o tens una idea. No hi incloguis dades personals ni pàgines privades. Els problemes de seguretat es comuniquen [en privat](SECURITY.md). Abans d’enviar canvis, consulta la [guia per contribuir](CONTRIBUTING.md) i el [codi de conducta](CODE_OF_CONDUCT.md), tots dos en anglès.

**OpenClick per al Windows:** [guia d’ús](docs/desktop/USER_GUIDE.md) · [proves](docs/desktop/TEST_REPORT.md) · [canvis](desktop/CHANGELOG.md) · [codi](desktop/README.md)

[Guia d’ús](docs/USER_GUIDE.md) · [Privadesa](PRIVACY.md) · [Limitacions](docs/KNOWN_ISSUES.md) · [Proves](docs/TEST_REPORT.md) · [Matriu de verificació en castellà](docs/MATRIZ.es.md) · [Seguretat](SECURITY.md) · [Contribucions](CONTRIBUTING.md) · [Llicència MIT](LICENSE)

La documentació tècnica principal està en anglès.
