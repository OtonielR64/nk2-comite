# NK2 — Comité de Ornato y Seguridad

Aplicación de recaudos (ingresos), gastos (salidas), abonos, mora e informes del comité del conjunto NK2.
Existen **dos versiones de la misma aplicación** que conviven. Antes de cambiar algo, confirmar a cuál se refiere el cambio.

| | Versión React (principal) | Versión HTML (GitHub Pages) |
|---|---|---|
| URL | https://nuevokennedy2.online/ | https://otonielr64.github.io/nk2-comite/login.html |
| Frontend | `nk2app/` (React 19 + Vite + Ant Design) | `*.html` en la raíz del repositorio |
| Backend | PHP + MySQL: `backend/api/index.php` | Google Apps Script sobre Google Sheets: `API_NK2.js` |
| Login | JWT, usuarios en tabla `usuarios` | Hoja de cálculo; token en `localStorage` (`nk2_api_token`) |

## Repositorios de GitHub (dos remotos)
- `origin` → `OtonielR64/nk2-comite`. Es el activo: su workflow publica el dominio y GitHub Pages sirve los `.html` de la raíz. Última actividad: diciembre de 2026.
- `dominio` → `OtonielR64/NK2dominio`. Rama **abandonada desde 2026-07-14**; divergió de `origin` el 2026-06-01 (revisado el 2026-12-04). `origin` tiene 69 commits propios desde entonces (junio a diciembre); `dominio` tiene 23 (1 jun a 14 jul).
  - **El sitio publicado corresponde a `origin`.** Comprobado: `/api/personal` existe en el servidor y `/api/usuarios` responde 404.
  - **No fusionar a ciegas:** una fusión de prueba da conflictos en 10 archivos (`index.php`, `App.jsx`, `AppLayout.jsx`, `ProtectedRoute.jsx`, `Consulta.jsx`, `Formulario.jsx`, `Login.jsx`, `MiCuenta.jsx`, `auth.js`, `index.css`).
  - **Solo existe en `dominio`** (nunca llegó a producción): bloqueo de formularios por usuario (`/locks`, tabla `form_locks`) y `ReciboModal.jsx`. La gestión de usuarios y el cambio de clave ya se portaron a `origin` el 2026-12-04.
  - **Ya resuelto de otra forma en `origin`:** mora por mes exacto, impresión térmica del recibo, reimpresión de recibos, validación de recibo duplicado.
  - Si se quiere recuperar algo de `dominio`, portarlo archivo por archivo sobre `origin`. No hacer push a `dominio` ni push forzado.

## Despliegue (versión React)
`.github/workflows/deploy.yml` se dispara con **cada push a `main` o `principal`** y publica en Hostinger por FTP:
1. `npm ci` + `npm run build` en `nk2app/` con `VITE_API_URL=https://nuevokennedy2.online/api`.
2. Genera `backend/api/config.php` con los secretos de GitHub (`DB_NAME`, `DB_USER`, `DB_PASS`, `JWT_SECRET`, `FTP_HOST`, `FTP_USER`, `FTP_PASS`). **Las credenciales no están en el código**: viven en GitHub → Settings → Secrets, y en el panel de Hostinger.
3. Sube `nk2app/dist/` a `/public_html/`, el bundle `activos/` con limpieza total, y `backend/api/` a `/public_html/api/`.

Un push a `main` equivale a publicar en producción. GitHub Pages (versión HTML) se actualiza con el mismo push.

