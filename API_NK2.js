const BASE_INGRESOS = 3637452.26;

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  const action = e.parameter.action;
  let result, candado = null;
  try {
    const bloqueo = autorizar_(action, e.parameter);
    if (bloqueo) {
      return ContentService
        .createTextOutput(JSON.stringify(bloqueo))
        .setMimeType(ContentService.MimeType.JSON);
    }
    if (ACCIONES_ADMIN.indexOf(action) >= 0) {
      candado = LockService.getScriptLock();   // una escritura a la vez
      candado.waitLock(25000);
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
    else if (action === 'logAudit')           result = logAudit(e.parameter);
    else if (action === 'setLock')            result = { ok: true, taken: false };
    else if (action === 'releaseLock')        result = { ok: true };
    else result = { error: 'Acción no reconocida' };
  } catch(err) {
    result = { ok: false, error: err.message };
  } finally {
    if (candado) candado.releaseLock();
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

// ── Registro de actividad ──────────────────────────────────────
// Hoja LOG_ACTIVIDAD: A=Fecha/Hora | B=Usuario | C=Acción | D=Detalle
function logAudit(p) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('LOG_ACTIVIDAD');
  if (!sheet) {
    sheet = ss.insertSheet('LOG_ACTIVIDAD');
    sheet.appendRow(['Fecha/Hora', 'Usuario', 'Acción', 'Detalle']);
  }
  const s = sesion_(p.token);
  const usuario = s ? s.usuario : String(p.usuario || '?').slice(0, 60);
  sheet.appendRow([
    Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss'),
    usuario,
    String(p.accion  || '').slice(0, 60),
    String(p.detalle || '').slice(0, 500)
  ]);
  return { ok: true };
}

// ── Control de acceso por acción ───────────────────────────────
// Sin token válido no se ejecuta nada, salvo los inicios de sesión.
const ACCIONES_PUBLICAS = ['getToken', 'getResidenteAuth', 'logAudit', 'setLock', 'releaseLock'];
const ACCIONES_LECTURA  = ['getHabitantes', 'getPersonal', 'getTotales', 'getIngresos',
                           'getSalidas', 'getAbonos', 'getNextRecibo', 'getNextRegistro'];
const ACCIONES_ADMIN    = ['saveIngreso', 'saveSalida', 'updateIngreso', 'updateSalida',
                           'saveAbono', 'saveHabitante', 'savePersonal', 'updatePersonal',
                           'deleteRow', 'deleteHabitante', 'deletePersonal', 'regularizarMonedas'];
// Los admin trabajan y corrigen como siempre; cada cambio y borrado queda en NK2_ESPEJO.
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
  p._usuario = s.usuario;               // quién hace el cambio (lo pone el servidor)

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
    const cifrada = !!stored && stored.indexOf('sha256:') === 0;
    const coincide = cifrada ? stored === 'sha256:' + hashClave_(password)
                             : password === (stored || COMITE_DEFAULTS[SUPERADMIN].pass);
    if (!coincide) return { ok: false };
    if (stored && !cifrada) guardarClaveSuper_(password);   // deja de estar legible en la hoja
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

  guardarClaveSuper_(password);
  return { ok: true };
}

// Superadmin: CONFIG_ADMIN, guardada como hash
function guardarClaveSuper_(password) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const usuario = SUPERADMIN;
  const guardada = 'sha256:' + hashClave_(password);
  let sheet = ss.getSheetByName('CONFIG_ADMIN');
  if (!sheet) {
    sheet = ss.insertSheet('CONFIG_ADMIN');
    sheet.appendRow(['Usuario', 'Password', 'Fecha cambio']);
  }
  const ahora = ahora_();
  const data  = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === usuario) {
      sheet.getRange(i + 1, 2).setValue(guardada);
      sheet.getRange(i + 1, 3).setValue(ahora);
      return;
    }
  }
  sheet.appendRow([usuario, guardada, ahora]);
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
  const vals = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 1).getValues() : [];
  const nums = vals.map(r => parseInt(r[0])).filter(n => !isNaN(n));
  const usado = parseInt(PropertiesService.getScriptProperties().getProperty('ULTIMO_RECIBO') || '0', 10);
  const max = Math.max(usado, ...nums);
  return { next: max > 0 ? max + 1 : 10815 };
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
  const esp   = intentarEspejo_(abrirEspejo_);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_INGRESOS');
  sheet.appendRow([
      p.factura, p.fecha, p.interior, p.nombre,
      p.cod_admin, p.administrador, p.cod_concepto, p.concepto,
      parseFloat(p.vlr_admon)||0, parseFloat(p.vlr_vehiculo)||0,
      p.mes_pago, parseInt(p.cantidad)||1,
      parseFloat(p.total)||0, p.observacion
    ]);
  invalidarCache_();
  recordarRecibo_(p.factura);
  if (esp) intentarEspejo_(() => registrar_(esp, p._usuario, 'CREAR', 'BD_INGRESOS', null, leerFila_('BD_INGRESOS', sheet.getLastRow())));
  return { ok: true, mensaje: 'Ingreso guardado correctamente' };
}

