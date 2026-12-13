import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const ADMIN_REDIRECT_URL = 'https://atlas85-coder.github.io/audiojuegos/es/admin-contacto/';
const authCallback = (() => {
  const params = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  hashParams.forEach((value, key) => {
    if (!params.has(key)) params.set(key, value);
  });
  return {
    present: ['code', 'access_token', 'error', 'error_code', 'error_description'].some((key) => params.has(key)),
    error: params.get('error_code') || params.get('error') || params.get('error_description') || ''
  };
})();

function removeAuthCallbackFromAddressBar() {
  const url = new URL(window.location.href);
  ['code', 'access_token', 'refresh_token', 'token_type', 'expires_in', 'expires_at', 'error', 'error_code', 'error_description', 'provider_token', 'provider_refresh_token'].forEach((key) => {
    url.searchParams.delete(key);
  });
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  ['code', 'access_token', 'refresh_token', 'token_type', 'expires_in', 'expires_at', 'error', 'error_code', 'error_description', 'provider_token', 'provider_refresh_token'].forEach((key) => {
    hash.delete(key);
  });
  url.hash = hash.toString() ? `#${hash.toString()}` : '';
  window.history.replaceState(window.history.state, document.title, url);
}

const supabase = createClient(
  'https://ilzdgjecfiajxnftpiws.supabase.co',
  'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F',
  {
    auth: {
      detectSessionInUrl: true,
      // Email clients often open links in a separate browser context without the PKCE verifier.
      // Implicit callbacks return the short-lived sign-in session in the URL fragment instead.
      flowType: 'implicit'
    }
  }
);

const $ = (id) => document.getElementById(id);
const loginSection = $('acceso');
const panel = $('panel');
const loginMessage = $('mensaje-acceso');
const panelMessage = $('mensaje-panel');
const ticketList = $('lista-tickets');
const ticketDetail = $('detalle-ticket');
let tickets = [];
let selectedTicketId = null;
let currentFilter = 'todos';
let searchText = '';
let adminUser = null;
let verifiedUserId = null;

function setMessage(element, text, isError = false) {
  element.textContent = text || '';
  element.dataset.error = isError ? 'true' : 'false';
}

function formatDate(value) {
  if (!value) return 'Fecha desconocida';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function node(tag, className = '', text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function statusText(value) {
  return ({ abierto: 'Abierto', en_revision: 'En revisión', resuelto: 'Resuelto', cerrado: 'Cerrado' })[value] || 'Abierto';
}

function showLogin(text = '', isError = false) {
  verifiedUserId = null;
  adminUser = null;
  panel.hidden = true;
  loginSection.hidden = false;
  setMessage(loginMessage, text, isError);
}

async function checkAdminSession(session) {
  if (!session) {
    showLogin();
    return;
  }
  if (verifiedUserId === session.user.id) return;

  setMessage(loginMessage, 'Comprobando autorización…');
  const { data: authorized, error } = await supabase.rpc('is_atlas_ticket_admin');
  if (error || authorized !== true) {
    await supabase.auth.signOut();
    showLogin('Esta cuenta no está autorizada para leer ni responder mensajes de Audiojuegos.', true);
    return;
  }

  adminUser = session.user;
  verifiedUserId = session.user.id;
  loginSection.hidden = true;
  panel.hidden = false;
  $('correo-sesion').textContent = session.user.email || 'Sesión autorizada';
  await loadTickets();
}

$('form-acceso').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('correo-admin').value.trim().toLowerCase();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  setMessage(loginMessage, 'Enviando el enlace de acceso…');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: ADMIN_REDIRECT_URL, shouldCreateUser: false }
  });
  button.disabled = false;
  if (error) {
    setMessage(loginMessage, 'No se pudo enviar el enlace. Comprueba el correo e inténtalo de nuevo.', true);
    return;
  }
  setMessage(loginMessage, 'Si el correo corresponde a una cuenta autorizada, recibirá un enlace de acceso. Revisa también el correo no deseado.');
});

$('cerrar-sesion').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) {
    setMessage(panelMessage, 'No se pudo cerrar la sesión. Inténtalo otra vez.', true);
    return;
  }
  showLogin('Sesión cerrada.');
});

$('actualizar-tickets').addEventListener('click', () => { void loadTickets(); });
$('buscar-ticket').addEventListener('input', (event) => {
  searchText = event.currentTarget.value.trim().toLocaleLowerCase('es-MX');
  renderTickets();
});
document.querySelectorAll('[data-filtro]').forEach((button) => {
  button.addEventListener('click', () => {
    currentFilter = button.dataset.filtro;
    document.querySelectorAll('[data-filtro]').forEach((filter) => {
      filter.setAttribute('aria-pressed', String(filter === button));
    });
    renderTickets();
  });
});

