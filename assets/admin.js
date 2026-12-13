import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

const SUPABASE_URL = 'https://ilzdgjecfiajxnftpiws.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F';
const ADMIN_REDIRECT_URL = 'https://atlas85-coder.github.io/audiojuegos/es/admin/';
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const $ = (id) => document.getElementById(id);
const loginSection = $('acceso');
const dashboard = $('panel');
const loginFeedback = $('mensaje-acceso');
const panelFeedback = $('mensaje-panel');
const ticketsList = $('lista-tickets');
const ticketDetail = $('detalle-ticket');
let tickets = [];
let selectedTicketId = null;
let currentFilter = 'todos';
let searchText = '';
let signedInUser = null;
let verifiedUserId = null;

function message(element, text, isError = false) {
  element.textContent = text || '';
  if (isError) element.dataset.error = 'true';
  else delete element.dataset.error;
}

function formatDate(value) {
  if (!value) return 'Fecha desconocida';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function showLogin(text = '') {
  verifiedUserId = null;
  signedInUser = null;
  dashboard.hidden = true;
  loginSection.hidden = false;
  message(loginFeedback, text);
}

async function checkAdminSession(session) {
  if (!session) {
    showLogin();
    return;
  }
  if (verifiedUserId === session.user.id) return;

  message(loginFeedback, 'Verificando permisos…');
  const { data: allowed, error } = await supabase.rpc('is_atlas_ticket_admin');
  if (error || allowed !== true) {
    await supabase.auth.signOut();
    showLogin('Esta cuenta no está autorizada para administrar los reportes.');
    return;
  }

  signedInUser = session.user;
  verifiedUserId = session.user.id;
  loginSection.hidden = true;
  dashboard.hidden = false;
  $('correo-sesion').textContent = session.user.email || 'Sesión de administrador';
  await loadTickets();
}

$('form-acceso').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = $('correo-admin').value.trim().toLowerCase();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  message(loginFeedback, 'Enviando el enlace de acceso…');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: ADMIN_REDIRECT_URL, shouldCreateUser: false },
  });
  button.disabled = false;
  if (error) {
    message(loginFeedback, 'No se pudo enviar el enlace. Inténtalo de nuevo más tarde.', true);
    return;
  }
  message(loginFeedback, 'Si esa dirección está autorizada, recibirás un enlace de acceso por correo. Revisa también el correo no deseado.');
});

$('cerrar-sesion').addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();
  if (error) message(panelFeedback, 'No se pudo cerrar la sesión. Inténtalo otra vez.', true);
});

$('actualizar-tickets').addEventListener('click', () => loadTickets());
$('buscar-ticket').addEventListener('input', (event) => {
  searchText = event.target.value.trim().toLocaleLowerCase('es-MX');
  renderTickets();
});
document.querySelectorAll('[data-filtro]').forEach((button) => {
  button.addEventListener('click', () => {
    currentFilter = button.dataset.filtro;
    document.querySelectorAll('[data-filtro]').forEach((filterButton) => {
      filterButton.setAttribute('aria-pressed', String(filterButton === button));
    });
    renderTickets();
  });
});

async function loadTickets() {
  message(panelFeedback, 'Cargando reportes…');
  const { data, error } = await supabase
    .from('cosechador_tickets')
    .select('id, usuario_id, nombre_usuario, titulo, descripcion, version_juego, estado, creado_en')
    .order('creado_en', { ascending: false });

  if (error) {
    message(panelFeedback, 'No se pudieron cargar los reportes. Comprueba la conexión e inténtalo otra vez.', true);
    return;
  }

  tickets = data || [];
  $('total-tickets').textContent = String(tickets.length);
  $('abiertos-tickets').textContent = String(tickets.filter((ticket) => ticket.estado !== 'resuelto').length);
  $('resueltos-tickets').textContent = String(tickets.filter((ticket) => ticket.estado === 'resuelto').length);
  message(panelFeedback, 'Reportes actualizados.');
  renderTickets();

  if (selectedTicketId !== null && tickets.some((ticket) => ticket.id === selectedTicketId)) {
    await openTicket(selectedTicketId);
  } else if (tickets.length > 0 && selectedTicketId === null) {
    await openTicket(tickets[0].id);
  } else if (tickets.length === 0) {
    showNoSelection('Todavía no hay reportes.');
  }
}

function filteredTickets() {
  return tickets.filter((ticket) => {
    const matchesFilter = currentFilter === 'todos'
      || (currentFilter === 'abierto' && ticket.estado !== 'resuelto')
      || (currentFilter === 'resuelto' && ticket.estado === 'resuelto');
    const haystack = [ticket.id, ticket.titulo, ticket.descripcion, ticket.nombre_usuario, ticket.version_juego]
      .join(' ').toLocaleLowerCase('es-MX');
    return matchesFilter && haystack.includes(searchText);
  });
}

