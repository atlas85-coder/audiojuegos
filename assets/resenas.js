/* Reseñas con calificación para las páginas de juego (Atlas Software).
   Módulo clásico sin dependencias: habla directo con la API REST de Supabase
   mediante fetch (mismos endpoints que usa assets/admin.js).
   Todos los textos visibles llegan desde cada página de idioma: atributos
   data-* del elemento <section id="resenas"> y su bloque JSON con la clase
   "resenas-textos". Este archivo no contiene traducciones ni duplica lógica
   por idioma. Escapado de datos de usuarios siempre con textContent. */

(function () {
  'use strict';

  /* Misma URL y llave publishable que assets/admin.js (son públicas por diseño).
     Una página puede sobrescribirlas con data-supabase-url / data-supabase-llave. */
  var SUPABASE_URL_DEFECTO = 'https://qoeduyelasnlqaqrhcpf.supabase.co';
  var SUPABASE_LLAVE_DEFECTO = 'sb_publishable_AhZ9wdYSoT2IEL-6LrdfaQ_AB2z40zU';

  var MAX_NOMBRE = 40;
  var MAX_COMENTARIO = 1000;
  var POR_TANDA = 10;

  var seccion = document.querySelector('section#resenas');
  if (!seccion) return;

  /* ---------- configuración desde la página ---------- */
  var T = {};
  try {
    var bloque = seccion.querySelector('script.resenas-textos');
    if (bloque) T = JSON.parse(bloque.textContent) || {};
  } catch (_) { T = {}; }
  if (!T || typeof T !== 'object') T = {};

  var idioma = seccion.getAttribute('data-idioma') || 'es';
  var juego = seccion.getAttribute('data-juego') || 'cosechador';
  var locale = document.documentElement.lang || idioma;
  var supaUrl = (seccion.getAttribute('data-supabase-url') || SUPABASE_URL_DEFECTO).replace(/\/+$/, '');
  var supaLlave = seccion.getAttribute('data-supabase-llave') || SUPABASE_LLAVE_DEFECTO;

  function texto(clave, defecto) {
    return typeof T[clave] === 'string' && T[clave] ? T[clave] : defecto;
  }

  function fmt(plantilla, vars) {
    return String(plantilla).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
    });
  }

  function esSingular(n) {
    try {
      if (typeof Intl !== 'undefined' && Intl.PluralRules) {
        return new Intl.PluralRules(locale).select(n) === 'one';
      }
    } catch (_) {}
    return n === 1;
  }

  function num(n, minD, maxD) {
    try {
      return new Intl.NumberFormat(locale, { minimumFractionDigits: minD, maximumFractionDigits: maxD }).format(n);
    } catch (_) { return String(n); }
  }

  function textoEstrellas(n) {
    if (esSingular(n)) return fmt(texto('estrellasUna', '1 estrella'), { n: n });
    return fmt(texto('estrellasVarias', '{n} estrellas'), { n: n });
  }

  function textoCalificacion(n) {
    if (esSingular(n) && T.calificacionUna) return fmt(T.calificacionUna, { n: n });
    return fmt(texto('calificacion', '{n} de 5 estrellas'), { n: n });
  }

  function textoFecha(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
    } catch (_) {
      return d.toLocaleDateString();
    }
  }

  /* Identificador del dispositivo: UUID aleatorio guardado en localStorage.
     Sin localStorage la página igual funciona (identificador por sesión). */
  function uuid() {
    try {
      if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    } catch (_) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function dispositivo() {
    if (dispositivo.id) return dispositivo.id;
    var clave = 'audiojuegos-dispositivo';
    var id = null;
    try {
      id = localStorage.getItem(clave);
      if (!id || !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id)) {
        id = uuid();
        try { localStorage.setItem(clave, id); } catch (_) {}
      }
    } catch (_) {
      id = uuid();
    }
    dispositivo.id = id;
    return id;
  }

  /* ---------- API REST de Supabase ---------- */
  function api(ruta, opciones) {
    opciones = opciones || {};
    var cabeceras = { apikey: supaLlave, Authorization: 'Bearer ' + supaLlave };
    var extra = opciones.cabeceras || {};
    for (var k in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, k)) cabeceras[k] = extra[k];
    }
    return fetch(supaUrl + ruta, {
      method: opciones.metodo || 'GET',
      headers: cabeceras,
      body: opciones.cuerpo
    }).then(function (respuesta) {
      return respuesta.json().catch(function () { return null; }).then(function (cuerpo) {
        if (!respuesta.ok) {
          var error = new Error('HTTP ' + respuesta.status);
          error.status = respuesta.status;
          error.cuerpo = cuerpo;
          throw error;
        }
        return cuerpo;
      });
    });
  }

  function apiResumen() {
    return api('/rest/v1/resenas_resumen?juego=eq.' + encodeURIComponent(juego) + '&select=promedio,total');
  }

  function apiPagina(desde) {
    return api('/rest/v1/resenas?juego=eq.' + encodeURIComponent(juego) +
      '&select=estrellas,nombre,comentario,idioma,creada&order=creada.desc' +
      '&limit=' + POR_TANDA + '&offset=' + desde);
  }

  /* ---------- construcción de la interfaz ---------- */
  var resumenLinea = document.getElementById('resumen-resenas'); /* dentro de la sección Descarga */

  var resumenEl = document.createElement('p');
  resumenEl.className = 'resenas-resumen';

  var graciasEl = document.createElement('p');
  graciasEl.className = 'resenas-gracias';
  graciasEl.id = 'resenas-gracias';
  graciasEl.setAttribute('role', 'status');
  graciasEl.setAttribute('tabindex', '-1');

  var listaEl = document.createElement('div');
  listaEl.className = 'resenas-lista';

  var accionesEl = document.createElement('div');
  accionesEl.className = 'resenas-acciones';

  var btnVerMas = document.createElement('button');
  btnVerMas.type = 'button';
  btnVerMas.className = 'boton-secundario';
  btnVerMas.id = 'resenas-ver-mas';
  btnVerMas.hidden = true;
  btnVerMas.textContent = texto('verMas', 'Ver más');

  var btnCalificar = document.createElement('button');
  btnCalificar.type = 'button';
  btnCalificar.className = 'boton';
  btnCalificar.id = 'resenas-calificar';
  btnCalificar.textContent = texto('calificar', 'Calificar este juego');
  btnCalificar.disabled = true; /* se habilita si la API responde */

  accionesEl.appendChild(btnVerMas);
  accionesEl.appendChild(btnCalificar);

  /* Diálogo nativo con el formulario */
  var dialog = document.createElement('dialog');
  dialog.className = 'resenas-dialog';
  dialog.id = 'resenas-dialog';

  var form = document.createElement('form');
  form.id = 'resenas-form';

  var fieldset = document.createElement('fieldset');
  var legend = document.createElement('legend');
  legend.id = 'resenas-leyenda';
  legend.textContent = texto('leyenda', 'Calificación');
  fieldset.appendChild(legend);

  var estrellasDiv = document.createElement('div');
  estrellasDiv.className = 'resenas-estrellas';
  for (var i = 1; i <= 5; i++) {
    var etiqueta = document.createElement('label');
    var radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'resenas-estrellas';
    radio.value = String(i);
    if (i === 1) radio.required = true; /* el grupo es obligatorio */
    var txt = document.createElement('span');
    txt.textContent = textoEstrellas(i);
    etiqueta.appendChild(radio);
    etiqueta.appendChild(txt);
    estrellasDiv.appendChild(etiqueta);
  }
  fieldset.appendChild(estrellasDiv);
  form.appendChild(fieldset);

  var campoNombre = document.createElement('p');
  campoNombre.className = 'resenas-campo';
  var labelNombre = document.createElement('label');
  labelNombre.setAttribute('for', 'resenas-nombre');
  labelNombre.textContent = texto('nombreEtiqueta', 'Nombre');
  var inputNombre = document.createElement('input');
  inputNombre.type = 'text';
  inputNombre.id = 'resenas-nombre';
  inputNombre.name = 'nombre';
  inputNombre.maxLength = MAX_NOMBRE;
  inputNombre.autocomplete = 'name';
  campoNombre.appendChild(labelNombre);
  campoNombre.appendChild(inputNombre);
  form.appendChild(campoNombre);

  var campoComentario = document.createElement('p');
  campoComentario.className = 'resenas-campo';
  var labelComentario = document.createElement('label');
  labelComentario.setAttribute('for', 'resenas-comentario');
  labelComentario.textContent = texto('comentarioEtiqueta', 'Comentario');
  var textarea = document.createElement('textarea');
  textarea.id = 'resenas-comentario';
  textarea.name = 'comentario';
  textarea.rows = 4;
  textarea.maxLength = MAX_COMENTARIO;
  textarea.setAttribute('aria-describedby', 'resenas-contador');
  var contador = document.createElement('span');
  contador.id = 'resenas-contador';
  contador.className = 'resenas-contador';
  contador.setAttribute('aria-live', 'polite');
  contador.textContent = '0/' + MAX_COMENTARIO;
  textarea.addEventListener('input', function () {
    contador.textContent = String(textarea.value.length) + '/' + MAX_COMENTARIO;
  });
  campoComentario.appendChild(labelComentario);
  campoComentario.appendChild(textarea);
  campoComentario.appendChild(contador);
  form.appendChild(campoComentario);

  /* Honeypot: si este campo viene lleno, la reseña se descarta sin avisar. */
  var trampa = document.createElement('div');
  trampa.className = 'resenas-trampa';
  trampa.setAttribute('aria-hidden', 'true');
  var labelTrampa = document.createElement('label');
  labelTrampa.setAttribute('for', 'resenas-web');
  labelTrampa.textContent = texto('trampaEtiqueta', 'Sitio web');
  var inputTrampa = document.createElement('input');
  inputTrampa.type = 'text';
  inputTrampa.id = 'resenas-web';
  inputTrampa.name = 'web';
  inputTrampa.tabIndex = -1;
  inputTrampa.autocomplete = 'off';
  trampa.appendChild(labelTrampa);
  trampa.appendChild(inputTrampa);
  form.appendChild(trampa);

  var estadoForm = document.createElement('p');
  estadoForm.className = 'resenas-estado';
  estadoForm.id = 'resenas-form-estado';
  estadoForm.setAttribute('role', 'status');
  form.appendChild(estadoForm);

  var accionesDialog = document.createElement('div');
  accionesDialog.className = 'resenas-acciones';
  var btnEnviar = document.createElement('button');
  btnEnviar.type = 'submit';
  btnEnviar.className = 'boton';
  btnEnviar.id = 'resenas-enviar';
  btnEnviar.textContent = texto('enviar', 'Enviar reseña');
  var btnCancelar = document.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.className = 'boton-secundario';
  btnCancelar.id = 'resenas-cancelar';
  btnCancelar.textContent = texto('cancelar', 'Cancelar');
  accionesDialog.appendChild(btnEnviar);
  accionesDialog.appendChild(btnCancelar);
  form.appendChild(accionesDialog);

  dialog.appendChild(form);
  dialog.setAttribute('aria-labelledby', 'resenas-leyenda');

  seccion.appendChild(resumenEl);
  seccion.appendChild(graciasEl);
  seccion.appendChild(listaEl);
  seccion.appendChild(accionesEl);
  seccion.appendChild(dialog);

  /* ---------- lista de reseñas ---------- */
  function crearResena(r) {
    var art = document.createElement('article');
    art.className = 'resena';

    var est = document.createElement('p');
    est.className = 'resena-estrellas';
    est.textContent = textoCalificacion(Number(r.estrellas));
    art.appendChild(est);

    var meta = document.createElement('p');
    meta.className = 'resena-meta';
    var nom = document.createElement('span');
    nom.className = 'resena-nombre';
    var nombre = r.nombre && String(r.nombre).trim();
    nom.textContent = nombre ? String(r.nombre).trim() : texto('anonimo', 'Anónimo');
    meta.appendChild(nom);
    var sep = document.createElement('span');
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = ' · ';
    meta.appendChild(sep);
    var fecha = document.createElement('time');
    if (r.creada) fecha.setAttribute('datetime', String(r.creada));
    fecha.textContent = textoFecha(r.creada);
    meta.appendChild(fecha);
    art.appendChild(meta);

    if (r.comentario && String(r.comentario).trim()) {
      var com = document.createElement('p');
      com.className = 'resena-comentario';
      com.textContent = String(r.comentario); /* textContent: escapado seguro */
      art.appendChild(com);
    }
    return art;
  }

  function mostrarResenas(filas, agregar) {
    if (!agregar) {
      listaEl.textContent = '';
      mostradas = 0;
      if (!filas.length) {
        var vacio = document.createElement('p');
        vacio.className = 'resenas-vacio';
        vacio.textContent = texto('listaVacia', 'Aún no hay reseñas. Sé la primera persona en calificar.');
        listaEl.appendChild(vacio);
        return;
      }
    }
    for (var i = 0; i < filas.length; i++) listaEl.appendChild(crearResena(filas[i]));
    mostradas += filas.length;
  }

  /* ---------- resumen (promedio y total en texto) ---------- */
  function renderResumen(resumen) {
    var total = resumen && resumen.total;
    if (!total) {
      resumenEl.textContent = '';
      if (resumenLinea) {
        resumenLinea.textContent = '';
        var a0 = document.createElement('a');
        a0.href = '#resenas';
        a0.textContent = texto('sinResenasLinea', 'Aún sin reseñas');
        resumenLinea.appendChild(a0);
        resumenLinea.hidden = false;
      }
      return;
    }
    var nTotal = num(total, 0, 0);
    var nPromedio = num(Number(resumen.promedio), 0, 1);
    resumenEl.textContent = esSingular(total)
      ? fmt(texto('resumenTextoUna', '{promedio} de 5 estrellas, {total} reseña'), { promedio: nPromedio, total: nTotal })
      : fmt(texto('resumenTexto', '{promedio} de 5 estrellas, {total} reseñas'), { promedio: nPromedio, total: nTotal });
    if (resumenLinea) {
      resumenLinea.textContent = '';
      var a1 = document.createElement('a');
      a1.href = '#resenas';
      a1.textContent = esSingular(total)
        ? fmt(texto('lineaResumenUna', '{promedio} de 5 · {total} reseña'), { promedio: nPromedio, total: nTotal })
        : fmt(texto('lineaResumen', '{promedio} de 5 · {total} reseñas'), { promedio: nPromedio, total: nTotal });
      resumenLinea.appendChild(a1);
      resumenLinea.hidden = false;
    }
  }

  /* ---------- carga ---------- */
  var mostradas = 0;
  var disponible = false;

  function marcarNoDisponible() {
    disponible = false;
    btnCalificar.disabled = true;
    btnVerMas.hidden = true;
    resumenEl.textContent = '';
    if (resumenLinea) resumenLinea.hidden = true;
    listaEl.textContent = '';
    var p = document.createElement('p');
    p.className = 'resenas-vacio';
    p.textContent = texto('noDisponible', 'Las reseñas no están disponibles por ahora.');
    listaEl.appendChild(p);
  }

  function recargar() {
    return Promise.all([
      apiResumen().then(
        function (datos) { return { ok: true, datos: (datos && datos[0]) || null }; },
        function () { return { ok: false }; }
      ),
      apiPagina(0).then(
        function (datos) { return { ok: true, datos: datos || [] }; },
        function () { return { ok: false }; }
      )
    ]).then(function (r) {
      if (!r[1].ok) { marcarNoDisponible(); return false; }
      disponible = true;
      btnCalificar.disabled = false;
      mostrarResenas(r[1].datos, false);
      btnVerMas.hidden = r[1].datos.length < POR_TANDA;
      if (r[0].ok) renderResumen(r[0].datos);
      else if (resumenLinea) resumenLinea.hidden = true;
      return true;
    });
  }

  btnVerMas.addEventListener('click', function () {
    if (!disponible || btnVerMas.disabled) return;
    btnVerMas.disabled = true;
    apiPagina(mostradas).then(function (filas) {
      mostrarResenas(filas || [], true);
      btnVerMas.hidden = (filas || []).length < POR_TANDA;
    }).catch(function () {
      /* sin más páginas o fallo puntual: se conserva lo ya cargado */
    }).then(function () {
      btnVerMas.disabled = false;
    });
  });

  /* ---------- diálogo ---------- */
  var enfocarBotonAlCerrar = true;

  btnCalificar.addEventListener('click', function () {
    if (!disponible) return;
    form.reset();
    contador.textContent = '0/' + MAX_COMENTARIO;
    estadoForm.className = 'resenas-estado';
    estadoForm.textContent = '';
    btnEnviar.disabled = false;
    graciasEl.textContent = '';
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  });

  btnCancelar.addEventListener('click', function () {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  });

  dialog.addEventListener('close', function () {
    if (enfocarBotonAlCerrar) btnCalificar.focus();
    enfocarBotonAlCerrar = true;
  });

  function cerrarTrasExito() {
    enfocarBotonAlCerrar = false;
    estadoForm.textContent = '';
    if (typeof dialog.close === 'function') { if (dialog.open) dialog.close(); }
    else dialog.removeAttribute('open');
    graciasEl.textContent = texto('gracias', '¡Gracias por tu reseña!');
    recargar();
    graciasEl.focus();
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!disponible) return;

    var elegida = form.querySelector('input[name="resenas-estrellas"]:checked');
    if (!elegida) return; /* la validación nativa lo impide; defensa extra */

    /* Honeypot lleno: se descarta la reseña sin avisar (éxito simulado). */
    if (inputTrampa.value) {
      cerrarTrasExito();
      return;
    }

    estadoForm.className = 'resenas-estado';
    estadoForm.textContent = texto('enviando', 'Enviando reseña…');
    btnEnviar.disabled = true;

    var nombre = inputNombre.value.trim().slice(0, MAX_NOMBRE);
    var comentario = textarea.value.trim().slice(0, MAX_COMENTARIO);

    api('/rest/v1/resenas', {
      metodo: 'POST',
      cabeceras: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      cuerpo: JSON.stringify({
        juego: juego,
        estrellas: parseInt(elegida.value, 10),
        nombre: nombre || null,
        comentario: comentario || null,
        idioma: idioma,
        dispositivo: dispositivo()
      })
    }).then(function () {
      cerrarTrasExito();
    }).catch(function (error) {
      btnEnviar.disabled = false;
      if (error && error.status === 409) {
        estadoForm.textContent = texto('yaCalificaste', 'Ya calificaste este juego');
      } else {
        estadoForm.className = 'resenas-estado error';
        estadoForm.textContent = texto('errorEnvio', 'No se pudo enviar la reseña. Inténtalo de nuevo más tarde.');
      }
    });
  });

  /* primera carga */
  recargar();
})();
