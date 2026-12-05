const BASE_INGRESOS = 3637452.26;

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  const action = e.parameter.action;
  let result;
  try {
    const bloqueo = autorizar_(action, e.parameter);
    if (bloqueo) {
      return ContentService
        .createTextOutput(JSON.stringify(bloqueo))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if      (action === 'getHabitantes')      result = getHabitantes();
    else if (action === 'getPersonal')        result = getPersonal();
    else if (action === 'saveIngreso')        result = saveIngreso(e.parameter);
    else if (action === 'saveSalida')         result = saveSalida(e.parameter);
    else if (action === 'getNextRecibo')      result = getNextRecibo();
    else if (action === 'getNextRegistro')    result = getNextRegistro();
    else if (action === 'getTotales')         result = getTotales();
    else if (action === 'getIngresos')        result = getIngresos();
    else if (action === 'getSalidas')         result = getSalidas();
    else if (action === 'updateIngreso')      result = updateIngreso(e.parameter);
    else if (action === 'updateSalida')       result = updateSalida(e.parameter);
    else if (action === 'deleteRow')          result = deleteRow(e.parameter);
    else if (action === 'regularizarMonedas') result = regularizarMonedas();
    else if (action === 'getAbonos')          result = getAbonos(e.parameter);
    else if (action === 'saveAbono')          result = saveAbono(e.parameter);
    else if (action === 'saveHabitante')      result = saveHabitante(e.parameter);
    else if (action === 'deleteHabitante')    result = deleteHabitante(e.parameter);
    else if (action === 'getResidenteAuth')   result = getResidenteAuth(e.parameter);
    else if (action === 'getResidenteData')   result = getResidenteData(e.parameter);
    else if (action === 'savePersonal')       result = savePersonal(e.parameter);
    else if (action === 'updatePersonal')     result = updatePersonal(e.parameter);
    else if (action === 'deletePersonal')     result = deletePersonal(e.parameter);
    else if (action === 'getToken')           result = getToken(e.parameter);
    else if (action === 'saveAdminPassword')  result = saveAdminPassword(e.parameter);
    else if (action === 'getUsuarios')        result = getUsuarios(e.parameter);
    else if (action === 'saveUsuario')        result = saveUsuario(e.parameter);
    else if (action === 'updateUsuario')      result = updateUsuario(e.parameter);
    else if (action === 'deleteUsuario')      result = deleteUsuario(e.parameter);
    else if (action === 'logAudit')           result = { ok: true };
    else if (action === 'setLock')            result = { ok: true, taken: false };
    else if (action === 'releaseLock')        result = { ok: true };
    else result = { error: 'Acción no reconocida' };
  } catch(err) {
    result = { error: err.message };
  }
  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ══════════════════════════════════════════════════════════════
//  HABITANTES
// ══════════════════════════════════════════════════════════════

function getHabitantes() {
  const data = SpreadsheetApp.getActiveSpreadsheet()
    .getSheetByName('HABITANTES').getDataRange().getValues();
  return data.slice(1)
    .filter(r => String(r[0]).trim())
    .map(r => ({
      int:    String(r[0]),
      nombre: r[1],
      hasPin: !!String(r[2] || '').trim()
    }));
}

function saveHabitante(p) {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  const sheet    = ss.getSheetByName('HABITANTES');
  const interior = String(p.interior).trim();
  const nombre   = String(p.nombre).trim();
  const pin      = String(p.pin || '').trim();
  const modo     = p.modo;
  const oldInt   = String(p.oldInterior || '').trim();

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const intFila = String(data[i][0]).trim();
    if (intFila === interior && (modo === 'add' || intFila !== oldInt)) {
      return { ok: false, error: 'El interior ' + interior + ' ya está registrado.' };
    }
  }

  if (modo === 'add') {
    sheet.appendRow([interior, nombre, pin]);
  } else {
    let filaEncontrada = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === oldInt) { filaEncontrada = i + 1; break; }
    }
    if (filaEncontrada < 0) return { ok: false, error: 'Registro no encontrado.' };
    sheet.getRange(filaEncontrada, 1).setValue(interior);
    sheet.getRange(filaEncontrada, 2).setValue(nombre);
    if (pin) sheet.getRange(filaEncontrada, 3).setValue(pin);
  }

  const lastRow = sheet.getLastRow();
  if (lastRow > 2) {
    sheet.getRange(2, 1, lastRow - 1, 3).sort({ column: 1, ascending: true });
  }

  return { ok: true, mensaje: modo === 'add'
    ? 'Residente ' + interior + ' agregado correctamente.'
    : 'Residente ' + interior + ' modificado correctamente.' };
}

