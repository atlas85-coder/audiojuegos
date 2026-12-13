import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const supabase = createClient(
  'https://ilzdgjecfiajxnftpiws.supabase.co',
  'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F'
);
window.audiojuegosSupabase = supabase;

const $ = (selector, root = document) => root.querySelector(selector);
const accessSection = $('#contacto-acceso');
const profileSection = $('#contacto-perfil-pendiente');
const pageContent = $('#contacto-contenido');
const form = $('#form-contacto');
const submitButton = form.querySelector('button[type="submit"]');
const formError = $('#error-nuevo-mensaje');
const formStatus = $('#estado-nuevo-mensaje');
const ticketsList = $('#lista-mensajes');
const ticketsStatus = $('#estado-mis-mensajes');
let signedInUser = null;
let publicUsername = '';

function safeReturnLink(linkId, route) {
  const link = $(`#${linkId}`);
  const destination = new URL(route, window.location.href);
  destination.searchParams.set('next', window.location.href);
  link.href = destination.href;
}

safeReturnLink('contacto-iniciar-sesion', '../cuenta/iniciar-sesion/');
safeReturnLink('contacto-crear-cuenta', '../cuenta/registro/');

function announceFormStatus(text, isError = false) {
  formStatus.textContent = text;
  formStatus.hidden = !text;
  formStatus.classList.toggle('contacto-error', isError);
}

function clearFormError() {
  formError.textContent = '';
  formError.hidden = true;
  form?.querySelectorAll('[aria-invalid="true"]').forEach((field) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-errormessage');
  });
}

function showFormError(text, fieldName) {
  formError.textContent = text;
  formError.hidden = false;
  if (fieldName) {
    const field = form.elements.namedItem(fieldName);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-errormessage', 'error-nuevo-mensaje');
    field.focus();
  } else {
    formError.focus();
  }
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function formatDate(value) {
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function statusLabel(status) {
  return ({ abierto: 'Abierto', en_revision: 'En revisión', resuelto: 'Resuelto', cerrado: 'Cerrado' })[status] || 'Abierto';
}

function appendMessage(container, author, createdAt, text) {
  const article = node('article', 'contacto-respuesta');
  const heading = node('strong', '', author || 'Administración');
  const date = node('time', '', formatDate(createdAt));
  date.dateTime = createdAt;
  const content = node('p', '', text);
  article.append(heading, node('span', '', ' · '), date, content);
  container.append(article);
}

async function loadThread(ticket, details, thread, threadStatus, replyForm) {
  if (details.dataset.loaded === 'true') return;
  details.dataset.loaded = 'loading';
  threadStatus.textContent = 'Cargando conversación…';
  const { data, error } = await supabase
    .from('ticket_respuestas')
    .select('id, nombre_usuario, texto, creado_en')
    .eq('ticket_id', ticket.id)
    .order('creado_en', { ascending: true });
  if (error) {
    details.dataset.loaded = 'false';
    threadStatus.textContent = 'No pudimos cargar las respuestas. Inténtalo de nuevo.';
    return;
  }

  thread.replaceChildren();
  appendMessage(thread, ticket.nombre_usuario, ticket.creado_en, ticket.descripcion);
  (data || []).forEach((reply) => appendMessage(thread, reply.nombre_usuario, reply.creado_en, reply.texto));
  details.dataset.loaded = 'true';
  threadStatus.textContent = data?.length ? `${data.length} ${data.length === 1 ? 'respuesta' : 'respuestas'}.` : 'Todavía no hay respuestas del equipo.';
  replyForm.hidden = ticket.estado === 'cerrado';
}

function createTicketElement(ticket, openTicketId) {
  const details = node('details', 'contacto-conversacion');
  details.dataset.loaded = 'false';
  details.open = ticket.id === openTicketId;
  const summary = node('summary');
  summary.append(
    node('strong', '', ticket.titulo),
    node('span', '', `Estado: ${statusLabel(ticket.estado)} · ${formatDate(ticket.creado_en)}`)
  );

  const content = node('div', 'contacto-detalle');
  const threadStatus = node('p', 'contacto-mensaje', 'Abre la conversación para cargar los mensajes.');
  threadStatus.setAttribute('role', 'status');
  threadStatus.setAttribute('aria-live', 'polite');
  const thread = node('div', 'contacto-hilo');
  const replyForm = document.createElement('form');
  replyForm.className = 'contacto-form';
  const replyId = `respuesta-${ticket.id}`;
  const label = node('label', '', 'Responder en esta conversación');
  label.htmlFor = replyId;
  const textarea = document.createElement('textarea');
  textarea.id = replyId;
  textarea.name = 'respuesta';
  textarea.required = true;
  textarea.minLength = 10;
  textarea.maxLength = 5000;
  textarea.setAttribute('aria-describedby', `ayuda-${replyId}`);
  const help = node('p', 'contacto-ayuda', 'Escribe entre 10 y 5000 caracteres.');
  help.id = `ayuda-${replyId}`;
  const send = node('button', '', 'Enviar respuesta');
  send.type = 'submit';
  const replyStatus = node('p', 'contacto-mensaje');
  replyStatus.setAttribute('role', 'status');
  replyStatus.setAttribute('aria-live', 'polite');
  replyStatus.hidden = true;
  replyForm.hidden = true;
  textarea.addEventListener('input', () => textarea.removeAttribute('aria-invalid'));
  replyForm.append(label, textarea, help, send, replyStatus);

  replyForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = textarea.value.trim();
    if (text.length < 10) {
      textarea.setAttribute('aria-invalid', 'true');
      textarea.focus();
      replyStatus.hidden = false;
      replyStatus.textContent = 'Escribe una respuesta de al menos 10 caracteres.';
      return;
    }
    send.disabled = true;
    replyStatus.hidden = false;
    replyStatus.textContent = 'Enviando respuesta…';
    const { error } = await supabase.from('ticket_respuestas').insert({
      ticket_id: ticket.id,
      usuario_id: signedInUser.id,
      nombre_usuario: publicUsername,
      texto: text
    });
    send.disabled = false;
    if (error) {
      replyStatus.textContent = 'No pudimos enviar la respuesta. Inténtalo de nuevo.';
      return;
    }
    textarea.value = '';
    delete details.dataset.loaded;
    await loadThread(ticket, details, thread, threadStatus, replyForm);
    replyStatus.textContent = 'Tu respuesta se envió.';
  });

  details.addEventListener('toggle', () => {
    if (details.open && details.dataset.loaded !== 'true' && details.dataset.loaded !== 'loading') {
      void loadThread(ticket, details, thread, threadStatus, replyForm);
    }
  });
  content.append(threadStatus, thread, replyForm);
  details.append(summary, content);
  if (details.open) void loadThread(ticket, details, thread, threadStatus, replyForm);
  return details;
}

