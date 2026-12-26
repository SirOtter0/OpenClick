<p align="center"><img src="public/icons/128.png" width="104" height="104" alt=""></p>

# OpenClick

**Fast. Free. Open Source.**

[English](README.md) · [Español](README.es.md) · [Català](README.ca.md)

OpenClick es un autoclicker gratuito que funciona solo en tu ordenador. Existe como extensión del navegador y como programa para Windows. Todas las funciones están disponibles sin cuentas, publicidad, analítica ni suscripciones.

|                       | [Extensión del navegador](#instalar-y-probar-siete-clics) | [OpenClick para Windows](#openclick-para-windows)                          |
| --------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Hace clic en**      | La página web que tienes abierta                          | Un juego del navegador, un juego de Steam u otro programa                  |
| **Mientras tanto**    | Miras esa página o dejas un punto en marcha en su pestaña | Trabajas en otras ventanas, con el ratón y el teclado libres               |
| **Además**            | Sigue el cursor y graba macros                            | Se detiene desde cualquier programa con un atajo o el icono junto al reloj |
| **Versión y sistema** | 1.2.0 para Chromium y Firefox de escritorio               | 0.1.0 para Windows 11 y 10                                                 |

Los dos combinan clics y esperas en secuencias, guardan perfiles y hablan español, inglés y catalán. Los archivos están en las [versiones publicadas](https://github.com/SirOtter0/OpenClick/releases), o puedes [compilarlos](#compilar). OpenClick no está en ninguna tienda. Para la instalación permanente en las versiones normales de Firefox hace falta la firma de Mozilla.

## OpenClick para Windows

Déjalo haciendo clic en un programa mientras haces otras cosas. La ventana que recibe los clics puede estar detrás de otras.

![El panel de OpenClick para Windows mientras hace clic en el juego de las pruebas](docs/images/windows-running-es.png)

1. Descarga `OpenClick-0.1.0-windows-x64-setup.exe` y ábrelo. No está firmado, así que Windows puede mostrar un aviso. [Comprueba el archivo](docs/desktop/USER_GUIDE.md#install) y pulsa **Más información → Ejecutar de todas formas**. Si lo bloquea el antivirus, no lo desactives y cuéntalo en una [incidencia](https://github.com/SirOtter0/OpenClick/issues).
2. Abre el juego en una ventana propia. En OpenClick pulsa **Elegir dónde** y haz clic en el botón del juego. **Probar** envía un solo clic.
3. Pulsa **Iniciar**, cierra el panel y sigue con lo tuyo. El panel dice si puedes tapar o minimizar el juego.
4. Detenlo con **Ctrl + Mayús + F8** desde cualquier programa, con el icono junto al reloj o en el panel.

La primera vez que pulses **Iniciar** después de cerrar OpenClick o el juego, te enseña el botón marcado y te pregunta si es ese. En Edge deja siempre a la vista una parte del juego, porque Edge duerme las páginas que nadie ve.

También puede hacer clic **donde esté el cursor**, en cualquier programa. Cambia el interruptor que hay bajo la ventana dibujada, y **Ctrl + Mayús + F7** activa y desactiva los clics.

No necesita permisos de administrador, no se conecta a internet y nunca empieza solo. Se ha [probado en máquinas con Windows](docs/desktop/TEST_REPORT.md) con Chrome, Edge, Firefox, Electron, Windows Forms y WPF. Los juegos que leen el ratón de verdad no reaccionan a los clics en un sitio fijo, y muchos juegos en línea prohíben los autoclickers. La [guía de uso](docs/desktop/USER_GUIDE.md), en inglés, explica el resto.

## Instalar y probar siete clics

La extensión del navegador puede hacer clic en un punto o en un elemento, seguir el cursor o repetir una secuencia. También graba clics del ratón, que puedes editar y guardar en perfiles.

![OpenClick en español con el tema oscuro sobre la página de pruebas](docs/images/firefox-dark-es.png)

1. **Chromium** — descomprime `OpenClick-1.2.0-chromium.zip`. Abre `chrome://extensions/`, activa el modo de desarrollador, pulsa **Cargar descomprimida** y elige la carpeta que contiene manifest.json.
2. **Firefox** — abre `about:debugging#/runtime/this-firefox`, pulsa **Cargar complemento temporal…** y selecciona `OpenClick-1.2.0-firefox-unsigned.xpi`. La instalación temporal termina al reiniciar el navegador.
3. En una página que controles, abre el icono azul y elige **Elegir → Punto fijo**. Pulsa sobre el punto deseado. Vuelve a abrir la extensión, selecciona **10 CPS → N.º de clics → 7** y pulsa **Iniciar**.
4. Para detener antes, pulsa **Esc** con el foco en la página o usa **Detener** en la barra flotante o en el panel. Al cerrar el panel, la ejecución continúa. Con el inicio normal, al ocultar la pestaña se pausa hasta que la reanudes.

### Seguir haciendo clic al cambiar de pestaña

En **Clics**, deja un solo **Punto fijo** y pulsa **Segundo plano → Iniciar**. Cambia de pestaña. Abre OpenClick en la nueva pestaña para ver el contador de la original o pulsa **Detener**. El atajo predeterminado para detener es **Ctrl+Mayús+8** en Firefox y **Alt+Mayús+S** en Chromium.

<p><img src="docs/images/panel-background-es.png" width="290" alt="Activación. El botón Segundo plano aparece a la derecha de Iniciar."> <img src="docs/images/panel-confirm-es.png" width="290" alt="Confirmación de Firefox con el atajo para detener."></p>

![Control de la pestaña original con el botón Detener](docs/images/panel-remote-es.png)

La opción vale para esa ejecución. Si otro elemento ocupa el punto, recargas la página o navegas a otra dirección, la ejecución termina. El navegador puede reducir la velocidad o suspender la pestaña. Antes de actualizar, guarda los perfiles que necesites con **Perfiles → Exportar JSON**.

**Si necesitas más velocidad**, coloca dos ventanas de Firefox una al lado de la otra antes de elegir el punto. Deja visible la página original y cambia de pestaña en la segunda ventana. En una [prueba en Firefox 162](docs/evidence/1.1.0/window-firefox.txt) se mantuvieron 10 CPS con 10 solicitados. El resultado depende del equipo y de la página.

La [guía de instalación](docs/INSTALLATION.md) explica cómo verificar los archivos. Con el código fuente extraído, ejecuta `node tests/browser/server.mjs` para abrir el [laboratorio local](http://127.0.0.1:4173/). Prueba los objetivos A y B antes de usar otras páginas.

Para probar una secuencia en ese laboratorio, pon los contadores a cero. Abre **Perfiles → Importar JSON** y elige [el perfil de ejemplo](docs/examples/Lab-AAB.json) en la nueva pestaña. Revisa los ajustes, pulsa **Importar y seleccionar** y cierra esa pestaña. Abre OpenClick de nuevo en el laboratorio. Pulsa **Iniciar** y confirma solo si los marcadores señalan A y B. Pulsa **Iniciar** de nuevo. La secuencia se detiene después de cuatro eventos en A y dos en B.

## Funciones de la extensión

| Área         | Qué puedes hacer                                                                                                                          |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Clics        | Configurar CPS o milisegundos, retraso inicial, cantidad, duración o ejecución indefinida. Usar clic izquierdo, derecho, central o doble. |
| Objetivos    | Fijar coordenadas del documento, seguir el cursor o elegir un elemento. Reordenar y ajustar tiempos por objetivo.                         |
| Secuencia    | Añadir clics y esperas, editar pasos, cambiar el orden y elegir repeticiones o ciclos indefinidos.                                        |
| Macros       | Grabar con el indicador visible, guardar o cancelar y modificar acciones e intervalos.                                                    |
| Perfiles     | Crear, activar, duplicar, renombrar, restablecer, eliminar, importar y exportar JSON.                                                     |
| Estadísticas | Consultar la velocidad solicitada y efectiva, acciones, eventos enviados, tiempo, desviación, paso y progreso.                            |
| Interfaz     | Usar inglés, español o catalán, elegir tema automático, claro u oscuro y configurar atajos del navegador.                                 |

## Atajos iniciales

| Acción                     | Chromium     | Firefox      |
| -------------------------- | ------------ | ------------ |
| Abrir el panel             | Alt+Mayús+O  | Alt+Mayús+O  |
| Iniciar, pausar o reanudar | Alt+Mayús+K  | Alt+Mayús+A  |
| Detener o cancelar         | Alt+Mayús+S  | Ctrl+Mayús+8 |
| Elegir objetivo            | Ctrl+Mayús+7 | Ctrl+Mayús+7 |

Consulta las asignaciones reales en **Ajustes → Atajos de teclado**. El navegador, el sistema operativo u otra extensión pueden reservar una combinación. Los atajos funcionan dentro del navegador.

**Úsalo solo donde tengas autorización.** Los eventos son sintéticos. Una página puede ignorarlos o ejecutar acciones reales al recibirlos. Si cambia el diseño, un punto fijo puede coincidir con otro control. Cuando se pierde la referencia a un elemento guardado, revisa los marcadores, confirma y pulsa Iniciar de nuevo. Hay restricciones en páginas internas y marcos.

El intervalo mínimo es de 1 ms. Solicitar 1.000 CPS no garantiza recibirlos. Consulta los [resultados medidos](docs/PERFORMANCE.md). Las [pruebas de instalación en Linux](docs/TEST_REPORT.md) de esta versión cubren Chrome for Testing 120 y 160 y Firefox 142 y 162. Las mediciones de rendimiento corresponden a la versión 1.0.0. Queda pendiente la comprobación nativa en Windows y macOS.

## Compilar

Usa Node.js 24.22.3 y pnpm 11.25.0 en la raíz del proyecto.

```sh
pnpm install --frozen-lockfile
pnpm audit
pnpm verify
pnpm package
```

La [página del programa para Windows](desktop/README.md), en inglés, explica cómo se compila. El resto trata de la extensión.

Las carpetas de carga son `.output/chrome-mv3/` y `.output/firefox-mv3/`. Los paquetes, el inventario y los hashes se generan en `dist/`. Los únicos permisos son activeTab, scripting y storage. OpenClick guarda los perfiles en el dispositivo y no envía datos al desarrollador.

## Dudas, fallos y contribuciones

Abre una [incidencia](https://github.com/SirOtter0/OpenClick/issues) si encuentras un fallo o tienes una idea. No incluyas datos personales ni páginas privadas. Los problemas de seguridad se comunican [en privado](SECURITY.md). Antes de enviar cambios, consulta la [guía para contribuir](CONTRIBUTING.md) y el [código de conducta](CODE_OF_CONDUCT.md), ambos en inglés.

**OpenClick para Windows:** [guía de uso](docs/desktop/USER_GUIDE.md) · [pruebas](docs/desktop/TEST_REPORT.md) · [cambios](desktop/CHANGELOG.md) · [código](desktop/README.md)

[Guía de uso](docs/USER_GUIDE.md) · [Privacidad](PRIVACY.md) · [Limitaciones](docs/KNOWN_ISSUES.md) · [Pruebas](docs/TEST_REPORT.md) · [Matriz de verificación](docs/MATRIZ.es.md) · [Seguridad](SECURITY.md) · [Contribuir](CONTRIBUTING.md) · [Licencia MIT](LICENSE)

La documentación técnica principal está en inglés.
