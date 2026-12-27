# Publicar OpenClick en la tienda de Microsoft

Esta guía es para el dueño del proyecto. El paquete, los textos y las capturas están hechos. Lo que sigue solo puedes hacerlo tú, porque hace falta tu cuenta y tu identidad. [Los textos y los datos técnicos](STORE.md) están en otro documento.

**Consejo:** la primera vez, publícalo solo para ti. Microsoft lo revisa y lo firma, tú lo instalas en tu PC y compruebas que el Control inteligente de aplicaciones lo acepta y que funciona en tu juego. Después lo abres a todo el mundo. Al revés no se puede: lo que ya es público no vuelve a ser privado.

## 1. Crear la cuenta y reservar el nombre

1. Entra en [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com) con tu cuenta personal de Microsoft y elige **desarrollador individual**. Es gratis y es para quien no publica por trabajo o negocio, como este proyecto. Si te piden pagar, para y pregunta.
2. Verifica tu identidad como te indiquen. Puede tardar varios días.
3. **El nombre de editor lo ve todo el mundo.** Si no quieres que sea el tuyo, escribe `SirOtter0`.
4. En el [Centro de partners](https://partner.microsoft.com/dashboard) abre **Aplicaciones y juegos → Nuevo producto → Aplicación MSIX o PWA** y reserva **OpenClick**. Si está ocupado, prueba con **OpenClick Autoclicker**. Tienes tres meses para usarlo.

## 2. Descargar el paquete

El paquete ya lleva los datos de **Identidad del producto**: `SirOtter.OpenClick`, publicado por `SirOtter`. No son secretos: quedan a la vista en cualquier aplicación de la tienda. Si algún día cambian, díselo a Claude, porque la tienda rechaza un paquete con otros.

1. Inicia sesión en GitHub y abre la [lista de pruebas de Windows](https://github.com/SirOtter0/OpenClick/actions/workflows/desktop.yml). Entra en la última que tenga la marca verde. Claude te da el enlace directo.
2. Baja hasta **Artifacts** y descarga **store**. Es un archivo `.zip`.
3. Descomprímelo. Dentro está `OpenClick-0.1.0-store-x64.msix`. No hace falta abrirlo: solo hay que subirlo.

La política de privacidad que pide Microsoft ya está en la rama `main`, con el apartado sobre Windows.

## 3. Rellenar el envío

Pulsa **Iniciar envío**. Las respuestas para cada página están en la tabla [Answers for Partner Center](STORE.md#answers-for-partner-center). Lo que más importa:

1. **Precios y disponibilidad:** gratis, en todos los mercados. En visibilidad elige **Audiencia privada** y crea un grupo con el correo de la cuenta de Microsoft que usas en tu PC.
2. **Propiedades:** la categoría, las direcciones de soporte y privacidad, y la respuesta sobre los datos personales.
3. **Clasificación por edades:** es una utilidad. Responde que no a todo lo que no tiene.
4. **Paquetes:** sube el archivo `OpenClick-0.1.0-store-x64.msix`.
5. **Descripciones de la tienda:** añade inglés, español y catalán, y copia los [textos](STORE.md#texts) y las [capturas](STORE.md#pictures) de cada idioma.
6. **Opciones de envío:** copia los dos textos en inglés, el que explica `runFullTrust` y las notas para quien lo revise.

Al final pulsa **Enviar a la tienda**. Microsoft responde por correo. Si lo rechaza, pégale a Claude lo que diga.

## 4. Probarlo en tu PC

1. Cuando esté aprobado, abre el enlace para la audiencia privada, que está en **Identidad del producto**, con la misma cuenta de Microsoft. Instálalo.
2. Si el Control inteligente de aplicaciones lo bloquea, no lo desactives. Apunta lo que dice y cuéntaselo a Claude.
3. Abre Cookie Clicker, sigue la [guía](USER_GUIDE.md#leave-it-on-a-game) y compara los clics que cuenta el juego con los que dice el panel. Déjalo una hora mientras haces otras cosas.

## 5. Abrirlo a todo el mundo

Si todo ha ido bien, haz otro envío y cambia solo la visibilidad a **Audiencia pública**.