function deleteHabitante(p) {
  const sheet    = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('HABITANTES');
  const interior = String(p.interior).trim();
  const data     = sheet.getDataRange().getValues();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === interior) {
      sheet.deleteRow(i + 1);
      return { ok: true, mensaje: 'Interior ' + interior + ' eliminado correctamente.' };
    }
  }
  return { ok: false, error: 'Interior ' + interior + ' no encontrado.' };
}

function getResidenteAuth(p) {
  const sheet    = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('HABITANTES');
  const data     = sheet.getDataRange().getValues();
  const interior = String(p.interior || '').trim().toUpperCase();
  const pin      = String(p.pin || '').trim();

  if (!interior || !pin)
    return { ok: false, error: 'Interior y PIN son requeridos.' };

  const kf = 'i_' + interior.toLowerCase();
  if (intentosFallidos_(kf) >= MAX_INTENTOS) return { ok: false, error: MSG_BLOQUEO };

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toUpperCase() === interior) {
      const pinGuardado = String(data[i][2] || '').trim();
      if (!pinGuardado)
        return { ok: false, error: 'Este interior no tiene PIN asignado. Contacta al administrador.' };
      if (pinGuardado === pin) {
        limpiarFallos_(kf);
        const intInterior = String(data[i][0]).trim();
        const token = Utilities.getUuid();
        CacheService.getScriptCache().put('tok_' + token,
          JSON.stringify({ usuario: intInterior, role: 'residente', interior: intInterior, superadmin: false }), 21600);
        return { ok: true, interior: intInterior, nombre: String(data[i][1]), token };
      }
      registrarFallo_(kf);
      return { ok: false, error: 'PIN incorrecto.' };
    }
  }
  return { ok: false, error: 'Interior ' + interior + ' no encontrado.' };
}

function getResidenteData(p) {
  const interior = String(p.interior || '').trim().toUpperCase();
  if (!interior) return { error: 'Interior requerido.' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const habSheet = ss.getSheetByName('HABITANTES');
  const habData  = habSheet.getDataRange().getValues();
  let nombre = '';
  for (let i = 1; i < habData.length; i++) {
    if (String(habData[i][0]).trim().toUpperCase() === interior) {
      nombre = String(habData[i][1]);
      break;
    }
  }

  const sheet   = ss.getSheetByName('BD_INGRESOS');
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { ok: true, interior, nombre, ingresos: [] };

  const esFecha = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

  const ingresos = sheet.getRange(2, 1, lastRow - 1, 15).getValues()
    .filter(r => r[0] !== '')
    .map(r => {
      r = r.map(c => c instanceof Date
        ? Utilities.formatDate(c, 'America/Bogota', 'yyyy-MM-dd') : c);
      if (!esFecha(r[1])) r.splice(1, 1);
      const codPos4 = parseInt(r[4]);
      const codPos6 = parseInt(r[6]);
      const r6esConcepto = codPos6 >= 11 && codPos6 <= 20
        && String(r[6]).trim() === String(codPos6);
      if (codPos4 >= 11 && codPos4 <= 20 && !r6esConcepto) {
        r.splice(4, 0, '', '');
      }
      return r.slice(0, 14);
    })
    .filter(r => String(r[2]).trim().toUpperCase() === interior);

  return { ok: true, interior, nombre, ingresos };
}

// ══════════════════════════════════════════════════════════════
//  PERSONAL (Administradores)
//  Hoja PERSONAL: A=id | B=nombre | C=cargo
// ══════════════════════════════════════════════════════════════

function getPersonal() {
  const data = SpreadsheetApp.getActiveSpreadsheet()
    .getSheetByName('PERSONAL').getDataRange().getValues();
  return data.slice(1).filter(r => r[0]).map(r => ({ id: r[0], nombre: r[1], cargo: r[2] }));
}

function savePersonal(p) {
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('PERSONAL');
  const nombre = String(p.nombre || '').trim();
  const cargo  = String(p.cargo  || '').trim();
  if (!nombre) return { ok: false, error: 'El nombre es requerido.' };

  const lastRow = sheet.getLastRow();
  let nextId = 1;
  if (lastRow > 1) {
    const ids  = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    const nums = ids.map(r => parseInt(r[0])).filter(n => !isNaN(n));
    if (nums.length) nextId = Math.max(...nums) + 1;
  }

  sheet.appendRow([nextId, nombre, cargo]);
  return { ok: true, id: nextId, mensaje: 'Administrador agregado correctamente.' };
}

function updatePersonal(p) {
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('PERSONAL');
  const id     = parseInt(p.id);
  const nombre = String(p.nombre || '').trim();
  const cargo  = String(p.cargo  || '').trim();
  if (!id || !nombre) return { ok: false, error: 'ID y nombre son requeridos.' };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (parseInt(data[i][0]) === id) {
      sheet.getRange(i + 1, 2).setValue(nombre);
      sheet.getRange(i + 1, 3).setValue(cargo);
      return { ok: true, mensaje: 'Administrador actualizado correctamente.' };
    }
  }
  return { ok: false, error: 'Administrador con ID ' + id + ' no encontrado.' };
}