function saveSalida(p) {
  const esp   = intentarEspejo_(abrirEspejo_);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_SALIDAS');
  const total = parseFloat(p.vlr_total)||0;
  const abono = parseFloat(p.abono)||0;
  sheet.appendRow([
      p.cod_registro, p.fecha, p.cod_admin, p.administrador,
      p.cod_concepto, p.concepto,
      total, abono, total - abono, p.observacion
    ]);
  invalidarCache_();
  if (esp) intentarEspejo_(() => registrar_(esp, p._usuario, 'CREAR', 'BD_SALIDAS', null, leerFila_('BD_SALIDAS', sheet.getLastRow())));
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

const MSG_FILA = 'La lista cambió o está desactualizada. Recargue la página (Ctrl+F5) e intente de nuevo. No se modificó nada.';

// Evita escribir o borrar sobre un registro distinto al elegido.
function filaCorrecta_(sheet, row, numero) {
  return !isNaN(row) && row >= 2 && row <= sheet.getLastRow()
    && String(numero || '').trim() !== ''
    && String(sheet.getRange(row, 1).getValue()).trim() === String(numero).trim();
}

function updateIngreso(p) {
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_INGRESOS');
  const row    = parseInt(p.rowIndex);
  if (!filaCorrecta_(sheet, row, p.claveAnterior)) return { ok: false, error: MSG_FILA };
  const esp    = abrirEspejo_();
  const antes  = leerFila_('BD_INGRESOS', row);
  const values = [
    p.factura, p.fecha, p.interior, p.nombre,
    p.cod_admin||'', p.administrador||'', p.cod_concepto, p.concepto,
    parseFloat(p.vlr_admon)||0, parseFloat(p.vlr_vehiculo)||0,
    p.mes_pago, parseInt(p.cantidad)||1,
    parseFloat(p.total)||0, p.observacion
  ];
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
  invalidarCache_();
  registrar_(esp, p._usuario, 'EDITAR', 'BD_INGRESOS', antes, leerFila_('BD_INGRESOS', row));
  return { ok: true, mensaje: 'Ingreso actualizado correctamente' };
}

function updateSalida(p) {
  const sheet  = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('BD_SALIDAS');
  const row    = parseInt(p.rowIndex);
  if (!filaCorrecta_(sheet, row, p.claveAnterior)) return { ok: false, error: MSG_FILA };
  const esp    = abrirEspejo_();
  const antes  = leerFila_('BD_SALIDAS', row);
  const total  = parseFloat(p.vlr_total)||0;
  const abono  = parseFloat(p.abono)||0;
  const values = [
    p.cod_registro, p.fecha, p.cod_admin||'', p.administrador,
    p.cod_concepto, p.concepto,
    total, abono, total - abono, p.observacion
  ];
  sheet.getRange(row, 1, 1, values.length).setValues([values]);
  invalidarCache_();
  registrar_(esp, p._usuario, 'EDITAR', 'BD_SALIDAS', antes, leerFila_('BD_SALIDAS', row));
  return { ok: true, mensaje: 'Salida actualizada correctamente' };
}

function deleteRow(p) {
  if (p.sheet !== 'BD_INGRESOS' && p.sheet !== 'BD_SALIDAS')
    return { ok: false, error: 'Hoja no permitida.' };
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(p.sheet);
  const rowIndex = parseInt(p.rowIndex);
  if (!filaCorrecta_(sheet, rowIndex, p.clave)) return { ok: false, error: MSG_FILA };
  const esp   = abrirEspejo_();
  const antes = leerFila_(p.sheet, rowIndex);
  if (p.sheet === 'BD_INGRESOS') recordarRecibo_(p.clave);
  registrar_(esp, p._usuario, 'ELIMINAR', p.sheet, antes, null);
  sheet.deleteRow(rowIndex);
  invalidarCache_();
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

  var esp           = intentarEspejo_(abrirEspejo_);
  var antesSal      = leerFila_('BD_SALIDAS', rowSal);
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
  invalidarCache_();
  if (esp) intentarEspejo_(function() {
    registrar_(esp, p._usuario, 'EDITAR', 'BD_SALIDAS', antesSal, leerFila_('BD_SALIDAS', rowSal));
    registrar_(esp, p._usuario, 'CREAR', 'BD_ABONOS', null, leerFila_('BD_ABONOS', shAb.getLastRow()));
  });

  return {
    ok:      true,
    mensaje: 'Abono de ' + nuevoAbono.toLocaleString() + ' registrado. Saldo pendiente: ' + nuevoSaldo.toLocaleString() + '.'
  };
}

// ══════════════════════════════════════════════════════════════
//  ESPEJO E INTEGRIDAD
//  Archivo aparte "NK2_ESPEJO", propiedad del superadmin. NO compartirlo.
//    HISTORIAL       cada alta, cambio y borrado hecho desde la aplicación
//    ESPEJO_BD_*     cómo debería estar cada tabla
//    INFORME         resultado de verificarIntegridad()
//  Desde el editor de Apps Script:
//    configurarEspejo()     una sola vez (crea el archivo y la revisión diaria)
//    verificarIntegridad()  compara ahora
//    actualizarLineaBase()  acepta el estado actual (después de revisar)
// ══════════════════════════════════════════════════════════════

const TABLAS_ESPEJO = { BD_INGRESOS: 15, BD_SALIDAS: 10, BD_ABONOS: 8 };

function normFila_(r) {
  const v = r.map(c => c instanceof Date
    ? Utilities.formatDate(c, 'America/Bogota', 'yyyy-MM-dd') : String(c));
  while (v.length && v[v.length - 1] === '') v.pop();
  return JSON.stringify(v);
}

function leerFila_(hoja, fila) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(hoja);
  return normFila_(sheet.getRange(fila, 1, 1, TABLAS_ESPEJO[hoja]).getValues()[0]);
}

