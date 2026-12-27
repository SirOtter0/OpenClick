# Publicar OpenClick en la tienda de Microsoft

Esta guía es para el dueño del proyecto. El paquete, los textos y las capturas están hechos. Lo que sigue solo puedes hacerlo tú, porque hace falta tu cuenta y tu identidad. [Los textos y los datos técnicos](STORE.md) están en otro documento.

**Consejo:** la primera vez, publícalo solo para ti. Microsoft lo revisa y lo firma, tú lo instalas en tu PC y compruebas que el Control inteligente de aplicaciones lo acepta y que funciona en tu juego. Después lo abres a todo el mundo. Al revés no se puede: lo que ya es público no vuelve a ser privado.

## 1. Crear la cuenta y reservar el nombre

1. Entra en [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com) con tu cuenta personal de Microsoft y elige **desarrollador individual**. Es gratis y es para quien no publica por trabajo o negocio, como este proyecto. Si te piden pagar, para y pregunta.
2. Verifica tu identidad como te indiquen. Puede tardar varios días.
3. **El nombre de editor lo ve todo el mundo.** Si no quieres que sea el tuyo, escribe `SirOtter0`.
4. En el [Centro de partners](https://partner.microsoft.com/dashboard) abre **Aplicaciones y juegos → Nuevo producto → Aplicación MSIX o PWA** y reserva **OpenClick**. Si está ocupado, prueba con **OpenClick Autoclicker**. Tienes tres meses para usarlo.

## 2. Dar los tres datos al paquete

En el producto abre **Administración de productos → Identidad del producto** y copia estos tres valores:

- `Package/Identity/Name`
- `Package/Identity/Publisher`, que empieza por `CN=`
- `Package/Properties/PublisherDisplayName`

Pégaselos a Claude junto con el nombre que has reservado. No son secretos: quedan a la vista en cualquier aplicación de la tienda. Claude los pone en el proyecto y prepara el paquete definitivo. Con los datos de ahora, que son de relleno, la tienda lo rechazaría.

Microsoft exige una política de privacidad en una dirección fija. La del proyecto está en la rama `main`, así que el apartado sobre Windows tiene que estar allí antes de enviar nada. Díselo a Claude cuando le des los datos.

## 3. Rellenar el envío

Pulsa **Iniciar envío**. Las respuestas para cada página están en la tabla [Answers for Partner Center](STORE.md#answers-for-partner-center). Lo que más importa:

1. **Precios y disponibilidad:** gratis, en todos los mercados. En visibilidad elige **Audiencia privada** y crea un grupo con el correo de la cuenta de Microsoft que usas en tu PC.
2. **Propiedades:** la categoría, las direcciones de soporte y privacidad, y la respuesta sobre los datos personales.
3. **Clasificación por edades:** es una utilidad. Responde que no a todo lo que no tiene.
4. **Paquetes:** sube el archivo `OpenClick-…-store-x64.msix` definitivo.
5. **Descripciones de la tienda:** añade inglés, español y catalán, y copia los [textos](STORE.md#texts) y las [capturas](STORE.md#pictures) de cada idioma.
6. **Opciones de envío:** copia los dos textos en inglés, el que explica `runFullTrust` y las notas para quien lo revise.

Al final pulsa **Enviar a la tienda**. Microsoft responde por correo. Si lo rechaza, pégale a Claude lo que diga.

## 4. Probarlo en tu PC

1. Cuando esté aprobado, abre el enlace para la audiencia privada, que está en **Identidad del producto**, con la misma cuenta de Microsoft. Instálalo.
2. Si el Control inteligente de aplicaciones lo bloquea, no lo desactives. Apunta lo que dice y cuéntaselo a Claude.
3. Abre Cookie Clicker, sigue la [guía](USER_GUIDE.md#leave-it-on-a-game) y compara los clics que cuenta el juego con los que dice el panel. Déjalo una hora mientras haces otras cosas.

## 5. Abrirlo a todo el mundo

Si todo ha ido bien, haz otro envío y cambia solo la visibilidad a **Audiencia pública**.