function updateCounts() {
  $('total-tickets').textContent = String(tickets.length);
  $('abiertos-tickets').textContent = String(tickets.filter((ticket) => ticket.estado === 'abierto').length);
  $('revision-tickets').textContent = String(tickets.filter((ticket) => ticket.estado === 'en_revision').length);
  $('resueltos-tickets').textContent = String(tickets.filter((ticket) => ['resuelto', 'cerrado'].includes(ticket.estado)).length);
}

async function loadTickets() {
  if (!verifiedUserId) return;
  setMessage(panelMessage, 'Cargando mensajes…');
  ticketList.setAttribute('aria-busy', 'true');
  const { data, error } = await supabase
    .from('tickets')
    .select('id, usuario_id, nombre_usuario, titulo, descripcion, version_juego, estado, creado_en')
    .eq('version_juego', 'Web Audiojuegos')
    .order('creado_en', { ascending: false });
  ticketList.setAttribute('aria-busy', 'false');
  if (error) {
    setMessage(panelMessage, 'No se pudieron cargar los mensajes. Comprueba la conexión e inténtalo otra vez.', true);
    return;
  }

  tickets = data || [];
  updateCounts();
  setMessage(panelMessage, 'Bandeja actualizada.');
  renderTickets();

  if (selectedTicketId !== null && tickets.some((ticket) => String(ticket.id) === String(selectedTicketId))) {
    await openTicket(selectedTicketId);
  } else if (tickets.length > 0) {
    await openTicket(tickets[0].id);
  } else {
    showNoSelection('Todavía no hay mensajes de contacto.');
  }
}

function filteredTickets() {
  return tickets.filter((ticket) => {
    const matchesFilter = currentFilter === 'todos'
      || (currentFilter === 'abierto' && ticket.estado === 'abierto')
      || (currentFilter === 'en_revision' && ticket.estado === 'en_revision')
      || (currentFilter === 'resuelto' && ticket.estado === 'resuelto')
      || (currentFilter === 'cerrado' && ticket.estado === 'cerrado');
    const haystack = [ticket.id, ticket.titulo, ticket.descripcion, ticket.nombre_usuario]
      .join(' ').toLocaleLowerCase('es-MX');
    return matchesFilter && haystack.includes(searchText);
  });
}

function renderTickets() {
  ticketList.replaceChildren();
  const matches = filteredTickets();
  $('sin-tickets').hidden = matches.length > 0;
  matches.forEach((ticket) => {
    const button = node('button', 'admin-ticket');
    button.type = 'button';
    button.setAttribute('aria-current', String(String(ticket.id) === String(selectedTicketId)));
    button.addEventListener('click', () => { void openTicket(ticket.id); });
    const chip = node('span', 'admin-chip', statusText(ticket.estado));
    chip.classList.add('admin-contacto-chip');
    chip.dataset.status = ticket.estado;
    button.append(chip, node('strong', '', ticket.titulo || `Mensaje #${ticket.id}`));
    button.append(node('span', '', `#${ticket.id} · ${ticket.nombre_usuario || 'Sin nombre'} · ${formatDate(ticket.creado_en)}`));
    button.append(node('span', 'admin-preview', ticket.descripcion || 'Sin texto.'));
    ticketList.append(button);
  });
}

function showNoSelection(text) {
  ticketDetail.replaceChildren();
  const empty = node('div', 'admin-sin-seleccion');
  empty.append(node('span', '', '✉'), node('h2', '', text), node('p', '', 'Selecciona un mensaje de la bandeja para leerlo y responder.'));
  ticketDetail.append(empty);
}

async function openTicket(ticketId) {
  selectedTicketId = ticketId;
  const ticket = tickets.find((item) => String(item.id) === String(ticketId));
  if (!ticket) return;
  renderTickets();
  ticketDetail.setAttribute('aria-busy', 'true');
  ticketDetail.replaceChildren(node('p', 'admin-mensaje', 'Cargando conversación…'));
  const { data: replies, error } = await supabase
    .from('ticket_respuestas')
    .select('id, ticket_id, usuario_id, nombre_usuario, texto, creado_en')
    .eq('ticket_id', ticket.id)
    .order('creado_en', { ascending: true });
  ticketDetail.setAttribute('aria-busy', 'false');
  if (error) {
    ticketDetail.replaceChildren(node('p', 'admin-mensaje', 'No se pudo cargar la conversación. Intenta actualizar la bandeja.'));
    return;
  }
  renderTicketDetails(ticket, replies || []);
}

