// Reglas del juego. La usan el navegador (modo prueba) y Google Apps Script (modo real).
// Lista cerrada de participantes. La lista real se define solo en Apps Script (no en el repo público).
if (typeof PARTICIPANTES === 'undefined') {
  var PARTICIPANTES = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return 'Jugador ' + n; });
}
var TOTAL = PARTICIPANTES.length; // 3 a 9

function procesar(jugadores, pedido, hash) {
  function fallo(msg) { return { ok: false, error: msg }; }
  function buscar(n) { return jugadores.filter(function (j) { return j.numero === n; })[0]; }

  function completo(j) { return j.nombre + ' ' + j.apellido; }

  function estado(yo) {
    var r = { ok: true, total: TOTAL, ocupados: jugadores.map(function (j) { return j.numero; }) };
    var anotados = jugadores.map(completo);
    r.disponibles = PARTICIPANTES.filter(function (p) { return anotados.indexOf(p) === -1; });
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
    var persona = String(pedido.persona || '');
    if (PARTICIPANTES.indexOf(persona) === -1) return fallo('Elegí tu nombre de la lista.');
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

if (typeof module !== 'undefined') module.exports = { procesar: procesar, setTotal: function (t) { TOTAL = t; } };