function deletePersonal(p) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('PERSONAL');
  const id    = parseInt(p.id);
  if (!id) return { ok: false, error: 'ID requerido.' };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (parseInt(data[i][0]) === id) {
      sheet.deleteRow(i + 1);
      return { ok: true, mensaje: 'Administrador eliminado correctamente.' };
    }
  }
  return { ok: false, error: 'Administrador con ID ' + id + ' no encontrado.' };
}

// ══════════════════════════════════════════════════════════════
//  AUTENTICACIÓN Y GESTIÓN DE USUARIOS
//
//  Hoja USUARIOS (se crea sola la primera vez que alguien inicia sesión):
//    A=Usuario | B=Clave (hash SHA-256) | C=Rol (admin|visor) |
//    D=Activo (SI|NO) | E=Cambiar clave (SI|NO) | F=Fecha
//
//  SUPERADMIN está escrito aquí en el código, NO en la hoja:
//    - no se puede crear, editar, desactivar ni eliminar desde la aplicación
//    - nadie puede quitarle el acceso editando la hoja USUARIOS
//    - su clave vive en CONFIG_ADMIN (como hasta ahora)
//  Para las páginas HTML su rol sigue siendo 'admin'; la respuesta de
//  getToken añade superadmin:true, que el servidor verifica con el token.
// ══════════════════════════════════════════════════════════════

const SUPERADMIN    = 'OtonielR';
const HOJA_USUARIOS = 'USUARIOS';
const ROLES_USUARIO = ['admin', 'visor'];

// Solo sirven para sembrar la hoja USUARIOS la primera vez.
const COMITE_DEFAULTS = {
  'OtonielR':  { pass: 'OtonielR123',  role: 'admin' },
  'PatriciaN': { pass: 'PatriciaN123', role: 'admin' },
  'EloisaG':   { pass: 'EloisaG123',  role: 'admin' },
  'NK2visor':  { pass: 'NK2visor',     role: 'visor' }
};

function hashClave_(clave) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, 'nk2|' + clave, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(bytes);
}

function ahora_() {
  return Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
}

// Clave personalizada guardada en CONFIG_ADMIN (A=Usuario, B=Password, C=Fecha)
function claveConfigAdmin_(usuario) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('CONFIG_ADMIN');
  if (!sheet || sheet.getLastRow() < 2) return null;
  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === usuario) {
      return String(data[i][1] || '').trim() || null;
    }
  }
  return null;
}

// Devuelve la hoja USUARIOS; si no existe la crea y siembra con los usuarios
// que ya existían (conservando la clave que cada uno tenía).
// Importante: llamarla ANTES de tomar el LockService en quien la use.
function hojaUsuarios_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(HOJA_USUARIOS);
  if (sheet) return sheet;

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    sheet = ss.getSheetByName(HOJA_USUARIOS);
    if (!sheet) {
      sheet = ss.insertSheet(HOJA_USUARIOS);
      sheet.appendRow(['Usuario', 'Clave (hash)', 'Rol', 'Activo', 'Cambiar clave', 'Fecha']);
      Object.keys(COMITE_DEFAULTS).forEach(u => {
        if (u === SUPERADMIN) return;
        const d      = COMITE_DEFAULTS[u];
        const propia = claveConfigAdmin_(u);
        sheet.appendRow([u, hashClave_(propia || d.pass), d.role, 'SI', propia ? 'NO' : 'SI', ahora_()]);
      });
    }
  } finally {
    lock.releaseLock();
  }
  return sheet;
}

// Busca un usuario en la hoja. exacto=true distingue mayúsculas (login).
function buscarUsuario_(sheet, usuario, exacto) {
  const data  = sheet.getDataRange().getValues();
  const clave = exacto ? usuario : usuario.toLowerCase();
  for (let i = 1; i < data.length; i++) {
    const u = String(data[i][0]).trim();
    if ((exacto ? u : u.toLowerCase()) === clave) return { fila: i + 1, r: data[i] };
  }
  return null;
}

