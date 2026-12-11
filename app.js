(function () {
  var $ = function (id) { return document.getElementById(id); };
  var CLAVE = 'amigo-invisible-prueba';
  var sesion = null, numero = null, registrando = true, ocupados = [], total = TOTAL, reloj = null, enCurso = false;

  var RECORDADO = 'amigo-invisible-yo';
  function recordar(v) {
    try { v ? localStorage.setItem(RECORDADO, JSON.stringify(v)) : localStorage.removeItem(RECORDADO); } catch (e) {}
  }
  function recordado() { try { return JSON.parse(localStorage.getItem(RECORDADO)); } catch (e) { return null; } }

  function leer() { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch (e) { return []; } }

  function api(pedido) {
    if (!API_URL) {
      var jugadores = leer();
      var r = procesar(jugadores, pedido, function (t) { return btoa(t); });
      try { localStorage.setItem(CLAVE, JSON.stringify(jugadores)); } catch (e) {}
      return Promise.resolve(r);
    }
    // text/plain evita la consulta previa CORS, que Apps Script no responde.
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(pedido) })
      .then(function (r) { return r.json(); });
  }

  function enviar(pedido, alOk) {
    if (enCurso) return;
    enCurso = true;
    $('aviso').textContent = '';
    document.body.style.cursor = 'wait';
    api(pedido).then(function (r) {
      if (r.ok) return alOk(r);
      $('aviso').textContent = r.error;
      // Si el juego se reinició, el dato guardado ya no sirve: volver al registro.
      if (r.error === 'Número o clave incorrectos.' && recordado()) { recordar(null); sesion = null; $('acceso').hidden = false; $('reintentar').hidden = true; }
      cargarOcupados();
    }).catch(function () {
      $('aviso').textContent = 'Sin conexión. Probá de nuevo.';
    }).then(function () { enCurso = false; document.body.style.cursor = ''; });
  }

  function grilla(caja, deshabilitado, alTocar, marcado) {
    caja.textContent = '';
    for (var i = 1; i <= total; i++) (function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = n;
      b.disabled = deshabilitado(n);
      b.setAttribute('aria-pressed', n === marcado);
      b.onclick = function () { alTocar(n); };
      caja.appendChild(b);
    })(i);
  }

  function pintarPropios() {
    grilla($('propios'),
      function (n) { return registrando && ocupados.indexOf(n) !== -1; },
      function (n) { numero = n; pintarPropios(); },
      numero);
  }

  function cargarOcupados() {
    api({ accion: 'estado' }).then(function (r) {
      if (!r.ok) return;
      ocupados = r.ocupados; total = r.total;
      if (registrando && ocupados.indexOf(numero) !== -1) numero = null;
      pintarPropios();
      pintarNombres(r.disponibles || []);
    }).catch(function () { $('aviso').textContent = 'No se pudo conectar con el servidor.'; });
  }

  function pintarNombres(nombres) {
    var lista = $('persona'), antes = lista.value;
    lista.textContent = '';
    [''].concat(nombres).forEach(function (n) {
      var o = document.createElement('option');
      o.value = n;
      o.textContent = n || 'Elegí tu nombre';
      lista.appendChild(o);
    });
    lista.value = nombres.indexOf(antes) !== -1 ? antes : '';
  }

  function mostrar(r) {
    var yo = r.yo, saludo = 'Hola ' + yo.nombre + ', sos el número ' + yo.numero + '.';
    total = r.total;
    $('reintentar').hidden = true;
    $('acceso').hidden = true;
    recordar(sesion);
    $('tablero').hidden = !!yo.elegido;
    $('resultado').hidden = !yo.elegido;
    $('saludo').textContent = $('saludo2').textContent = saludo;
    clearInterval(reloj);
    if (!yo.elegido) {
      grilla($('destinos'),
        function (n) { return r.bloqueados.indexOf(n) !== -1; },
        function (n) {
          if (!confirm('¿Elegís el número ' + n + '? No se puede cambiar.')) return;
          enviar({ accion: 'elegir', numero: sesion.numero, pin: sesion.pin, elegido: n }, mostrar);
        });
      return;
    }
    var caja = $('revelado');
    caja.textContent = '';
    var texto = document.createElement('p');
    var grande = document.createElement('div');
    grande.className = 'nombre';
    if (r.destino) {
      texto.textContent = 'Le tenés que regalar a:';
      grande.textContent = r.destino;
    } else {
      texto.textContent = 'El número ' + yo.elegido + ' todavía no se registró. Cuando lo haga, su nombre aparece acá.';
      grande.textContent = '⏳';
      reloj = setInterval(refrescar, 20000);
    }
    caja.appendChild(texto);
    caja.appendChild(grande);
    $('actualizar').hidden = !!r.destino;
  }

  function refrescar() {
    if (sesion) enviar({ accion: 'ingresar', numero: sesion.numero, pin: sesion.pin }, mostrar);
  }

  $('acceso').onsubmit = function (e) {
    e.preventDefault();
    if (registrando && !$('persona').value) { $('aviso').textContent = 'Elegí tu nombre.'; return; }
    if (!numero) { $('aviso').textContent = 'Elegí tu número.'; return; }
    var pin = $('pin').value;
    enviar({ accion: registrando ? 'registrar' : 'ingresar', numero: numero, pin: pin, persona: $('persona').value },
      function (r) { sesion = { numero: numero, pin: pin }; mostrar(r); });
  };

  $('cambiar').onclick = function () {
    registrando = !registrando; numero = null;
    $('datos').hidden = !registrando;
    $('tituloAcceso').textContent = registrando ? 'Registrate para participar' : 'Volver a ver mi resultado';
    $('enviar').textContent = registrando ? 'Participar' : 'Entrar';
    $('cambiar').textContent = registrando ? 'Ya me registré' : 'Quiero registrarme';
    $('aviso').textContent = '';
    pintarPropios();
  };

  $('actualizar').onclick = refrescar;
  $('reintentar').onclick = refrescar;

  $('prueba').hidden = !!API_URL;
  pintarPropios();
  sesion = recordado();
  if (sesion) {
    // Ya está registrado en este dispositivo: va directo a su pantalla, sin formulario.
    $('acceso').hidden = true;
    $('reintentar').hidden = false;
    refrescar();
  } else {
    cargarOcupados();
  }
})();