function renderTickets() {
  ticketsList.replaceChildren();
  const matches = filteredTickets();
  $('sin-tickets').hidden = matches.length > 0;

  matches.forEach((ticket) => {
    const button = node('button', 'admin-ticket');
    button.type = 'button';
    button.setAttribute('aria-current', String(ticket.id === selectedTicketId));
    button.addEventListener('click', () => openTicket(ticket.id));

    const status = node('span', 'admin-chip', ticket.estado === 'resuelto' ? 'Resuelto' : 'Abierto');
    status.dataset.status = ticket.estado === 'resuelto' ? 'resuelto' : 'abierto';
    button.append(status, node('strong', '', ticket.titulo || `Reporte #${ticket.id}`));
    button.append(node('span', '', `#${ticket.id} · ${ticket.nombre_usuario || 'Sin nombre'} · ${formatDate(ticket.creado_en)}`));
    button.append(node('span', 'admin-preview', ticket.descripcion || 'Sin descripción.'));
    button.append(node('span', '', `Versión ${ticket.version_juego || 'no indicada'}`));
    ticketsList.append(button);
  });
}

function showNoSelection(text) {
  ticketDetail.replaceChildren();
  const empty = node('div', 'admin-sin-seleccion');
  empty.append(node('span', '', '✉'), node('h2', '', text), node('p', '', 'El detalle y las respuestas aparecerán aquí.'));
  ticketDetail.append(empty);
}

async function openTicket(ticketId) {
  selectedTicketId = ticketId;
  const ticket = tickets.find((item) => item.id === ticketId);
  if (!ticket) return;
  renderTickets();
  ticketDetail.replaceChildren(node('p', 'admin-mensaje', 'Cargando conversación…'));

  const { data: replies, error } = await supabase
    .from('cosechador_ticket_respuestas')
    .select('id, ticket_id, usuario_id, nombre_usuario, texto, creado_en')
    .eq('ticket_id', ticket.id)
    .order('creado_en', { ascending: true });

  if (error) {
    ticketDetail.replaceChildren(node('p', 'admin-mensaje', 'No se pudo cargar la conversación. Intenta actualizar los reportes.'));
    return;
  }
  renderTicketDetails(ticket, replies || []);
}

function renderTicketDetails(ticket, replies) {
  ticketDetail.replaceChildren();
  const title = node('h2', '', ticket.titulo || `Reporte #${ticket.id}`);
  const metadata = node('p', 'admin-datos', `Reporte #${ticket.id} · ${ticket.nombre_usuario || 'Sin nombre'} · Versión ${ticket.version_juego || 'no indicada'} · ${formatDate(ticket.creado_en)}`);
  const description = node('div', 'admin-descripcion', ticket.descripcion || 'El reporte no incluye descripción.');
  const stateForm = node('form', 'admin-estado');
  const stateLabel = node('label', '', 'Estado:');
  const stateSelect = node('select');
  stateSelect.setAttribute('aria-label', 'Estado del reporte');
  [['abierto', 'Abierto'], ['resuelto', 'Resuelto']].forEach(([value, label]) => {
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
    const { error } = await supabase.from('cosechador_tickets').update({ estado: stateSelect.value }).eq('id', ticket.id);
    saveState.disabled = false;
    if (error) {
      message(panelFeedback, 'No se pudo actualizar el estado. Inténtalo de nuevo.', true);
      return;
    }
    ticket.estado = stateSelect.value;
    message(panelFeedback, 'Estado actualizado.');
    $('abiertos-tickets').textContent = String(tickets.filter((item) => item.estado !== 'resuelto').length);
    $('resueltos-tickets').textContent = String(tickets.filter((item) => item.estado === 'resuelto').length);
    renderTickets();
  });

  const threadHeading = node('h3', '', `Conversación (${replies.length})`);
  const thread = node('div', 'admin-hilo');
  if (replies.length === 0) thread.append(node('p', 'admin-mensaje', 'Todavía no hay respuestas.'));
  replies.forEach((reply) => {
    const card = node('article', 'admin-mensaje-hilo');
    const header = node('header');
    header.append(node('strong', '', reply.nombre_usuario || 'Usuario'), node('time', '', formatDate(reply.creado_en)));
    card.append(header, node('p', '', reply.texto || ''));
    thread.append(card);
  });

  const replyForm = node('form', 'admin-respuesta');
  const replyLabel = node('label', '', 'Responder al reporte');
  const textarea = node('textarea');
  textarea.required = true;
  textarea.maxLength = 8000;
  textarea.placeholder = 'Escribe una respuesta para la persona…';
  const send = node('button', 'boton', 'Enviar respuesta');
  send.type = 'submit';
  replyForm.append(replyLabel, textarea, send);
  replyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!signedInUser) return;
    const text = textarea.value.trim();
    if (!text) return;
    send.disabled = true;
    message(panelFeedback, 'Enviando respuesta…');
    const { error } = await supabase.from('cosechador_ticket_respuestas').insert({
      ticket_id: ticket.id,
      usuario_id: signedInUser.id,
      nombre_usuario: 'Administración',
      texto: text,
    });
    send.disabled = false;
    if (error) {
      message(panelFeedback, 'No se pudo enviar la respuesta. Inténtalo de nuevo.', true);
      return;
    }
    message(panelFeedback, 'Respuesta enviada.');
    await openTicket(ticket.id);
  });

  ticketDetail.append(title, metadata, description, stateForm, threadHeading, thread, replyForm);
}

supabase.auth.onAuthStateChange((_event, session) => {
  window.setTimeout(() => { void checkAdminSession(session); }, 0);
});

const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
if (sessionError) showLogin('No se pudo comprobar la sesión. Actualiza la página e inténtalo otra vez.');
else await checkAdminSession(sessionData.session);