// Sesiones: el token queda guardado 6 h (máximo de CacheService) con su usuario y rol.
function sesion_(token) {
  if (!token) return null;
  const v = CacheService.getScriptCache().get('tok_' + token);
  return v ? JSON.parse(v) : null;
}

function exigirSuper_(p) {
  const s = sesion_(p.token);
  if (!s || !s.superadmin)
    throw new Error('Solo el superadministrador puede gestionar usuarios. Vuelve a iniciar sesión si ya lo eres.');
  return s;
}

function esSuperadmin_(usuario) {
  return String(usuario).trim().toLowerCase() === SUPERADMIN.toLowerCase();
}

// ── Control de acceso por acción ───────────────────────────────
// Sin token válido no se ejecuta nada, salvo los inicios de sesión.
const ACCIONES_PUBLICAS = ['getToken', 'getResidenteAuth', 'logAudit', 'setLock', 'releaseLock'];
const ACCIONES_LECTURA  = ['getHabitantes', 'getPersonal', 'getTotales', 'getIngresos',
                           'getSalidas', 'getAbonos', 'getNextRecibo', 'getNextRegistro'];
const ACCIONES_ADMIN    = ['saveIngreso', 'saveSalida', 'updateIngreso', 'updateSalida', 'deleteRow',
                           'regularizarMonedas', 'saveAbono', 'saveHabitante', 'deleteHabitante',
                           'savePersonal', 'updatePersonal', 'deletePersonal'];
// saveAdminPassword y las acciones de usuarios validan su propio token.
// getResidenteData: solo con sesión de residente y solo su interior.

function autorizar_(action, p) {
  if (ACCIONES_PUBLICAS.indexOf(action) >= 0) return null;
  const otras = ['saveAdminPassword', 'getUsuarios', 'saveUsuario', 'updateUsuario', 'deleteUsuario'];
  if (otras.indexOf(action) >= 0) return null;

  const s = sesion_(p.token);
  if (!s) return { ok: false, error: 'SESION_INVALIDA' };

  if (action === 'getResidenteData') {
    if (s.role !== 'residente') return { ok: false, error: 'Acceso no permitido.' };
    p.interior = s.interior;            // solo puede ver su propio interior
    return null;
  }
  if (s.role === 'residente') return { ok: false, error: 'Acceso no permitido.' };

  if (ACCIONES_LECTURA.indexOf(action) >= 0) return null;
  if (ACCIONES_ADMIN.indexOf(action) >= 0) {
    return s.role === 'admin' ? null : { ok: false, error: 'Tu usuario solo tiene permiso de consulta.' };
  }
  return { ok: false, error: 'Acción no reconocida' };
}

// Bloqueo temporal tras 5 intentos fallidos (15 min) por usuario/interior.
function intentosFallidos_(clave) {
  return parseInt(CacheService.getScriptCache().get('fail_' + clave) || '0', 10);
}
function registrarFallo_(clave) {
  CacheService.getScriptCache().put('fail_' + clave, String(intentosFallidos_(clave) + 1), 900);
}
function limpiarFallos_(clave) {
  CacheService.getScriptCache().put('fail_' + clave, '0', 60);
}
const MAX_INTENTOS = 5;
const MSG_BLOQUEO  = 'Demasiados intentos fallidos. Espera 15 minutos e intenta de nuevo.';

function getToken(p) {
  const usuario  = String(p.usuario  || '').trim();
  const password = String(p.password || '').trim();
  if (!usuario || !password) return { ok: false };

  const kf = 'u_' + usuario.toLowerCase();
  if (intentosFallidos_(kf) >= MAX_INTENTOS) return { ok: false, error: MSG_BLOQUEO };
  const r = getTokenInterno_(usuario, password);
  if (r.ok) limpiarFallos_(kf); else if (!r.error) registrarFallo_(kf);
  return r;
}

function getTokenInterno_(usuario, password) {
  let role, needsChange, superadmin = false;

  if (usuario === SUPERADMIN) {
    const stored = claveConfigAdmin_(usuario);
    if (password !== (stored || COMITE_DEFAULTS[SUPERADMIN].pass)) return { ok: false };
    role = 'admin'; needsChange = !stored; superadmin = true;
  } else {
    const f = buscarUsuario_(hojaUsuarios_(), usuario, true);
    if (!f || hashClave_(password) !== String(f.r[1])) return { ok: false };
    if (String(f.r[3]).toUpperCase() !== 'SI')
      return { ok: false, error: 'Usuario desactivado. Contacta al superadministrador.' };
    role        = String(f.r[2]);
    needsChange = String(f.r[4]).toUpperCase() === 'SI';
  }

  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('tok_' + token,
    JSON.stringify({ usuario, role, superadmin }), 21600);
  return { ok: true, token, role, needsChange, superadmin };
}

