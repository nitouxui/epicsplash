# Epic Splash

Sitio comunitario de Pokémon TCG para publicar torneos, consultar el manual, construir barajas e imprimir proxies. El código se sirve directamente desde `public/`.

## Vista local

Ejecuta `python3 -m http.server 8000 --directory public` y abre [localhost:8000](http://localhost:8000). El deckbuilder necesita Internet para cargar TCGdex. Las pruebas de composición se ejecutan con `node --test` (Node.js 22).

## Configurar Firebase y GitHub

1. Crea o selecciona un proyecto Firebase, registra una aplicación web, activa Firestore en modo producción y habilita Google en Authentication. Copia el objeto de configuración pública de la app a `public/firebase-config.mjs`.
2. Autoriza `epicsplash.cl` en Authentication → Settings → Authorized domains. Autoriza `localhost` si probarás el inicio de sesión localmente.
3. Sube el proyecto a un repositorio de GitHub con rama `main`. En Settings → Secrets and variables → Actions, configura la variable `FIREBASE_PROJECT_ID` y el secreto `FIREBASE_SERVICE_ACCOUNT` con el JSON de una cuenta de servicio autorizada para desplegar Hosting y reglas de Firestore. El flujo ejecuta las pruebas y despliega al actualizar `main` o al iniciarlo manualmente.
4. En Firebase Hosting, añade `epicsplash.cl` como dominio personalizado. Aplica en el proveedor del dominio los registros DNS que Firebase muestre y espera que Hosting confirme el dominio y su certificado.
5. Entra con Google en la sección Administración y copia tu UID. En la consola de Firestore crea la colección `roles` y un documento cuyo ID sea ese UID, con el campo de texto `role` igual a `superadmin`. Desde el sitio puedes conceder y revocar acceso de editor a otros UID.

Los visitantes ven las barajas y próximos torneos publicados. Cada editor gestiona sus propias publicaciones. Las reglas de Firestore validan identidad, propiedad y estructura, y el deckbuilder valida la composición al publicar desde la interfaz.

Los torneos usan el huso de Santiago de Chile. Si el cambio de hora duplica una hora local, se usa la primera ocurrencia. La descarga genera un PDF A4 con hasta 9 proxies por página, a 63 × 88 mm. Al imprimir el PDF, selecciona escala 100 %.

## Catálogo

La lista base en `public/legality.json` sigue el [manual oficial en inglés](https://docs.google.com/document/d/1_YZU3WVeESPZ1tR4r9uVvFLpKcaJWBiU3GxJvIC-gtU/edit), cuya actualización del 3 de agosto de 2026 incorpora el límite compartido de Yell Horn y Dark Bell. Las cartas sin asteriscos siguen el máximo estándar de cuatro. Las imágenes y nombres se consultan en [TCGdex](https://tcgdex.dev/). Para algunas impresiones, el Deckbuilder usa como respaldo una imagen en español de [Limitless TCG](https://limitlesstcg.com/cards), verificada para la misma expansión y número. Si la imagen disponible está en inglés, se indica en la ficha y antes de imprimir. Si faltan imágenes en ambos idiomas, la impresión se detiene e indica las cartas afectadas.

## Galerías de la comunidad

- En `/admin`, abre **Galerías** y elige **Hall of Fame** o **Magikarp BREAK**. Se aceptan archivos JPG, PNG o WebP de hasta 12 MB. Los editores pueden modificar sus propios aportes. El superadministrador gestiona todos los aportes.
- En **Hall of Fame** se publica el nombre o alias, el torneo y la fecha de la victoria. Las fotos aparecen por fecha del torneo, de más reciente a más antigua.
- En **Galería BREAK** se publica el diseño completo, con título, artista y enlace opcional. El botón **Usar como token** lo lleva al Deckbuilder. Al imprimir se añade una sola copia fuera del límite de 60 cartas. La preferencia se guarda en el borrador y, si se publica la baraja, en el campo opcional `breakToken`. Si falta un arte seleccionado, el sitio avisa y ofrece el original de Unown.
- La [colección inicial](https://docs.google.com/document/d/1gwaqcWTXmzWyukswF5GtXmWqilwkpsuGNde45Sp2zf4/mobilebasic) incluye nueve obras con créditos en `public/break-art.mjs`. La plantilla Shiny se ofrece por separado. Estos archivos se sirven desde Hosting. Los aportes nuevos se gestionan en Firestore.
- Cada publicación guarda una miniatura de hasta 68 kB en `gallery/{id}` y la imagen para ampliar e imprimir en `gallery/{id}/images/full` (JPEG de hasta 1800 px y 900 kB). El navegador prepara las imágenes antes de subirlas. No se requiere habilitar Cloud Storage.

El flujo **Gallery rules** ejecuta pruebas en un emulador aislado y aplica los cambios de `firestore.rules` solo al actualizar ese archivo en `main`, si la versión activa coincide con la revisión anterior. Si encuentra cambios hechos desde la consola o faltan permisos de publicación, revisa las reglas activas y concilia las diferencias antes de desplegar. El flujo de Hosting sigue siendo independiente.