async function loadTickets(openTicketId = null) {
  ticketsStatus.textContent = 'Cargando mensajes…';
  ticketsList.setAttribute('aria-busy', 'true');
  const { data, error } = await supabase
    .from('tickets')
    .select('id, nombre_usuario, titulo, descripcion, version_juego, estado, creado_en')
    .eq('usuario_id', signedInUser.id)
    .order('creado_en', { ascending: false });
  ticketsList.setAttribute('aria-busy', 'false');
  if (error) {
    ticketsStatus.textContent = 'No pudimos cargar tus mensajes. Actualiza la página para volver a intentarlo.';
    ticketsList.replaceChildren();
    return;
  }

  ticketsList.replaceChildren();
  if (!data?.length) {
    ticketsStatus.textContent = 'Todavía no has enviado mensajes.';
    return;
  }
  ticketsStatus.textContent = `${data.length} ${data.length === 1 ? 'conversación' : 'conversaciones'}.`;
  data.forEach((ticket) => ticketsList.append(createTicketElement(ticket, openTicketId)));
}

async function initialize() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !session) {
    accessSection.hidden = false;
    return;
  }
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    accessSection.hidden = false;
    return;
  }
  signedInUser = user;
  publicUsername = user.user_metadata?.nombre_usuario || '';
  if (!publicUsername) {
    profileSection.hidden = false;
    return;
  }

  $('#correo-contacto').textContent = `Cuenta: ${user.email || 'correo no disponible'} · Nombre público: ${publicUsername}`;
  pageContent.hidden = false;
  await loadTickets();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormError();
  announceFormStatus('');
  const subject = form.elements.asunto.value.trim();
  const message = form.elements.mensaje.value.trim();
  const category = form.elements.tema.value;
  const categoryLabels = {
    pregunta: 'Pregunta',
    problema: 'Problema',
    idea: 'Idea o sugerencia',
    otro: 'Otro'
  };
  if (subject.length < 3) return showFormError('El asunto debe tener al menos 3 caracteres.', 'asunto');
  if (message.length < 20) return showFormError('El mensaje debe tener al menos 20 caracteres.', 'mensaje');
  if (!signedInUser || !publicUsername) {
    accessSection.hidden = false;
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Enviando…';
  const { data: ticket, error } = await supabase.from('tickets').insert({
    usuario_id: signedInUser.id,
    nombre_usuario: publicUsername,
    titulo: `[${categoryLabels[category] || 'Otro'}] ${subject}`,
    descripcion: message,
    version_juego: 'Web Audiojuegos'
  }).select('id, nombre_usuario, titulo, descripcion, version_juego, estado, creado_en').single();
  submitButton.disabled = false;
  submitButton.textContent = 'Enviar mensaje';
  if (error) {
    showFormError('No se pudo enviar el mensaje. Comprueba tu conexión e inténtalo de nuevo.');
    return;
  }

  form.reset();
  announceFormStatus('Tu mensaje se envió. Puedes consultar aquí la conversación y las respuestas del equipo.');
  await loadTickets(ticket.id);
});

initialize();