// Cambio de clave propio. Exige un token válido del mismo usuario
// (antes cualquiera podía cambiar la clave de cualquiera).
function saveAdminPassword(p) {
  const usuario  = String(p.usuario  || '').trim();
  const password = String(p.password || '').trim();
  if (!usuario || !password) return { ok: false, error: 'Datos incompletos.' };
  if (password.length < 6)   return { ok: false, error: 'La clave debe tener mínimo 6 caracteres.' };

  const s = sesion_(p.token);
  if (!s || s.usuario !== usuario)
    return { ok: false, error: 'Sesión no válida. Vuelve a iniciar sesión.' };

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (usuario !== SUPERADMIN) {
    const sheet = hojaUsuarios_();
    const lock  = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const f = buscarUsuario_(sheet, usuario, true);
      if (!f) return { ok: false, error: 'Usuario no encontrado.' };
      sheet.getRange(f.fila, 2).setValue(hashClave_(password));
      sheet.getRange(f.fila, 5).setValue('NO');
      sheet.getRange(f.fila, 6).setValue(ahora_());
    } finally {
      lock.releaseLock();
    }
    return { ok: true };
  }

  // Superadmin: CONFIG_ADMIN, como siempre
  let sheet = ss.getSheetByName('CONFIG_ADMIN');
  if (!sheet) {
    sheet = ss.insertSheet('CONFIG_ADMIN');
    sheet.appendRow(['Usuario', 'Password', 'Fecha cambio']);
  }
  const ahora = ahora_();
  const data  = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === usuario) {
      sheet.getRange(i + 1, 2).setValue(password);
      sheet.getRange(i + 1, 3).setValue(ahora);
      return { ok: true };
    }
  }
  sheet.appendRow([usuario, password, ahora]);
  return { ok: true };
}

// ── Gestión de usuarios (solo superadmin) ──────────────────────

function getUsuarios(p) {
  exigirSuper_(p);
  const lista = [{ usuario: SUPERADMIN, rol: 'superadmin', activo: true, cambiar: false, protegido: true }];
  hojaUsuarios_().getDataRange().getValues().slice(1)
    .filter(r => String(r[0]).trim())
    .forEach(r => lista.push({
      usuario:   String(r[0]).trim(),
      rol:       String(r[2]),
      activo:    String(r[3]).toUpperCase() === 'SI',
      cambiar:   String(r[4]).toUpperCase() === 'SI',
      protegido: false
    }));
  return { ok: true, usuarios: lista };
}

function saveUsuario(p) {
  exigirSuper_(p);
  const usuario  = String(p.usuario  || '').trim();
  const password = String(p.password || '').trim();
  const rol      = String(p.rol      || '').trim();

  if (!/^[A-Za-z0-9._-]{3,30}$/.test(usuario))
    return { ok: false, error: 'Usuario: de 3 a 30 caracteres (letras, números, punto, guion).' };
  if (password.length < 6)
    return { ok: false, error: 'La clave temporal debe tener mínimo 6 caracteres.' };
  if (ROLES_USUARIO.indexOf(rol) < 0)
    return { ok: false, error: 'Rol no válido.' };
  if (esSuperadmin_(usuario))
    return { ok: false, error: 'Ese nombre está reservado.' };

  const sheet = hojaUsuarios_();
  const lock  = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (buscarUsuario_(sheet, usuario, false))
      return { ok: false, error: 'El usuario "' + usuario + '" ya existe.' };
    sheet.appendRow([usuario, hashClave_(password), rol, 'SI', 'SI', ahora_()]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, mensaje: 'Usuario "' + usuario + '" creado. Deberá cambiar su clave al ingresar.' };
}

