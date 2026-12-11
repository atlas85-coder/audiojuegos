import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://ilzdgjecfiajxnftpiws.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { detectSessionInUrl: true, flowType: 'pkce' }
});

const $ = (selector) => document.querySelector(selector);
const form = $('form[data-form]');
const status = $('#estado');
const errorSummary = $('#resumen-error');
const accountBase = new URL('../es/cuenta/', import.meta.url);
const accountUrl = (page = '') => new URL(page, accountBase).href;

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

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validUsername(value) {
  return /^[\p{L}\p{N}_-]{3,24}$/u.test(value);
}

function announceFocusOnError() {
  form?.addEventListener('submit', () => clearMessages());
}
announceFocusOnError();

const page = document.body.dataset.page;

if (page === 'registro') {
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    const username = form.elements.nombre_usuario.value.trim();
    if (!validEmail(email)) return showError('Escribe un correo electrónico válido.', 'email');
    if (password.length < 6) return showError('La contraseña debe tener al menos 6 caracteres.', 'password');
    if (!validUsername(username)) return showError('Usa entre 3 y 24 letras o números. También puedes usar guion y guion bajo, sin espacios.', 'nombre_usuario');

    setBusy(true, 'Creando cuenta…');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { nombre_usuario: username }, emailRedirectTo: accountUrl('') }
    });
    setBusy(false);
    if (error) return showError(errorMessage(error));
    if (data.session) {
      showStatus('Tu cuenta está lista. Ya has iniciado sesión.');
      window.location.assign(accountUrl('perfil/'));
    } else {
      showStatus('Si el registro se completó, recibirás un correo con los siguientes pasos. Revisa también la carpeta de correo no deseado.');
      form.reset();
    }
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
    window.location.assign(accountUrl('perfil/'));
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
      $('#campo-nueva-contrasena')?.focus();
    }
  };
  enableIfRecoverySession();
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
      recoveryReady = true;
      showStatus('Enlace válido. Escribe tu nueva contraseña.');
      $('#campo-nueva-contrasena')?.focus();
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
  async function loadProfile() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      window.location.replace(accountUrl('iniciar-sesion/'));
      return;
    }
    emailOutput.textContent = user.email || 'No disponible';
    usernameOutput.textContent = user.user_metadata?.nombre_usuario || 'Sin nombre de usuario';
    const usernameInput = form?.elements.namedItem('nombre_usuario');
    if (usernameInput) usernameInput.value = user.user_metadata?.nombre_usuario || '';
  }
  loadProfile();

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessages();
    const username = form.elements.nombre_usuario.value.trim();
    if (!validUsername(username)) return showError('Usa entre 3 y 24 letras o números. También puedes usar guion y guion bajo, sin espacios.', 'nombre_usuario');
    setBusy(true, 'Guardando…');
    const { error } = await supabase.auth.updateUser({ data: { nombre_usuario: username } });
    setBusy(false);
    if (error) return showError(errorMessage(error));
    usernameOutput.textContent = username;
    showStatus('Tu nombre de usuario se actualizó.');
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
