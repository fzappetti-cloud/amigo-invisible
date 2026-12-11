// Servidor del juego (Google Apps Script, creado desde una planilla de Google).
// Este archivo va junto con logica.js en el mismo proyecto.

function hoja_() {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var h = libro.getSheetByName('Jugadores');
  if (!h) {
    h = libro.insertSheet('Jugadores');
    h.appendRow(['numero', 'nombre', 'apellido', 'clave_cifrada', 'elegido']);
  }
  return h;
}

function hash_(texto) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto));
}

// La elección se guarda cifrada: mirando la planilla no se sabe quién le regala a quién.
function secreto_() {
  var props = PropertiesService.getScriptProperties();
  var s = props.getProperty('secreto');
  if (!s) {
    s = Utilities.getUuid();
    props.setProperty('secreto', s);
  }
  return s;
}

function cifrar_(numero, elegido) {
  return elegido ? hash_(secreto_() + ':' + numero + ':' + elegido) : '';
}

function descifrar_(numero, valor) {
  for (var n = 1; valor && n <= TOTAL; n++) {
    if (cifrar_(numero, n) === valor) return n;
  }
  return null;
}

// Número al azar entre 0 y 1, generado en el servidor.
function azar_() {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  var v = 0;
  for (var i = 0; i < 4; i++) v = v * 256 + ((b[i] + 256) % 256);
  return v / 4294967296;
}

function doPost(e) {
  var candado = LockService.getScriptLock();
  var respuesta;
  try {
    candado.waitLock(20000); // evita que dos personas tomen el mismo número a la vez
    var pedido = JSON.parse(e.postData.contents);

    // Freno a quien intente adivinar claves: 10 fallos bloquean ese número 10 minutos.
    var cache = CacheService.getScriptCache();
    var llave = 'fallos_' + (Number(pedido.numero) || reconocer(pedido.persona || ''));
    var fallos = Number(cache.get(llave) || 0);
    var conClave = pedido.accion === 'ingresar' || pedido.accion === 'elegir';
    if (conClave && fallos >= 10) return json_({ ok: false, error: 'Demasiados intentos. Esperá 10 minutos.' });

    var h = hoja_();
    var jugadores = h.getDataRange().getValues().slice(1).map(function (f) {
      return { numero: Number(f[0]), nombre: f[1], apellido: f[2], pin: f[3], elegido: descifrar_(Number(f[0]), f[4]) };
    });

    respuesta = procesar(jugadores, pedido, hash_, azar_);
    if (conClave && respuesta.error === 'Nombre o clave incorrectos.') cache.put(llave, String(fallos + 1), 600);

    if (respuesta.ok && (pedido.accion === 'registrar' || pedido.accion === 'elegir')) {
      var filas = jugadores.map(function (j) { return [j.numero, j.nombre, j.apellido, j.pin, cifrar_(j.numero, j.elegido)]; });
      h.getRange(2, 1, filas.length, 5).setValues(filas);
    }
  } catch (err) {
    respuesta = { ok: false, error: 'Error del servidor. Probá de nuevo.' };
  } finally {
    candado.releaseLock();
  }
  return json_(respuesta);
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