// Cambia rol, estado (activo SI|NO) o restablece la clave (nueva_password).
function updateUsuario(p) {
  exigirSuper_(p);
  const usuario = String(p.usuario || '').trim();
  if (!usuario)                return { ok: false, error: 'Usuario requerido.' };
  if (esSuperadmin_(usuario))  return { ok: false, error: 'El superadministrador está protegido y no se puede modificar.' };

  const rol    = p.rol    !== undefined ? String(p.rol).trim()    : null;
  const activo = p.activo !== undefined ? String(p.activo).trim().toUpperCase() : null;
  const nueva  = p.nueva_password !== undefined ? String(p.nueva_password).trim() : null;

  if (rol !== null    && ROLES_USUARIO.indexOf(rol) < 0)    return { ok: false, error: 'Rol no válido.' };
  if (activo !== null && activo !== 'SI' && activo !== 'NO') return { ok: false, error: 'Estado no válido.' };
  if (nueva !== null  && nueva.length < 6)                  return { ok: false, error: 'La clave temporal debe tener mínimo 6 caracteres.' };

  const sheet = hojaUsuarios_();
  const lock  = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = buscarUsuario_(sheet, usuario, false);
    if (!f) return { ok: false, error: 'Usuario no encontrado.' };
    if (rol !== null)    sheet.getRange(f.fila, 3).setValue(rol);
    if (activo !== null) sheet.getRange(f.fila, 4).setValue(activo);
    if (nueva !== null) {
      sheet.getRange(f.fila, 2).setValue(hashClave_(nueva));
      sheet.getRange(f.fila, 5).setValue('SI');
    }
    sheet.getRange(f.fila, 6).setValue(ahora_());
  } finally {
    lock.releaseLock();
  }
  return { ok: true, mensaje: 'Usuario "' + usuario + '" actualizado.' };
}

function deleteUsuario(p) {
  exigirSuper_(p);
  const usuario = String(p.usuario || '').trim();
  if (!usuario)               return { ok: false, error: 'Usuario requerido.' };
  if (esSuperadmin_(usuario)) return { ok: false, error: 'El superadministrador está protegido y no se puede eliminar.' };

  const sheet = hojaUsuarios_();
  const lock  = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = buscarUsuario_(sheet, usuario, false);
    if (!f) return { ok: false, error: 'Usuario no encontrado.' };
    sheet.deleteRow(f.fila);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, mensaje: 'Usuario "' + usuario + '" eliminado.' };
}

// ══════════════════════════════════════════════════════════════
//  INGRESOS Y SALIDAS
// ══════════════════════════════════════════════════════════════

function getNextRecibo() {
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_INGRESOS');
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { next: 10815 };
  const vals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const nums = vals.map(r => parseInt(r[0])).filter(n => !isNaN(n));
  return { next: nums.length ? Math.max(...nums) + 1 : 10815 };
}

function getNextRegistro() {
  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_SALIDAS');
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { next: 'NK-38' };
  const vals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const nums = vals
    .map(r => parseInt(String(r[0]).replace('NK-', '')))
    .filter(n => !isNaN(n));
  return { next: nums.length ? 'NK-' + (Math.max(...nums) + 1) : 'NK-38' };
}

function getTotales() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const ing    = ss.getSheetByName('BD_INGRESOS');
  const lastIng = ing.getLastRow();
  let totalIngresos = 0;
  if (lastIng > 1) {
    const totCol = ing.getRange(2, 13, lastIng - 1, 1).getValues();
    totCol.forEach(r => { totalIngresos += parseFloat(r[0]) || 0; });
  }

  const sal    = ss.getSheetByName('BD_SALIDAS');
  const lastSal = sal.getLastRow();
  let totalSalidas = 0, totalSaldoSalidas = 0;
  if (lastSal > 1) {
    const colG = sal.getRange(2, 7, lastSal - 1, 1).getValues();
    colG.forEach(r => { totalSalidas += parseFloat(r[0]) || 0; });
    const colI = sal.getRange(2, 9, lastSal - 1, 1).getValues();
    colI.forEach(r => { totalSaldoSalidas += parseFloat(r[0]) || 0; });
  }

  const saldo = BASE_INGRESOS + totalIngresos - totalSaldoSalidas;
  return { base: BASE_INGRESOS, totalIngresos, totalSalidas, saldo };
}

function saveIngreso(p) {
  invalidarCache_();
  SpreadsheetApp.getActiveSpreadsheet()
    .getSheetByName('BD_INGRESOS').appendRow([
      p.factura, p.fecha, p.interior, p.nombre,
      p.cod_admin, p.administrador, p.cod_concepto, p.concepto,
      parseFloat(p.vlr_admon)||0, parseFloat(p.vlr_vehiculo)||0,
      p.mes_pago, parseInt(p.cantidad)||1,
      parseFloat(p.total)||0, p.observacion
    ]);
  return { ok: true, mensaje: 'Ingreso guardado correctamente' };
}