### Notas de build que costaron caro
- `vite.config.js` usa `assetsDir: 'activos'` y `modulePreload.polyfill: false`.
- **Historia del problema de LiteSpeed:** en Hostinger, reglas del servidor (no del `.htaccess`) servían `index.html` en lugar de los archivos `.js`. La solución provisional fue pegar todo el JS y CSS dentro de `index.html` (build "inline"). Luego se pasó a archivos separados en `/activos/`, con subida de esa carpeta con limpieza total (`dangerous-clean-slate`) en el workflow.
- **Versión inline dañada (2026-12-03):** una versión con cache-busting (`?_nk2=`) pegaba el JS con `String.replace`; como el código contiene `$&`, se insertaron etiquetas `<script>` a mitad del código y el navegador mostraba el JavaScript como texto. Quedó resuelto el 2026-12-04: el sitio sirve `index.html` normal (≈458 bytes) y `/activos/index-*.js` con `application/javascript`.
- Si alguna vez se vuelve a inyectar código en HTML, usar `replace(patrón, () => código)` y escapar `</script`. Para comprobar el sitio sin abrir el navegador, descargar `https://nuevokennedy2.online/login` y confirmar que el HTML es pequeño y apunta a `/activos/`.
- `nk2app/public/.htaccess` fija los tipos MIME, redirige las rutas de React Router a `index.html`, no cachea `index.html` y cachea 1 año los assets. Sin él, las rutas como `/login` dan 404.
- La API (`index.php`) debe guardarse en UTF-8; los comentarios tienen caracteres dañados por una conversión anterior, sin efecto funcional.

## Estructura
```
nk2app/src/pages/      Formulario (ingresos/salidas), Consulta, Abonos, Personal, Informe*, Morosos, ReporteFiltro, MiCuenta, Login
nk2app/src/services/   api.js (cliente HTTP), auth.js (sesión en localStorage: nk2_token, nk2_role, nk2_user)
nk2app/src/components/ AppLayout (menú), ProtectedRoute
backend/api/index.php  Router PHP único (match por URI y método), JWT HS256 propio
backend/schema.sql     Tablas MySQL: usuarios, personal, habitantes, bd_ingresos, bd_salidas, bd_abonos
backend/migrate*.{js,sql}, create_users.php   Migración desde Excel y alta de usuarios
API_NK2.js             Copia del Apps Script (el real está pegado en el editor de Google)
*.html (raíz)          Versión GitHub Pages
```

## Conceptos del dominio
- **Administradores** = tabla/hoja `personal` (id, nombre, cargo). Alimentan las listas "Administrador" de Formularios y Abonos. Se gestionan en `/personal` (React) y `administradores.html` (HTML). Los recibos y gastos guardan el **nombre** copiado, así que editar o quitar a un administrador no altera el historial.
- **Habitantes/Residentes** = tabla `habitantes` (interior, nombre, PIN con bcrypt). Entran por `Mi cuenta` con interior + PIN.
- Roles de la API PHP: `admin` y `superadmin` escriben; `visor` y residentes solo consultan. Solo `superadmin` (OtonielR) gestiona usuarios.
- **Gestión de usuarios (React, 2026-12-04):** pantalla `/usuarios` (`Usuarios.jsx`, solo superadmin) para crear, activar o desactivar, cambiar rol y poner clave temporal. Un usuario con clave temporal queda con `must_change_password=1` y `ProtectedRoute` lo envía a `/cambiar-clave` (`CambiarClave.jsx`) antes de usar la app. Rutas API: `PUT /auth/change-password` y `/usuarios` (GET/POST/PUT/DELETE). El cambio obligatorio se aplica solo en el navegador; el servidor no bloquea las demás rutas.
  - Portado desde la rama abandonada `dominio` (ver arriba), sin el bloqueo de formularios (`/locks`).
  - **Base de datos (verificado 2026-12-04):** la tabla `usuarios` de producción ya tenía `must_change_password` y `rol` como `enum('superadmin','admin','visor','residente')`. El único paso pendiente es `UPDATE usuarios SET rol='superadmin' WHERE username='OtonielR'` (`backend/migrate_usuarios_gestion.sql`). Sin ese rol nadie ve la pantalla Usuarios. OtonielR ya era `superadmin` (comprobado el 2026-12-04), así que no hizo falta ejecutar nada. Publicado y verificado en https://nuevokennedy2.online el 2026-12-04: la pantalla `/usuarios` lista OtonielR (superadmin), EloisaG y PatriciaN (admin).