function filasDe_(hoja) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(hoja);
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, TABLAS_ESPEJO[hoja]).getValues()
    .filter(r => r[0] !== '').map(normFila_);
}

function hojaEn_(ss, nombre, encabezado) {
  let sh = ss.getSheetByName(nombre);
  if (!sh) { sh = ss.insertSheet(nombre); sh.appendRow(encabezado); }
  return sh;
}

function copiarLineaBase_(esp) {
  Object.keys(TABLAS_ESPEJO).forEach(hoja => {
    const sh = hojaEn_(esp, 'ESPEJO_' + hoja, ['Fila']);
    sh.clearContents();
    const filas = [['Fila']].concat(filasDe_(hoja).map(f => [f]));
    sh.getRange(1, 1, filas.length, 1).setValues(filas);
  });
}

// Abre el espejo; si nunca se creó, lo crea con el estado actual.
// Si el archivo fue borrado NO se recrea solo: daría por bueno lo que haya.
function abrirEspejo_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ESPEJO_ID');
  if (id) return SpreadsheetApp.openById(id);
  const esp = SpreadsheetApp.create('NK2_ESPEJO (solo superadmin)');
  hojaEn_(esp, 'HISTORIAL', ['Fecha/Hora', 'Usuario', 'Operación', 'Hoja', 'Número', 'Antes', 'Después']);
  copiarLineaBase_(esp);
  props.setProperty('ESPEJO_ID', esp.getId());
  return esp;
}

function registrar_(esp, usuario, operacion, hoja, antes, despues) {
  const numero = JSON.parse(antes || despues)[0];
  hojaEn_(esp, 'HISTORIAL', []).appendRow([
    Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss'),
    usuario || '?', operacion, hoja, numero, antes || '', despues || ''
  ]);
  const sh = hojaEn_(esp, 'ESPEJO_' + hoja, ['Fila']);
  let fila = 0;
  if (antes) {
    const v = sh.getDataRange().getValues();
    for (let i = 1; i < v.length; i++) if (v[i][0] === antes) { fila = i + 1; break; }
  }
  if (fila && despues)      sh.getRange(fila, 1).setValue(despues);
  else if (fila)            sh.deleteRow(fila);
  else if (despues)         sh.appendRow([despues]);
}

// Para las altas: un fallo del espejo no debe impedir guardar
// (la fila aparecerá como "no registrada" en el informe).
function intentarEspejo_(fn) {
  try { return fn(); } catch (e) { console.error('Espejo: ' + e.message); return null; }
}

