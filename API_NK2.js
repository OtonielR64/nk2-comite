const BASE_INGRESOS = 3637452.26;

function doGet(e) { return handleRequest(e); }
function doPost(e) { return handleRequest(e); }

function handleRequest(e) {
  const action = e.parameter.action;
  let result;
  try {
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

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim().toUpperCase() === interior) {
      const pinGuardado = String(data[i][2] || '').trim();
      if (!pinGuardado)
        return { ok: false, error: 'Este interior no tiene PIN asignado. Contacta al administrador.' };
      if (pinGuardado === pin)
        return { ok: true, interior: String(data[i][0]).trim(), nombre: String(data[i][1]) };
      else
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
//  AUTENTICACIÓN
//  Hoja BD_USUARIOS: A=usuario | B=password | C=role
//  Si un usuario no tiene fila en BD_USUARIOS, usa clave temporal.
// ══════════════════════════════════════════════════════════════

const COMITE_DEFAULTS = {
  'OtonielR':  { pass: 'OtonielR123',  role: 'admin' },
  'PatriciaN': { pass: 'PatriciaN123', role: 'admin' },
  'EloisaG':   { pass: 'EloisaG123',  role: 'admin' },
  'NK2visor':  { pass: 'NK2visor',     role: 'visor' }
};

function getToken(p) {
  const usuario  = String(p.usuario  || '').trim();
  const password = String(p.password || '').trim();
  if (!usuario || !password) return { ok: false };
  if (!COMITE_DEFAULTS[usuario]) return { ok: false };

  const role        = COMITE_DEFAULTS[usuario].role;
  const defaultPass = COMITE_DEFAULTS[usuario].pass;

  // Buscar clave personalizada en CONFIG_ADMIN (cols: A=Usuario, B=Password, C=Fecha)
  const ss    = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('CONFIG_ADMIN');
  let storedPass = null;

  if (sheet && sheet.getLastRow() > 1) {
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === usuario) {
        storedPass = String(data[i][1] || '').trim();
        break;
      }
    }
  }

  const token = Utilities.getUuid();

  if (!storedPass) {
    // Sin clave en CONFIG_ADMIN: acepta la clave temporal y pide cambio
    if (password !== defaultPass) return { ok: false };
    return { ok: true, token, role, needsChange: true };
  }

  if (password !== storedPass) return { ok: false };
  return { ok: true, token, role, needsChange: false };
}

function saveAdminPassword(p) {
  const usuario  = String(p.usuario  || '').trim();
  const password = String(p.password || '').trim();
  if (!usuario || !password) return { ok: false, error: 'Datos incompletos.' };

  const ss  = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName('CONFIG_ADMIN');

  if (!sheet) {
    sheet = ss.insertSheet('CONFIG_ADMIN');
    sheet.appendRow(['Usuario', 'Password', 'Fecha cambio']);
  }

  const ahora = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd HH:mm');
  const data  = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]).trim() === usuario) {
      sheet.getRange(i + 1, 2).setValue(password);
      sheet.getRange(i + 1, 3).setValue(ahora);
      return { ok: true };
    }
  }

  // Usuario nuevo en la hoja → agregar fila
  sheet.appendRow([usuario, password, ahora]);
  return { ok: true };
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
