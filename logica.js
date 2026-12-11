// Reglas del juego. La usan el navegador (modo prueba) y Google Apps Script (modo real).
var TOTAL = 9; // Cantidad EXACTA de jugadores (3 a 9). Cambiar acá antes de empezar.

function procesar(jugadores, pedido, hash) {
  function fallo(msg) { return { ok: false, error: msg }; }
  function buscar(n) { return jugadores.filter(function (j) { return j.numero === n; })[0]; }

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

  var numero = Number(pedido.numero);
  var pin = String(pedido.pin || '');
  if (!(numero >= 1 && numero <= TOTAL && numero % 1 === 0)) return fallo('Elegí un número del 1 al ' + TOTAL + '.');
  if (!/^\d{4}$/.test(pin)) return fallo('La clave debe tener 4 dígitos.');

  if (pedido.accion === 'registrar') {
    var nombre = String(pedido.nombre || '').trim();
    var apellido = String(pedido.apellido || '').trim();
    var letras = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' .-]{1,39}$/;
    if (!letras.test(nombre) || !letras.test(apellido)) return fallo('Escribí nombre y apellido (solo letras).');
    if (buscar(numero)) return fallo('El número ' + numero + ' ya está ocupado. Elegí otro libre.');
    var repetido = jugadores.some(function (j) {
      return (j.nombre + ' ' + j.apellido).toLowerCase() === (nombre + ' ' + apellido).toLowerCase();
    });
    if (repetido) return fallo('Esa persona ya está registrada. Usá "Ya me registré".');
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

if (typeof module !== 'undefined') module.exports = { procesar: procesar, setTotal: function (t) { TOTAL = t; } };
