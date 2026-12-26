# OpenClick para Windows: diseño

Estado: aprobado por ti el 25 de diciembre de 2026. **Corrección del 26 de diciembre:** Edge también duerme la página cuando otras ventanas la tapan del todo, así que en Edge tiene que quedar a la vista una parte del juego. Si no, OpenClick espera y te avisa. Ese mismo día elegiste otro panel y pediste los clics con el cursor: lo cuenta [este otro documento](2026-12-26-mouse-panel-design.es.md). El [plan de trabajo](../plans/2026-12-25-desktop-app.md), en inglés, dice cómo se construye. La [versión en inglés](2026-12-25-desktop-app-design.md) dice lo mismo y añade los detalles técnicos.

## Para qué es

Pediste un autoclicker «que puedas dejar en una app mientras haces otras cosas»: un programa de Windows, no otra extensión, que sirva también para juegos como Cookie Clicker.

Estará bien hecho cuando lo dejes toda una tarde en el juego, trabajes en otras ventanas y solo te acuerdes de él al mirar el contador.

## Cómo se usa

### 1. Elegir

![Un marco azul señala el botón elegido y una etiqueta dice de qué programa es](2026-12-25-desktop-app/choose.webp)

Pulsas **Elegir** y el panel se esconde. Un marco señala lo que se va a pulsar y una etiqueta dice de qué programa es. Haces clic para elegirlo, y ese clic no llega al juego. También puedes hacerlo con el teclado: flechas para mover, Intro para elegir y Esc para cancelar.

### 2. Probar e iniciar

![El panel con un botón elegido, listo para empezar](2026-12-25-desktop-app/panel.webp)

Es el panel de la extensión, con dos novedades:

- Una línea te dice qué puedes hacer con la ventana: «Puedes tapar o minimizar la ventana» o «Deja a la vista parte de la ventana».
- **Probar** hace un solo clic para que veas si el programa responde. Si no pasa nada, te ofrece probar de otra manera. Si ninguna sirve, te lo dice claramente.

### 3. Dejarlo y pararlo

![El juego queda detrás de tu trabajo y el icono junto al reloj permite detenerlo](2026-12-25-desktop-app/running.webp)

Cierras el panel y queda un icono junto al reloj. El menú tendrá el aspecto normal de Windows. Puedes pararlo de cuatro maneras: desde el panel, desde el icono, con **Ctrl + Mayús + F8** en cualquier programa o abriendo OpenClick otra vez.

Si cierras el panel sin nada en marcha, el programa se cierra del todo. Si la sesión termina con el panel cerrado, el icono se queda para que veas cómo acabó.

## Qué puedes hacer mientras trabaja

Lo he medido en máquinas con Windows y una página que imita a Cookie Clicker. Los clics siguen llegando si:

- usas el ratón y escribes en otro programa
- trabajas en otra pestaña del mismo navegador, con el juego escondido en la suya
- tapas o minimizas la ventana, o la dejas en otro escritorio
- bloqueas el PC

Y aguanta: en siete sesiones de 20 minutos, con la ventana tapada o minimizada, llegaron los 12.000 clics de cada una. También llegaron todos con el juego 20 minutos en una pestaña escondida de Chrome y de Firefox.

**Edge es la excepción.** A los 15 minutos duerme las páginas que nadie ve, y los clics se acumulan sin contar. Puedes tapar su ventana, pero si la minimizas, cambias de pestaña o de escritorio, o bloqueas el PC, OpenClick espera y te avisa. En Chrome y Firefox no pasa, y tampoco en Electron, que es lo que usa la versión de Steam.

Lo de arriba vale para los botones de verdad. En un juego dibujado, sin botones que Windows reconozca, tendrás que dejar a la vista parte de la ventana. El panel te lo dirá antes de empezar.

Si quieres escribir en la propia página del juego, pausa antes: los clics te quitan el teclado de ahí.

## Cuándo espera y cuándo se para