function configurarEspejo() {
  abrirEspejo_();
  const ya = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'verificarIntegridad');
  if (!ya) ScriptApp.newTrigger('verificarIntegridad').timeBased().everyDays(1).atHour(6).create();
  verificarIntegridad();
}

function actualizarLineaBase() {
  copiarLineaBase_(abrirEspejo_());
}

function verificarIntegridad() {
  const esp = abrirEspejo_();
  const informe = [];
  let diferencias = 0;

  Object.keys(TABLAS_ESPEJO).forEach(hoja => {
    const sh = esp.getSheetByName('ESPEJO_' + hoja);
    const esperado = sh.getDataRange().getValues().slice(1).map(r => r[0]).filter(String);
    const cuenta = {};
    esperado.forEach(f => { cuenta[f] = (cuenta[f] || 0) + 1; });
    const sobran = [];
    filasDe_(hoja).forEach(f => { if (cuenta[f] > 0) cuenta[f]--; else sobran.push(f); });
    Object.keys(cuenta).forEach(f => {
      for (let i = 0; i < cuenta[f]; i++) {
        informe.push(['FALTA (borrada o cambiada por fuera)', hoja, JSON.parse(f)[0], f]);
        diferencias++;
      }
    });
    sobran.forEach(f => {
      informe.push(['NO REGISTRADA (agregada o cambiada por fuera)', hoja, JSON.parse(f)[0], f]);
      diferencias++;
    });
  });

  // Consecutivo de recibos: saltos y repetidos
  const porNumero = {};
  filasDe_('BD_INGRESOS').forEach(f => {
    const n = parseInt(JSON.parse(f)[0], 10);
    if (!isNaN(n)) (porNumero[n] = porNumero[n] || []).push(f);
  });
  const borrados = {};
  esp.getSheetByName('HISTORIAL').getDataRange().getValues().slice(1).forEach(r => {
    if (r[2] === 'ELIMINAR' && r[3] === 'BD_INGRESOS') borrados[r[4]] = r[1] + ' el ' + r[0];
  });
  const nums = Object.keys(porNumero).map(Number).sort((a, b) => a - b);
  for (let i = 0; i < nums.length; i++) {
    if (porNumero[nums[i]].length > 1)
      porNumero[nums[i]].forEach(f => informe.push(['RECIBO REPETIDO', 'BD_INGRESOS', nums[i], f]));
    for (let n = nums[i] + 1; n < nums[i + 1] && n <= nums[i] + 500; n++)
      informe.push(['RECIBO FALTANTE', 'BD_INGRESOS', n,
        borrados[n] ? 'Eliminado desde la app por ' + borrados[n] : 'Sin registro de eliminación']);
  }

  const sh = hojaEn_(esp, 'INFORME', ['Tipo']);
  sh.clearContents();
  const salida = [['Tipo', 'Hoja', 'Número', 'Contenido']].concat(informe);
  sh.getRange(1, 1, salida.length, 4).setValues(salida);

  // Ediciones y borrados hechos desde la aplicación en las últimas 24 horas
  const desde = Utilities.formatDate(new Date(Date.now() - 86400000), 'America/Bogota', 'yyyy-MM-dd HH:mm:ss');
  const recientes = esp.getSheetByName('HISTORIAL').getDataRange().getValues().slice(1)
    .filter(r => (r[2] === 'EDITAR' || r[2] === 'ELIMINAR') && fechaTexto_(r[0]) >= desde)
    .map(r => fechaTexto_(r[0]) + '  ' + r[1] + '  ' + r[2] + '  ' + r[3] + ' ' + r[4]);

  if (diferencias || recientes.length) {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      'NK2: ' + recientes.length + ' edición(es)/borrado(s), ' + diferencias + ' cambio(s) por fuera',
      recientes.join('\n') + '\n\nDetalle (HISTORIAL e INFORME): ' + esp.getUrl());
  }
  return { diferencias, lineas: informe.length };
}

// Sheets puede convertir el texto de la fecha en fecha
function fechaTexto_(v) {
  return v instanceof Date ? Utilities.formatDate(v, 'America/Bogota', 'yyyy-MM-dd HH:mm:ss') : String(v);
}

// El consecutivo no se reutiliza aunque se borre el último recibo.
function recordarRecibo_(n) {
  const props = PropertiesService.getScriptProperties();
  const actual = parseInt(props.getProperty('ULTIMO_RECIBO') || '0', 10);
  n = parseInt(n, 10);
  if (!isNaN(n) && n > actual) props.setProperty('ULTIMO_RECIBO', String(n));
}