function saveSalida(p) {
  invalidarCache_();
  const total = parseFloat(p.vlr_total)||0;
  const abono = parseFloat(p.abono)||0;
  SpreadsheetApp.getActiveSpreadsheet()
    .getSheetByName('BD_SALIDAS').appendRow([
      p.cod_registro, p.fecha, p.cod_admin, p.administrador,
      p.cod_concepto, p.concepto,
      total, abono, total - abono, p.observacion
    ]);
  return { ok: true, mensaje: 'Salida guardada correctamente' };
}

function invalidarCache_() {
  CacheService.getScriptCache().removeAll(['nk2_ingresos', 'nk2_salidas']);
}

function getIngresos() {
  const cache  = CacheService.getScriptCache();
  const cached = cache.get('nk2_ingresos');
  if (cached) { try { return JSON.parse(cached); } catch(e) {} }

  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_INGRESOS');
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const rows   = sheet.getRange(2, 1, lastRow - 1, 15).getValues();
  const result = [];
  const esFecha = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

  for (let i = 0; i < rows.length; i++) {
    let r = rows[i];
    if (r[0] === '') continue;
    const sheetRow = i + 2;
    r = r.map(c => c instanceof Date ? Utilities.formatDate(c, 'America/Bogota', 'yyyy-MM-dd') : c);
    if (!esFecha(r[1])) { r.splice(1, 1); }
    const codPos4 = parseInt(r[4]);
    const codPos6 = parseInt(r[6]);
    const r6esCodigoConcepto = codPos6 >= 11 && codPos6 <= 20
      && String(r[6]).trim() === String(codPos6);
    if (codPos4 >= 11 && codPos4 <= 20 && !r6esCodigoConcepto) {
      r.splice(4, 0, '', '');
    }
    const normalized = r.slice(0, 14);
    normalized[14] = sheetRow;
    result.push(normalized);
  }
  try { cache.put('nk2_ingresos', JSON.stringify(result), 60); } catch(e) {}
  return result;
}

function getSalidas() {
  const cache  = CacheService.getScriptCache();
  const cached = cache.get('nk2_salidas');
  if (cached) { try { return JSON.parse(cached); } catch(e) {} }

  const sheet   = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_SALIDAS');
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const rows   = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
  const result = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r[0] === '') continue;
    const normalized = r.map(c => c instanceof Date ? Utilities.formatDate(c, 'America/Bogota', 'yyyy-MM-dd') : c);
    normalized[10] = i + 2;
    result.push(normalized);
  }
  try { cache.put('nk2_salidas', JSON.stringify(result), 60); } catch(e) {}
  return result;
}

function updateIngreso(p) {
  invalidarCache_();
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_INGRESOS');
  const row    = parseInt(p.rowIndex);
  const values = [
    p.factura, p.fecha, p.interior, p.nombre,
    p.cod_admin||'', p.administrador||'', p.cod_concepto, p.concepto,
    parseFloat(p.vlr_admon)||0, parseFloat(p.vlr_vehiculo)||0,
    p.mes_pago, parseInt(p.cantidad)||1,
    parseFloat(p.total)||0, p.observacion
  ];
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
  return { ok: true, mensaje: 'Ingreso actualizado correctamente' };
}

function updateSalida(p) {
  invalidarCache_();
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_SALIDAS');
  const row    = parseInt(p.rowIndex);
  const total  = parseFloat(p.vlr_total)||0;
  const abono  = parseFloat(p.abono)||0;
  const values = [
    p.cod_registro, p.fecha, p.cod_admin||'', p.administrador,
    p.cod_concepto, p.concepto,
    total, abono, total - abono, p.observacion
  ];
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
  return { ok: true, mensaje: 'Salida actualizada correctamente' };
}

function deleteRow(p) {
  invalidarCache_();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(p.sheet);
  if (!sheet) return { ok: false, error: 'Hoja no encontrada: ' + p.sheet };
  const rowIndex = parseInt(p.rowIndex);
  const lastRow  = sheet.getLastRow();
  if (isNaN(rowIndex) || rowIndex < 2 || rowIndex > lastRow) {
    return { ok: false, error: 'Fila inválida: ' + p.rowIndex + ' (rango 2-' + lastRow + ')' };
  }
  sheet.deleteRow(rowIndex);
  return { ok: true, mensaje: 'Registro eliminado correctamente' };
}

// ══════════════════════════════════════════════════════════════
//  REGULARIZACIÓN DE CAMPOS MONEDA
// ══════════════════════════════════════════════════════════════

