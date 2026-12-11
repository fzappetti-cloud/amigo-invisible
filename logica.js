// Reglas del juego. La usan el navegador (modo prueba) y Google Apps Script (modo real).
// Lista cerrada de participantes. La lista real se define solo en Apps Script (no en el repo público).
if (typeof PARTICIPANTES === 'undefined') {
  var PARTICIPANTES = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve'].map(function (n) { return 'Jugador ' + n; });
}
var TOTAL = PARTICIPANTES.length; // 3 a 9

// Reconocimiento de nombres escritos con errores.
var MINIMO_PALABRA = 0.7; // parecido mínimo del nombre y del apellido por separado
var MINIMO_TOTAL = 0.8;   // parecido promedio mínimo

function limpiar(t) {
  return String(t).normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, '').trim().replace(/\s+/g, ' ');
}

function parecido(a, b) {
  var fila = [], i, j;
  for (j = 0; j <= b.length; j++) fila[j] = j;
  for (i = 1; i <= a.length; i++) {
    var diag = fila[0];
    fila[0] = i;
    for (j = 1; j <= b.length; j++) {
      var arriba = fila[j];
      fila[j] = Math.min(arriba + 1, fila[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = arriba;
    }
  }
  return 1 - fila[b.length] / Math.max(a.length, b.length, 1);
}

// Devuelve el participante que coincide, o null si ninguno alcanza o hay dos casi iguales.
function reconocer(texto) {
  var escrito = limpiar(texto);
  var puntos = PARTICIPANTES.map(function (p) {
    var real = limpiar(p).split(' ');
    var nombre = real[0], apellido = real.slice(1).join(' ');
    var partes = escrito.split(' ');
    var mejor = 0;
    // Sin espacios ("francozappetti"): se exige un parecido mayor.
    var junto = parecido(escrito.replace(/ /g, ''), (nombre + apellido).replace(/ /g, ''));
    if (junto >= 0.9) mejor = junto;
    for (var c = 1; c < partes.length; c++) {
      var x = partes.slice(0, c).join(' '), y = partes.slice(c).join(' ');
      [[x, y], [y, x]].forEach(function (o) { // admite "apellido nombre"
        var n = parecido(o[0], nombre), a = parecido(o[1], apellido);
        if (n >= MINIMO_PALABRA && a >= MINIMO_PALABRA && (n + a) / 2 >= MINIMO_TOTAL) mejor = Math.max(mejor, (n + a) / 2);
      });
    }
    return { p: p, v: mejor };
  }).sort(function (a, b) { return b.v - a.v; });
  if (!puntos[0].v || (puntos[1] && puntos[0].v - puntos[1].v < 0.05)) return null;
  return puntos[0].p;
}

function procesar(jugadores, pedido, hash) {
  function fallo(msg) { return { ok: false, error: msg }; }
  function buscar(n) { return jugadores.filter(function (j) { return j.numero === n; })[0]; }

  function completo(j) { return j.nombre + ' ' + j.apellido; }

  function estado(yo) {
    var r = { ok: true, total: TOTAL, ocupados: jugadores.map(function (j) { return j.numero; }) };
    if (!yo) return r;
    var elegidos = jugadores.map(function (j) { return j.elegido; }).filter(Boolean);
    r.yo = { nombre: yo.nombre, apellido: yo.apellido, numero: yo.numero, elegido: yo.elegido || null };
    r.bloqueados = [];
    for (var n = 1; n <= TOTAL; n++) {
      if (!yo.elegido && !valido(yo, n, elegidos)) r.bloqueados.push(n);
    }
    if (yo.elegido) {
      var d = buscar(yo.elegido);
      r.destino = d ? d.nombre + ' ' + d.apellido : null;
    }
    return r;
  }

  // Un número sirve si no es el propio, está libre y no deja al último jugador solo consigo mismo.
  function valido(yo, n, elegidos) {
    if (n === yo.numero || elegidos.indexOf(n) !== -1) return false;
    var faltanElegir = [], libres = [];
    for (var i = 1; i <= TOTAL; i++) {
      var j = buscar(i);
      if (i !== yo.numero && !(j && j.elegido)) faltanElegir.push(i);
      if (i !== n && elegidos.indexOf(i) === -1) libres.push(i);
    }
    return !(faltanElegir.length === 1 && faltanElegir[0] === libres[0]);
  }

  if (pedido.accion === 'estado') return estado(null);

  if (pedido.accion === 'buscar') {
    var hallado = reconocer(pedido.persona || '');
    return hallado ? { ok: true, persona: hallado } : fallo('No encontré ese nombre en la lista. Escribí nombre y apellido.');
  }

  var numero = Number(pedido.numero);
  var pin = String(pedido.pin || '');
  if (!(numero >= 1 && numero <= TOTAL && numero % 1 === 0)) return fallo('Elegí un número del 1 al ' + TOTAL + '.');
  if (!/^\d{4}$/.test(pin)) return fallo('La clave debe tener 4 dígitos.');

  if (pedido.accion === 'registrar') {
    var persona = reconocer(pedido.persona || '');
    if (!persona) return fallo('No encontré ese nombre en la lista. Escribí nombre y apellido.');
    if (buscar(numero)) return fallo('El número ' + numero + ' ya está ocupado. Elegí otro libre.');
    if (jugadores.some(function (j) { return completo(j) === persona; })) {
      return fallo('Esa persona ya está registrada. Usá "Ya me registré".');
    }
    var corte = persona.indexOf(' ');
    var nombre = persona.slice(0, corte), apellido = persona.slice(corte + 1);
    var nuevo = { numero: numero, nombre: nombre, apellido: apellido, pin: hash(numero + ':' + pin), elegido: null };
    jugadores.push(nuevo);
    return estado(nuevo);
  }

  var yo = buscar(numero);
  if (!yo || yo.pin !== hash(numero + ':' + pin)) return fallo('Número o clave incorrectos.');

  if (pedido.accion === 'ingresar') return estado(yo);

  if (pedido.accion === 'elegir') {
    if (yo.elegido) return fallo('Ya elegiste. Solo se puede una vez.');
    var n = Number(pedido.elegido);
    var tomados = jugadores.map(function (j) { return j.elegido; }).filter(Boolean);
    if (!(n >= 1 && n <= TOTAL && n % 1 === 0) || !valido(yo, n, tomados)) return fallo('Ese número no está disponible. Elegí otro.');
    yo.elegido = n;
    return estado(yo);
  }
  return fallo('Acción desconocida.');
}

if (typeof module !== 'undefined') module.exports = { procesar: procesar, reconocer: reconocer, setTotal: function (t) { TOTAL = t; } };
