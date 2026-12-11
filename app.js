(function () {
  var $ = function (id) { return document.getElementById(id); };
  var CLAVE = 'amigo-invisible-prueba';
  var RECORDADO = 'amigo-invisible-yo';
  var sesion = null, registrando = true, reloj = null, enCurso = false;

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

  function ocupado(si) {
    enCurso = si;
    document.body.style.cursor = si ? 'wait' : '';
    $('enviar').disabled = $('girar').disabled = si;
  }

  function enviar(pedido, alOk) {
    if (enCurso) return;
    ocupado(true);
    $('aviso').textContent = '';
    api(pedido).then(function (r) {
      ocupado(false);
      if (r.ok) return alOk(r);
      $('aviso').textContent = r.error;
      // Si el juego se reinició, el dato guardado ya no sirve: volver al registro.
      if (r.error === 'Nombre o clave incorrectos.' && recordado()) {
        recordar(null); sesion = null; $('acceso').hidden = false; $('reintentar').hidden = true;
      }
    }).catch(function () {
      ocupado(false);
      $('aviso').textContent = 'Sin conexión. Probá de nuevo.';
    });
  }

  // ---- Ruleta: solo muestra el número que ya sorteó el servidor.
  var COLORES = ['#c8102e', '#146b3a', '#d98e04'];

  function dibujar(numeros) {
    var svg = $('rueda'), paso = 2 * Math.PI / numeros.length;
    svg.style.transition = 'none';
    svg.style.transform = 'rotate(0deg)';
    svg.textContent = '';
    function crear(tipo, atributos) {
      var e = document.createElementNS('http://www.w3.org/2000/svg', tipo);
      for (var k in atributos) e.setAttribute(k, atributos[k]);
      svg.appendChild(e);
      return e;
    }
    function punto(a, r) { return (r * Math.sin(a)).toFixed(2) + ' ' + (-r * Math.cos(a)).toFixed(2); }
    numeros.forEach(function (n, i) {
      var color = COLORES[i % 3 === 0 && i === numeros.length - 1 ? 1 : i % 3];
      if (numeros.length === 1) crear('circle', { r: 96, fill: color });
      else crear('path', { d: 'M0 0 L' + punto(i * paso, 96) + ' A96 96 0 0 1 ' + punto((i + 1) * paso, 96) + 'Z', fill: color, stroke: '#fff8ee', 'stroke-width': 1.5 });
      var xy = punto((i + 0.5) * paso, 68).split(' ');
      crear('text', { x: xy[0], y: xy[1], fill: '#fff', 'font-size': 20, 'font-weight': 800, 'text-anchor': 'middle', 'dominant-baseline': 'central' }).textContent = n;
    });
    crear('circle', { r: 14, fill: '#fff8ee' });
  }

  function girar(numeros, numero, alTerminar) {
    var grados = 360 / numeros.length;
    var margen = (Math.random() - 0.5) * grados * 0.7; // solo cambia dónde frena dentro de la porción
    var destino = 360 * 6 - (numeros.indexOf(numero) + 0.5) * grados + margen;
    var svg = $('rueda');
    svg.getBoundingClientRect();
    svg.style.transition = '';
    svg.style.transform = 'rotate(' + destino + 'deg)';
    enCurso = true;
    $('girar').disabled = true;
    setTimeout(function () { ocupado(false); alTerminar(); }, 4700);
  }

  function todos(total) {
    var l = [];
    for (var i = 1; i <= total; i++) l.push(i);
    return l;
  }

  function pantalla(cual) {
    ['acceso', 'sorteo', 'resultado'].forEach(function (id) { $(id).hidden = id !== cual; });
    $('reintentar').hidden = true;
  }

  // Primer sorteo: el número propio.
  function sortearNumero(datos) {
    var libres;
    api({ accion: 'estado' }).then(function (e) {
      libres = todos(e.total).filter(function (n) { return e.ocupados.indexOf(n) === -1; });
      pantalla('sorteo');
      $('saludo').textContent = 'Hola ' + datos.persona + '.';
      $('tituloRuleta').textContent = 'Girá para sacar tu número';
      $('salio').textContent = '';
      $('girar').textContent = 'Girar la ruleta';
      dibujar(libres);
      $('girar').onclick = function () {
        enviar({ accion: 'registrar', persona: datos.persona, pin: datos.pin }, function (r) {
          sesion = { numero: r.yo.numero, pin: datos.pin };
          recordar(sesion);
          if (libres.indexOf(r.yo.numero) === -1) { libres = todos(r.total); dibujar(libres); }
          girar(libres, r.yo.numero, function () {
            $('salio').textContent = '¡Tu número es el ' + r.yo.numero + '!';
            $('girar').textContent = 'Seguir';
            $('girar').onclick = function () { mostrar(r); };
          });
        });
      };
    }).catch(function () { $('aviso').textContent = 'Sin conexión. Probá de nuevo.'; });
  }

  function mostrar(r) {
    var yo = r.yo, saludo = 'Hola ' + yo.nombre + ', sos el número ' + yo.numero + '.';
    recordar(sesion);
    clearInterval(reloj);
    $('saludo').textContent = $('saludo2').textContent = saludo;
    if (yo.elegido) return resultado(r);

    // Segundo sorteo: el amigo invisible.
    var posibles = todos(r.total).filter(function (n) { return r.bloqueados.indexOf(n) === -1; });
    pantalla('sorteo');
    $('tituloRuleta').textContent = 'Girá para sortear a quién le regalás';
    $('salio').textContent = '';
    $('girar').textContent = 'Girar la ruleta';
    dibujar(posibles);
    $('girar').onclick = function () {
      enviar({ accion: 'elegir', numero: sesion.numero, pin: sesion.pin }, function (s) {
        // Si otros jugaron mientras tanto, se redibuja para incluir el número sorteado.
        if (posibles.indexOf(s.yo.elegido) === -1) { posibles = todos(s.total); dibujar(posibles); }
        girar(posibles, s.yo.elegido, function () {
          $('salio').textContent = '¡Salió el ' + s.yo.elegido + '!';
          $('girar').textContent = 'Ver quién es';
          $('girar').onclick = function () { resultado(s); };
        });
      });
    };
  }

  function resultado(r) {
    var yo = r.yo;
    pantalla('resultado');
    var caja = $('revelado');
    caja.textContent = '';
    var texto = document.createElement('p');
    var grande = document.createElement('div');
    grande.className = 'nombre';
    if (r.destino) {
      texto.textContent = 'Le tenés que regalar a:';
      grande.textContent = r.destino;
    } else {
      texto.textContent = 'Salió el número ' + yo.elegido + ', que todavía no se registró. Cuando lo haga, su nombre aparece acá.';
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
    var pin = $('pin').value, texto = $('persona').value.trim();
    if (!texto) { $('aviso').textContent = 'Escribí tu nombre y apellido.'; return; }
    if (!/^\d{4}$/.test(pin)) { $('aviso').textContent = 'La clave debe tener 4 dígitos.'; return; }
    if (!registrando) {
      return enviar({ accion: 'ingresar', persona: texto, pin: pin }, function (r) {
        sesion = { numero: r.yo.numero, pin: pin };
        mostrar(r);
      });
    }
    enviar({ accion: 'buscar', persona: texto }, function (r) {
      if (confirm('¿Sos ' + r.persona + '?')) sortearNumero({ persona: r.persona, pin: pin });
    });
  };

  $('cambiar').onclick = function () {
    registrando = !registrando;
    $('tituloAcceso').textContent = registrando ? 'Registrate para participar' : 'Volver a ver mi resultado';
    $('enviar').textContent = registrando ? 'Participar' : 'Entrar';
    $('cambiar').textContent = registrando ? 'Ya me registré' : 'Quiero registrarme';
    $('aviso').textContent = '';
  };

  $('actualizar').onclick = refrescar;
  $('reintentar').onclick = refrescar;
  $('prueba').hidden = !!API_URL;

  sesion = recordado();
  if (sesion) {
    // Ya está registrado en este dispositivo: va directo a su pantalla.
    $('acceso').hidden = true;
    $('reintentar').hidden = false;
    refrescar();
  }
})();