- **Gestión de usuarios (versión HTML, 2026-12-05):** tarjeta "Usuarios con acceso" dentro de `administradores.html`, visible solo para el superadmin (`nk2_super=1`; el servidor lo verifica con el token). Hoja `USUARIOS` (A usuario, B clave hash SHA-256, C rol admin|visor, D activo SI|NO, E cambiar clave SI|NO, F fecha), que se crea sola en el primer login y se siembra con PatriciaN, EloisaG y NK2visor. `SUPERADMIN = 'OtonielR'` está fijo en `API_NK2.js`: no vive en la hoja y no se puede editar, desactivar ni eliminar. Acciones: `getUsuarios`, `saveUsuario`, `updateUsuario`, `deleteUsuario`. `saveAdminPassword` ahora exige token del mismo usuario. Para activarlo hay que pegar `API_NK2.js` en el editor de Apps Script y crear una nueva versión del despliegue (misma URL). Los tokens duran 6 h (CacheService). **Control de acceso (2026-12-05):** `autorizar_()` en `API_NK2.js` exige token válido en todas las acciones salvo los inicios de sesión; el visor solo lee, el residente solo ve su propio interior (`getResidenteAuth` ahora emite token), y 5 fallos seguidos bloquean 15 min. Si falla, la API responde `SESION_INVALIDA` y las páginas llevan a `login.html`. Las sesiones abiertas no ven al instante los cambios de rol o desactivación (aplican en el siguiente ingreso).
- **Integridad de datos (versión HTML, 2026-12-24):** corregido un fallo de `consulta.html` que escribía sobre otra fila al editar (`rowIndex: i + 2` sobre la lista reordenada, desde 2026-11-03) y que borraba la fila equivocada al eliminar varias veces sin recargar. Toda edición o borrado envía ahora el número del registro y el servidor lo compara con la fila. Por decisión del usuario, los admin siguen editando y eliminando como siempre (sin restricción visible); el control es el registro privado y un correo diario al superadmin. `API_NK2.js` mantiene un archivo aparte `NK2_ESPEJO` (historial, copia esperada, informe); desde el editor: `configurarEspejo()` (una vez), `verificarIntegridad()`, `actualizarLineaBase()`. La clave del superadmin se guarda como hash en `CONFIG_ADMIN`. **Al reordenar listas, nunca usar el índice como número de fila.**
- Saldo = `BASE_INGRESOS` (3 637 452,26) + total ingresos − saldo de salidas (constante en `index.php` y en `API_NK2.js`).

## Cómo trabajar en un equipo nuevo
1. Instalar Node LTS (`winget install OpenJS.NodeJS.LTS`) y GitHub Desktop (`winget install GitHub.GitHubDesktop`, trae su propio git).
2. Clonar `nk2-comite` desde GitHub Desktop (File → Clone repository) y agregar el remoto `dominio` si se necesita.
3. `cd nk2app` → `npm install` → `npm run dev` (http://localhost:5173).
4. **Aviso:** `nk2app/.env` apunta a la API de producción. La API solo acepta CORS desde `https://nuevokennedy2.online`, así que en local la interfaz se ve pero no lee ni escribe datos. Las pruebas funcionales se hacen ya publicado, con datos de prueba.
5. Memoria e historial de Claude: carpeta `C:\Users\<usuario>\.claude\projects\`. El nombre de cada subcarpeta deriva de la ruta del proyecto (`C--Proyectos-Claude-NK2React` ↔ `C:\Proyectos Claude\NK2React`). Al copiarlas de otro equipo, **combinar** sin reemplazar.

## Cambios de base de datos
Los cambios de esquema no se aplican con el despliegue: se ejecutan a mano en phpMyAdmin (Hostinger). Guardar el SQL en `backend/` y anotar aquí la fecha en que se ejecutó.

## Ideas pendientes
- Desactivar administradores en lugar de eliminarlos (columna `activo` en `personal`; en la hoja, columna D de `PERSONAL`). Un borrador hecho en otra sesión de Claude quedó sin subir en `nk2app/src/pages/Administradores.jsx` y `backend/migrate_personal_activo.sql`; hay que adaptarlo a la página `Personal.jsx` actual.
- Reducir el tamaño del bundle (1,3 MB) con división de código.
