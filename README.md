# Pinck Nails

Aplicación PWA de agenda y gestión para manicuría. Está pensada para iPhone y guarda la información localmente mediante IndexedDB.

## Archivos
- `index.html`: estructura de la aplicación.
- `styles.css`: diseño responsive.
- `app.js`: agenda, clientas, finanzas, horarios y respaldos.
- `manifest.json`: configuración de instalación PWA.
- `sw.js`: caché offline.
- `icon.svg`: icono de Pinck Nails.

## Publicar gratis en GitHub Pages
1. Crea una cuenta gratuita en https://github.com si no tienes una.
2. Crea un repositorio público llamado `pinck-nails`.
3. Sube todos los archivos de esta carpeta a la raíz del repositorio.
4. En el repositorio entra a **Settings → Pages**.
5. En **Build and deployment**, elige **Deploy from a branch**.
6. Selecciona la rama `main`, carpeta `/ (root)` y guarda.
7. Espera a que GitHub Pages publique la dirección HTTPS.

## Instalar en iPhone
1. Abre la dirección publicada usando Safari.
2. Pulsa el botón Compartir.
3. Selecciona **Añadir a pantalla de inicio**.
4. Confirma el nombre **Pinck Nails** y pulsa Añadir.

La primera visita requiere Internet para cargar y almacenar los archivos de la app. Después, el service worker conserva la interfaz para uso offline.

## Copias de seguridad
En Configuración → Datos y copias de seguridad → Exportar respaldo. Se descarga un archivo JSON. Guárdalo en Archivos/iCloud Drive o en otro lugar seguro. Para recuperar los datos, usa Restaurar respaldo y selecciona el JSON.

## Almacenamiento y privacidad
Los datos de citas/clientas se guardan en IndexedDB del navegador del dispositivo. No se envían a un servidor. La app no sincroniza automáticamente entre dispositivos. Si borras los datos del sitio, cambias de navegador o pierdes el dispositivo sin respaldo, puedes perder la información.

## Cálculos
Solo las citas con estado `Realizada` se contabilizan en las estadísticas:
- Comisión jefa = precio × 0,35.
- Ganancia manicurista = precio × 0,65.
El saldo de una cita es precio menos abono.

## WhatsApp
Se utiliza `https://wa.me/` y el sistema abre el chat con un mensaje preparado. No envía mensajes automáticamente; la usuaria revisa y pulsa Enviar en WhatsApp.

## Límites conocidos
- Las notificaciones push programadas no están incluidas: iOS no permite garantizar recordatorios locales desde una PWA sin infraestructura adicional.
- El selector de fecha usa controles nativos del navegador/iOS.
- Para evitar pérdida de datos, exporta respaldos periódicos.
- El diseño usa Google Fonts como mejora visual; si no hay conexión, se usa una tipografía de sistema.