function toNum_(v) {
  if (typeof v === 'number') return v;
  var s = String(v).replace(/[\s$]/g, '').trim();
  if (!s) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))
    return parseFloat(s.replace(/\./g, '').replace(',', '.')) || 0;
  return parseFloat(s.replace(',', '.')) || 0;
}

function regularizarMonedas() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var fmt = '#,##0';
  var filas, rng, vals, i;

  var shI = ss.getSheetByName('BD_INGRESOS');
  if (shI && shI.getLastRow() > 1) {
    filas = shI.getLastRow() - 1;
    [9, 10, 13].forEach(function(col) {
      rng  = shI.getRange(2, col, filas, 1);
      vals = rng.getValues();
      for (i = 0; i < vals.length; i++) vals[i][0] = toNum_(vals[i][0]);
      rng.setValues(vals);
      rng.setNumberFormat(fmt);
    });
  }

  var shS = ss.getSheetByName('BD_SALIDAS');
  if (shS && shS.getLastRow() > 1) {
    filas = shS.getLastRow() - 1;
    [7, 8, 9].forEach(function(col) {
      rng  = shS.getRange(2, col, filas, 1);
      vals = rng.getValues();
      for (i = 0; i < vals.length; i++) vals[i][0] = toNum_(vals[i][0]);
      rng.setValues(vals);
      rng.setNumberFormat(fmt);
    });
  }

  return { ok: true, mensaje: 'Monedas regularizadas: BD_INGRESOS (I, J, M) y BD_SALIDAS (G, H, I).' };
}

// ══════════════════════════════════════════════════════════════
//  ABONOS
//  Hoja BD_ABONOS: A=cod_registro | B=fecha | C=administrador
//                  D=concepto | E=vlr_total_obra | F=vlr_abono
//                  G=saldo | H=observacion
// ══════════════════════════════════════════════════════════════

function getAbonos(p) {
  var ss    = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('BD_ABONOS');
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 8).getValues();
  var cod  = p && p.cod_registro ? String(p.cod_registro).trim().toLowerCase() : '';
  return data
    .filter(function(r) {
      if (!cod) return r[0] !== '';
      return String(r[0]).trim().toLowerCase() === cod;
    })
    .map(function(r) {
      return r.map(function(c) {
        return c instanceof Date
          ? Utilities.formatDate(c, 'America/Bogota', 'yyyy-MM-dd')
          : c;
      });
    });
}

function saveAbono(p) {
  var ss      = SpreadsheetApp.getActiveSpreadsheet();
  var shSal   = ss.getSheetByName('BD_SALIDAS');
  var lastSal = shSal.getLastRow();
  var rowSal  = -1;

  if (lastSal > 1) {
    var codCol = shSal.getRange(2, 1, lastSal - 1, 1).getValues();
    for (var i = 0; i < codCol.length; i++) {
      if (String(codCol[i][0]).trim().toLowerCase() === String(p.cod_registro).trim().toLowerCase()) {
        rowSal = i + 2;
        break;
      }
    }
  }

  if (rowSal === -1) {
    return { error: 'No se encontró el registro "' + p.cod_registro + '" en BD_SALIDAS.' };
  }

  var vlrTotal      = parseFloat(shSal.getRange(rowSal, 7).getValue()) || 0;
  var abonadoActual = parseFloat(shSal.getRange(rowSal, 8).getValue()) || 0;
  var nuevoAbono    = parseFloat(p.vlr_abono) || 0;

  var nuevoAbonadoTotal = abonadoActual + nuevoAbono;
  var nuevoSaldo        = Math.max(0, vlrTotal - nuevoAbonadoTotal);

  shSal.getRange(rowSal, 8).setValue(nuevoAbonadoTotal);
  shSal.getRange(rowSal, 9).setValue(nuevoSaldo);

  var shAb = ss.getSheetByName('BD_ABONOS');
  if (!shAb) {
    shAb = ss.insertSheet('BD_ABONOS');
    shAb.appendRow(['cod_registro','fecha','administrador','concepto',
                    'vlr_total_obra','vlr_abono','saldo','observacion']);
  }

  shAb.appendRow([
    p.cod_registro, p.fecha, p.administrador, p.concepto,
    vlrTotal, nuevoAbono, nuevoSaldo, p.observacion
  ]);

  return {
    ok:      true,
    mensaje: 'Abono de ' + nuevoAbono.toLocaleString() + ' registrado. Saldo pendiente: ' + nuevoSaldo.toLocaleString() + '.'
  };
}
