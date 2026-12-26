# OpenClick para Windows: el panel del ratón y los clics con el cursor

Estado: el 26 de diciembre de 2026 elegiste este panel entre dos prototipos y pediste los clics con el cursor. La [versión en inglés](2026-12-26-mouse-panel-design.md) dice lo mismo y añade los detalles técnicos. Esto completa el [primer diseño](2026-12-25-desktop-app-design.es.md).

## Lo que has pedido

- Un panel con botones y dibujos que representen cada función, en vez de texto. Entre los dos prototipos, elegiste el del ratón.
- Que el autoclicker también pueda hacer clic donde esté el cursor, y que se active y desactive con una combinación de teclas.

## El panel

El dibujo es el mando:

- **El ratón** elige el clic: botón izquierdo, derecho, rueda o «×2» para el doble clic. En su cuerpo ves la velocidad.
- **El cable** llega hasta la ventana que recibe los clics. Si aún no has elegido ninguna, cuelga suelto. Con el cursor, acaba en una flecha grande.
- **Dos interruptores pequeños:** uno cambia entre clic y secuencia, y el otro entre un sitio fijo y el cursor.
- **La tortuga y la liebre** cambian la velocidad.
- **Tres botones redondos** con su palabra debajo: probar, iniciar y límite. En marcha son pausar, detener y detalles. Detener queda siempre donde estaba Iniciar.
- **El color de toda la ventana es el estado:** azul mientras hace clic, amarillo si espera o está en pausa.

## Clics con el cursor

Son clics de verdad del ratón, así que llegan también a juegos que ignoran los clics a distancia. A cambio, la ventana que tienes debajo pasa delante, como con cualquier clic tuyo, y no puedes trabajar en otra a la vez. Para dejarlo solo sigue estando el otro modo.

### Activar y desactivar

- **Ctrl + Mayús + F7** lo activa y lo desactiva desde cualquier programa. Lo puedes cambiar.
- **Ctrl + Mayús + F8** sigue siendo solo para detener.
- Cada vez que lo activas empieza de cero, con su límite si has puesto uno.
- También puedes pulsar Iniciar en el panel. Entonces espera a que lleves el cursor a su sitio y lo dejes quieto un momento, para no hacer clic por el camino.
- En este modo, si cierras el panel, OpenClick se queda junto al reloj. Si no, la combinación no funcionaría. La primera vez te avisa, y se cierra con **Salir** en su icono.

### Lo que no hará

- **Nunca hace clic sobre OpenClick, la barra de tareas, el menú Inicio ni el escritorio.** Si llevas el cursor ahí, espera. Así siempre puedes pararlo también con el ratón.
- Si cierras el panel con el cursor encima, no hace clic en lo que aparezca debajo hasta que muevas el cursor. Podría ser cualquier cosa, por ejemplo el botón de cerrar el juego.
- No mueve tu cursor ni arrastra nada.
- Mientras mantienes pulsado un botón del ratón, no hace clic.
- Cuando pulsas Ctrl, Mayús, Alt o la tecla Windows, se detiene medio segundo, por si vas a usar un atajo. Si la mantienes pulsada para jugar, sigue haciendo clic.
- Si se bloquea la pantalla o Windows te pide permiso para algo, se queda en pausa hasta que lo reanudes.
- Si el programa se ejecuta como administrador, Windows no deja pasar los clics y OpenClick te lo dice.
- No esconde que son clics de un programa. Muchos juegos en línea los prohíben.

## Lo que has decidido tú

El panel del ratón, los dibujos y botones antes que el texto, los clics con el cursor como opción y una combinación para activarlos y desactivarlos.

## Lo que he decidido yo

Dime si cambiarías algo:

1. La combinación es Ctrl + Mayús + F7.
2. Con un sitio fijo, esa misma combinación inicia, pausa y reanuda.
3. Con el cursor, OpenClick se queda junto al reloj al cerrar el panel.
4. Las esperas: 0,3 segundos quieto antes de empezar y medio segundo al pulsar Ctrl o Mayús.
5. Con el cursor no hay botón de probar, porque el cursor está encima del panel. En su sitio hay uno para cambiar la combinación.
6. Cuando acaba por el límite no te llega un aviso, porque estás delante.

## Lo que no podré probar

Los juegos con motor propio, los juegos a pantalla completa, y las pantallas táctiles.
