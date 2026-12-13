import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://ilzdgjecfiajxnftpiws.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { detectSessionInUrl: true, flowType: 'pkce' }
});
window.audiojuegosSupabase = supabase;

const $ = (selector) => document.querySelector(selector);
const form = $('form[data-form]');
const status = $('#estado');
const errorSummary = $('#resumen-error');
const accountBase = new URL('../es/cuenta/', import.meta.url);
const accountUrl = (page = '') => new URL(page, accountBase).href;

function postLoginUrl() {
  const fallback = accountUrl('perfil/');
  const next = new URLSearchParams(window.location.search).get('next');
  if (!next) return fallback;
  try {
    const requested = new URL(next, window.location.origin);
    const siteRoot = new URL('../../', accountBase);
    if (requested.origin === siteRoot.origin && requested.pathname.startsWith(siteRoot.pathname)) {
      return requested.href;
    }
  } catch (_) {}
  return fallback;
}

function showStatus(message, type = 'success') {
  if (!status) return;
  status.textContent = message;
  status.className = `mensaje mensaje-${type}`;
  status.hidden = !message;
}

function showError(message, fieldName) {
  showStatus(message, 'error');
  if (errorSummary) {
    errorSummary.textContent = message;
    errorSummary.hidden = false;
  }
  if (fieldName) {
    const field = form?.elements.namedItem(fieldName);
    if (field && typeof field.focus === 'function') {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  } else if (errorSummary) {
    errorSummary.focus();
  }
}

function clearMessages() {
  showStatus('');
  if (errorSummary) {
    errorSummary.textContent = '';
    errorSummary.hidden = true;
  }
  form?.querySelectorAll('[aria-invalid="true"]').forEach((field) => field.removeAttribute('aria-invalid'));
}

function setBusy(busy, buttonText) {
  const button = form?.querySelector('button[type="submit"]');
  if (button) {
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? buttonText : button.dataset.originalText;
  }
}

function errorMessage(error) {
  const message = error?.message || '';
  if (/invalid login credentials/i.test(message)) return 'El correo o la contraseña no son correctos.';
  if (/user already registered/i.test(message)) return 'Ya existe una cuenta con ese correo. Prueba a iniciar sesión.';
  if (/password should be at least/i.test(message)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/email not confirmed/i.test(message)) return 'Confirma tu correo antes de iniciar sesión.';
  if (/rate limit|too many requests/i.test(message)) return 'Has hecho demasiados intentos. Espera un momento y vuelve a probar.';
  return 'No se pudo completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.';
}

function usernameSaveError(error) {
  const message = `${error?.message || ''} ${error?.code || ''}`;
  if (/duplicate key|unique constraint|23505|database error (saving|creating) new user/i.test(message)) {
    return 'Ese nombre de usuario ya está ocupado. Prueba con otro.';
  }
  return errorMessage(error);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function normalizeUsername(value) {
  return value.trim().toLowerCase();
}

function validUsername(value) {
  return /^[\p{L}\p{N}_-]{3,24}$/u.test(value);
}

function announceFocusOnError() {
  form?.addEventListener('submit', () => clearMessages());
}
announceFocusOnError();

const page = document.body.dataset.page;

let registrationSessionCreated = false;

if (page === 'registro') {
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const username = form.elements.nombre_usuario.value.trim().normalize('NFC');
    if (!validEmail(email)) return showError('Escribe un correo electrónico válido.', 'email');
    if (password.length < 6) return showError('La contraseña debe tener al menos 6 caracteres.', 'password');
    if (!validUsername(username)) return showError('Usa entre 3 y 24 letras o números. También puedes usar guion y guion bajo, sin espacios.', 'nombre_usuario');

    setBusy(true, 'Creando cuenta…');
    let { data: { session } } = await supabase.auth.getSession();
    if (session && session.user.email?.toLowerCase() !== email.toLowerCase()) {
      setBusy(false);
      return showError('Hay otra cuenta abierta en este navegador. Cierra sesión antes de crear una cuenta distinta.');
    }

    if (!session && !registrationSessionCreated) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { nombre_usuario_pendiente: username },
          emailRedirectTo: accountUrl('')
        }
      });
      if (error) {
        setBusy(false);
        return showError(errorMessage(error));
      }
      session = data.session;
      if (!session) {
        setBusy(false);
        showStatus('La cuenta se creó. Si se solicita confirmar el correo, abre el enlace y luego inicia sesión para terminar de elegir tu nombre público.');
        form.reset();
        return;
      }
      registrationSessionCreated = true;
    }

    if (!session) {
      setBusy(false);
      return showError('Inicia sesión para terminar de elegir tu nombre de usuario.');
    }

    const { data: reserved, error: reserveError } = await supabase.rpc('reservar_nombre_usuario', {
      p_nombre_usuario: username
    });
    if (reserveError) {
      setBusy(false);
      return showError(errorMessage(reserveError));
    }
    if (!reserved) {
      setBusy(false);
      return showError('Ese nombre de usuario ya está ocupado. La cuenta ya se creó; prueba con otro nombre.', 'nombre_usuario');
    }

    const { error: updateError } = await supabase.auth.updateUser({
      data: { nombre_usuario: username, nombre_usuario_pendiente: null }
    });
    if (updateError) {
      await supabase.rpc('liberar_nombre_usuario', { p_nombre_usuario: username });
      setBusy(false);
      return showError(usernameSaveError(updateError), 'nombre_usuario');
    }
    await supabase.rpc('limpiar_nombres_usuario', { p_nombre_usuario: username });
    setBusy(false);
    showStatus('Tu cuenta está lista. Ya has iniciado sesión.');
    window.location.assign(postLoginUrl());
  });
}