- **Espera y sigue solo** si el juego se recarga, deja de contestar o esconde el botón, o si el navegador muestra otra página. Tras una recarga puede que tengas que enseñarle la ventana un momento.
- **Se pausa** si el PC entra en suspensión, hasta que lo reanudes. OpenClick no impide que se suspenda.
- **Se para** cuando llega al límite o cuando cierras el juego.
- Si se para, se pausa o espera más de diez segundos por su cuenta, te llega un aviso sin sonido con el motivo.
- Nunca empieza solo, ni al encender el PC ni después de un fallo.
- Los clics que no pudo hacer no los recupera de golpe.
- Si reinicias el juego o el PC, busca el mismo botón y te lo enseña para que lo confirmes antes de empezar.

## Qué tendrá la primera versión

- Velocidad de un clic al día a 100 por segundo.
- Clic izquierdo, derecho, central y doble. Con los tres últimos hay que dejar la ventana a la vista.
- Límite por número de clics o por tiempo, y retraso al empezar.
- Varios puntos en orden, secuencias con esperas y perfiles.
- Español, inglés y catalán, con tema claro y oscuro.

No tendrá macros grabadas, teclado, importar o exportar perfiles, actualizaciones automáticas, Mac ni Linux.

## Seguridad y privacidad

- No pide permisos de administrador, no se conecta a internet y no recoge datos.
- El panel lo dibuja WebView2, una pieza de Windows que envía a Microsoft los datos de diagnóstico que permita tu configuración, como en otros programas. Al cerrar el panel, esa pieza también se cierra. Windows 11 ya la trae. Si falta, el instalador la descarga de Microsoft.
- No escribe, no lee lo que hay en tus programas y no hace capturas.
- Guarda solo tus ajustes y qué botón elegiste. Nunca los títulos de las ventanas ni las direcciones de las páginas.
- No se esconde ni esquiva protecciones. Muchos juegos online prohíben los autoclickers, y la ayuda lo dirá.
- **Conviene que lo sepas:** para una página, estos clics son iguales que los tuyos. No es un truco, es como Windows entrega las pulsaciones de los lectores de pantalla.

## Lo que has decidido tú

Un programa de Windows para dejarlo en una app mientras haces otras cosas, válido para juegos como Cookie Clicker. El panel de OpenClick con un motor propio. Elegir, probar, empezar y parar, con varios puntos, esperas, perfiles y tres idiomas.

## Lo que he decidido yo

Dime si cambiarías algo:

1. El código va en este mismo repositorio, en su propia carpeta y con su propia versión. La extensión no cambia.
2. OpenClick elige la manera de hacer clic y te dice qué puedes hacer con la ventana.
3. Si el juego se recarga, espera y sigue en vez de pararse. En Edge también espera mientras nadie ve la página.
4. Tras la suspensión se queda en pausa hasta que lo reanudes, y tras un reinicio te pide que confirmes el botón.
5. El máximo son 100 clics por segundo. A partir de 40 avisa de que algunos juegos no los cuentan.
6. El atajo para parar es Ctrl + Mayús + F8, y se puede cambiar.
7. Al cerrar el panel sin nada en marcha, el programa se cierra.
8. Los perfiles de la extensión no sirven aquí, porque apuntan a partes de páginas web.
9. Por ahora no irá firmado ni se actualizará solo. Windows mostrará un aviso al instalarlo, y firmarlo es decisión tuya.
10. Funcionará en Windows 11 y Windows 10 de 64 bits.

## Lo que todavía no sé

- **Si Cookie Clicker responde de verdad.** Lo dirá el probador en tu PC. Si no responde, lo hablamos antes de construir nada.
- **Qué hará tu antivirus** con un autoclicker nuevo y sin firma.
- **Chrome cuando el PC ahorra energía.** Entonces puede dormir una pestaña que no miras, y no lo he medido. Será mejor dejar el juego en su propia ventana.
- **Otros juegos.** Los que tienen motor propio suelen mirar el ratón de verdad, y algunos no funcionarán nunca.

## Qué viene después

1. Con tu visto bueno escribo el plan de trabajo, paso a paso.
2. Primero hago el motor y los clics, con pruebas en Windows.
3. Luego te paso una primera versión con elegir, probar, empezar y parar, para que la uses.
4. Después llegan los varios puntos, las secuencias, los perfiles y el instalador.

Fusionarlo en `main`, publicarlo y firmarlo lo decides tú cuando llegue el momento.