function renderTicketDetails(ticket, replies) {
  ticketDetail.replaceChildren();
  const title = node('h2', '', ticket.titulo || `Mensaje #${ticket.id}`);
  const metadata = node('p', 'admin-datos', `Mensaje #${ticket.id} · ${ticket.nombre_usuario || 'Sin nombre'} · ${formatDate(ticket.creado_en)}`);
  const description = node('div', 'admin-descripcion', ticket.descripcion || 'El mensaje no tiene contenido.');

  const stateForm = node('form', 'admin-estado');
  const stateLabel = node('label', '', 'Estado:');
  const stateSelect = document.createElement('select');
  stateSelect.id = `estado-ticket-${ticket.id}`;
  stateLabel.htmlFor = stateSelect.id;
  [['abierto', 'Abierto'], ['en_revision', 'En revisión'], ['resuelto', 'Resuelto'], ['cerrado', 'Cerrado']].forEach(([value, label]) => {
    const option = node('option', '', label);
    option.value = value;
    option.selected = ticket.estado === value;
    stateSelect.append(option);
  });
  const saveState = node('button', 'admin-boton-secundario', 'Guardar estado');
  saveState.type = 'submit';
  stateForm.append(stateLabel, stateSelect, saveState);
  stateForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    saveState.disabled = true;
    const { error } = await supabase.from('tickets').update({ estado: stateSelect.value }).eq('id', ticket.id);
    saveState.disabled = false;
    if (error) {
      setMessage(panelMessage, 'No se pudo actualizar el estado. Inténtalo otra vez.', true);
      return;
    }
    ticket.estado = stateSelect.value;
    updateCounts();
    renderTickets();
    setMessage(panelMessage, 'Estado actualizado.');
  });

  const threadHeading = node('h3', '', `Conversación (${replies.length})`);
  const thread = node('div', 'admin-hilo');
  if (!replies.length) thread.append(node('p', 'admin-mensaje', 'Aún no hay respuestas.'));
  replies.forEach((reply) => {
    const card = node('article', 'admin-mensaje-hilo');
    const header = node('header');
    const date = node('time', '', formatDate(reply.creado_en));
    date.dateTime = reply.creado_en;
    header.append(node('strong', '', reply.nombre_usuario || 'Usuario'), date);
    card.append(header, node('p', '', reply.texto || ''));
    thread.append(card);
  });

  const replyForm = node('form', 'admin-respuesta');
  const replyLabel = node('label', '', 'Escribe tu respuesta');
  const textarea = document.createElement('textarea');
  textarea.id = `respuesta-ticket-${ticket.id}`;
  textarea.name = 'respuesta';
  textarea.required = true;
  textarea.minLength = 10;
  textarea.maxLength = 5000;
  textarea.setAttribute('aria-describedby', `ayuda-respuesta-${ticket.id}`);
  replyLabel.htmlFor = textarea.id;
  const help = node('p', 'contacto-ayuda', 'Escribe entre 10 y 5000 caracteres. La persona verá la respuesta en su página de Contacto.');
  help.id = `ayuda-respuesta-${ticket.id}`;
  const replyError = node('p', 'admin-mensaje');
  replyError.setAttribute('role', 'status');
  replyError.setAttribute('aria-live', 'polite');
  const send = node('button', 'boton', 'Enviar respuesta');
  send.type = 'submit';
  replyForm.append(replyLabel, textarea, help, replyError, send);
  replyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = textarea.value.trim();
    if (text.length < 10) {
      textarea.setAttribute('aria-invalid', 'true');
      textarea.focus();
      replyError.textContent = 'Escribe una respuesta de al menos 10 caracteres.';
      return;
    }
    send.disabled = true;
    replyError.textContent = 'Enviando respuesta…';
    const { error } = await supabase.from('ticket_respuestas').insert({
      ticket_id: ticket.id,
      usuario_id: adminUser.id,
      nombre_usuario: 'Administración',
      texto: text
    });
    send.disabled = false;
    if (error) {
      replyError.textContent = 'No se pudo enviar la respuesta. Inténtalo de nuevo.';
      return;
    }
    setMessage(panelMessage, 'Respuesta enviada.');
    await openTicket(ticket.id);
  });
  textarea.addEventListener('input', () => textarea.removeAttribute('aria-invalid'));

  ticketDetail.append(title, metadata, description, stateForm, threadHeading, thread, replyForm);
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT') {
    showLogin('Sesión cerrada.');
  } else if (['SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event) && session) {
    // Deja que termine el callback interno de Auth antes de hacer llamadas a Supabase.
    window.setTimeout(() => { void checkAdminSession(session); }, 0);
  }
});

async function start() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (authCallback.present) removeAuthCallbackFromAddressBar();
  if (error) {
    showLogin('No se pudo completar el acceso. Solicita un enlace nuevo y vuelve a abrirlo.', true);
    return;
  }
  if (!session && authCallback.present) {
    const expired = /expired|invalid|otp_expired/i.test(authCallback.error);
    showLogin(
      expired
        ? 'El enlace ya venció o fue utilizado. Solicita uno nuevo y abre el correo más reciente.'
        : 'No se pudo completar el acceso desde el correo. Solicita un enlace nuevo y vuelve a abrirlo.',
      true
    );
    return;
  }
  await checkAdminSession(session);
}

void start();