if (page === 'iniciar-sesion') {
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!validEmail(email)) return showError('Escribe un correo electrónico válido.', 'email');
    if (!password) return showError('Escribe tu contraseña.', 'password');
    setBusy(true, 'Iniciando sesión…');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return showError(errorMessage(error));
    window.location.assign(postLoginUrl());
  });
}

if (page === 'recuperar') {
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const email = form.elements.email.value.trim();
    if (!validEmail(email)) return showError('Escribe un correo electrónico válido.', 'email');
    setBusy(true, 'Enviando…');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: accountUrl('restablecer/')
    });
    setBusy(false);
    if (error) return showError(errorMessage(error));
    showStatus('Si hay una cuenta asociada a ese correo, recibirás un enlace para cambiar la contraseña. Revisa también la carpeta de correo no deseado.');
    form.reset();
  });
}

if (page === 'restablecer') {
  let recoveryReady = false;
  const enableIfRecoverySession = async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      recoveryReady = true;
      showStatus('Enlace válido. Escribe tu nueva contraseña.');
      $('#nueva-contrasena')?.focus();
    }
  };
  enableIfRecoverySession();
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
      recoveryReady = true;
      showStatus('Enlace válido. Escribe tu nueva contraseña.');
      $('#nueva-contrasena')?.focus();
    }
  });
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const password = form.elements.password.value;
    const confirmation = form.elements.confirmar_contrasena.value;
    if (password.length < 6) return showError('La contraseña debe tener al menos 6 caracteres.', 'password');
    if (password !== confirmation) return showError('Las contraseñas no coinciden.', 'confirmar_contrasena');
    if (!recoveryReady) return showError('El enlace no es válido o ya venció. Solicita otro enlace para cambiar tu contraseña.');
    setBusy(true, 'Guardando…');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return showError(errorMessage(error));
    showStatus('Tu contraseña se cambió correctamente. Ya puedes iniciar sesión con ella.');
    form.reset();
    await supabase.auth.signOut();
  });
}

if (page === 'perfil') {
  const emailOutput = $('#correo-actual');
  const usernameOutput = $('#nombre-actual');
  let currentUsername = '';
  async function loadProfile() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      window.location.replace(accountUrl('iniciar-sesion/'));
      return;
    }
    emailOutput.textContent = user.email || 'No disponible';
    currentUsername = user.user_metadata?.nombre_usuario || '';
    usernameOutput.textContent = currentUsername || 'Sin nombre de usuario';
    const usernameInput = form?.elements.namedItem('nombre_usuario');
    if (usernameInput) usernameInput.value = currentUsername || user.user_metadata?.nombre_usuario_pendiente || '';
    if (!currentUsername && user.user_metadata?.nombre_usuario_pendiente) {
      showStatus('Tu cuenta todavía no tiene un nombre público. Revisa el nombre propuesto y guárdalo para terminar.');
    }
  }
  loadProfile();

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const username = form.elements.nombre_usuario.value.trim().normalize('NFC');
    if (!validUsername(username)) return showError('Usa entre 3 y 24 letras o números. También puedes usar guion y guion bajo, sin espacios.', 'nombre_usuario');
    setBusy(true, 'Revisando nombre…');
    const { data: reserved, error: reserveError } = await supabase.rpc('reservar_nombre_usuario', {
      p_nombre_usuario: username
    });
    if (reserveError) {
      setBusy(false);
      return showError(errorMessage(reserveError));
    }
    if (!reserved) {
      setBusy(false);
      return showError('Ese nombre de usuario ya está ocupado. Prueba con otro.', 'nombre_usuario');
    }

    const { error: updateError } = await supabase.auth.updateUser({
      data: { nombre_usuario: username, nombre_usuario_pendiente: null }
    });
    if (updateError) {
      if (normalizeUsername(currentUsername) !== normalizeUsername(username)) {
        await supabase.rpc('liberar_nombre_usuario', { p_nombre_usuario: username });
      }
      setBusy(false);
      return showError(usernameSaveError(updateError), 'nombre_usuario');
    }

    const { error: cleanupError } = await supabase.rpc('limpiar_nombres_usuario', {
      p_nombre_usuario: username
    });
    currentUsername = username;
    usernameOutput.textContent = username;
    setBusy(false);
    showStatus(cleanupError
      ? 'Tu nombre de usuario se actualizó. La reserva anterior se limpiará más tarde.'
      : 'Tu nombre de usuario se actualizó.');
  });

  const passwordForm = $('#form-contrasena');
  passwordForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = passwordForm.elements.password.value;
    if (password.length < 6) {
      $('#estado-contrasena').textContent = 'La contraseña debe tener al menos 6 caracteres.';
      passwordForm.elements.password.focus();
      return;
    }
    const button = passwordForm.querySelector('button[type="submit"]');
    button.disabled = true;
    const { error } = await supabase.auth.updateUser({ password });
    button.disabled = false;
    $('#estado-contrasena').textContent = error ? errorMessage(error) : 'Tu contraseña se cambió correctamente.';
    if (!error) passwordForm.reset();
  });

  $('#cerrar-sesion')?.addEventListener('click', async () => {
    const button = $('#cerrar-sesion');
    button.disabled = true;
    const { error } = await supabase.auth.signOut();
    if (error) {
      button.disabled = false;
      showStatus(errorMessage(error), 'error');
      return;
    }
    window.location.assign(accountUrl(''));
  });
}
