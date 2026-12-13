import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const supabase = createClient(
  'https://ilzdgjecfiajxnftpiws.supabase.co',
  'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F',
  { auth: { detectSessionInUrl: true, flowType: 'pkce' } }
);
window.audiojuegosSupabase = supabase;

const $ = (selector) => document.querySelector(selector);
const list = $('#lista-resenas');
const summary = $('#resenas-resumen');
const starDisplay = $('#resenas-estrellas');
const listError = $('#error-lista-resenas');
const form = $('#form-resena');
const formStatus = $('#estado-resena');
const formError = $('#error-resena');
const loginMessage = $('#mensaje-iniciar-sesion');
const profileMessage = $('#mensaje-completar-perfil');
const submitButton = $('#guardar-resena');
const deleteButton = $('#eliminar-resena');
const signInLink = $('#enlace-iniciar-sesion');
const createAccountLink = $('#enlace-crear-cuenta');
[
  [signInLink, '../cuenta/iniciar-sesion/'],
  [createAccountLink, '../cuenta/registro/']
].forEach(([link, path]) => {
  if (!link) return;
  const destination = new URL(path, window.location.href);
  destination.searchParams.set('next', window.location.href);
  link.href = destination.href;
});
let currentUser = null;
let currentReview = null;

function showFormStatus(message, isError = false) {
  formStatus.textContent = message;
  formStatus.hidden = !message;
  formStatus.classList.toggle('resenas-error', isError);
}

function clearFormMessages() {
  showFormStatus('');
  formError.textContent = '';
  formError.hidden = true;
  form?.querySelectorAll('[aria-invalid="true"]').forEach((field) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-errormessage');
  });
}

function showFormError(message, fieldName) {
  formError.textContent = message;
  formError.hidden = false;
  if (fieldName) {
    const field = fieldName === 'puntuacion'
      ? form.querySelector('input[name="puntuacion"]')
      : form.elements.namedItem(fieldName);
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-errormessage', 'error-resena');
      field.focus();
    }
  } else {
    formError.focus();
  }
}

function ratingWords(value) {
  return `${value} ${value === 1 ? 'estrella' : 'estrellas'}`;
}

function updateRatingGraphic(reviews) {
  const total = reviews.length;
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviews.forEach((review) => { counts[Number(review.puntuacion)] += 1; });

  for (let stars = 1; stars <= 5; stars += 1) {
    const bar = $(`#barra-${stars}`);
    const count = $(`#cuenta-${stars}`);
    bar.max = Math.max(total, 1);
    bar.value = counts[stars];
    count.textContent = `${counts[stars]} ${counts[stars] === 1 ? 'opinión' : 'opiniones'}`;
  }

  if (total === 0) {
    summary.textContent = 'Aún no hay opiniones. Puedes ser la primera persona en dejar una.';
    starDisplay.style.setProperty('--porcentaje-estrellas', '0%');
    return;
  }

  const average = reviews.reduce((sum, review) => sum + Number(review.puntuacion), 0) / total;
  const formattedAverage = average.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  summary.textContent = `${formattedAverage} de 5 estrellas, según ${total} ${total === 1 ? 'opinión' : 'opiniones'}.`;
  starDisplay.style.setProperty('--porcentaje-estrellas', `${average / 5 * 100}%`);
}

function renderReviews(reviews) {
  list.replaceChildren();
  const total = reviews.length;
  updateRatingGraphic(reviews);
  if (total === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'Todavía no hay reseñas. Puedes ser la primera persona en contar qué te pareció el juego.';
    list.append(empty);
    return;
  }

  reviews.forEach((review) => {
    const article = document.createElement('article');
    article.className = 'resena';
    const heading = document.createElement('h3');
    heading.textContent = review.nombre_usuario;
    const rating = document.createElement('p');
    const ratingLabel = document.createElement('strong');
    ratingLabel.textContent = 'Puntuación: ';
    rating.append(ratingLabel, document.createTextNode(ratingWords(review.puntuacion)));
    const comment = document.createElement('p');
    const commentLabel = document.createElement('strong');
    commentLabel.textContent = 'Comentario: ';
    comment.append(commentLabel, document.createTextNode(review.comentario));
    const date = document.createElement('p');
    date.className = 'resena-fecha';
    const time = document.createElement('time');
    time.dateTime = review.actualizado_en;
    time.textContent = `Actualizada el ${new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date(review.actualizado_en))}`;
    date.append(time);
    article.append(heading, rating, comment, date);
    list.append(article);
  });
}

async function loadReviews() {
  list.setAttribute('aria-busy', 'true');
  listError.hidden = true;
  const { data, error } = await supabase
    .from('cosechador_resenas_publicas')
    .select('id, nombre_usuario, puntuacion, comentario, creado_en, actualizado_en')
    .order('actualizado_en', { ascending: false });
  list.setAttribute('aria-busy', 'false');
  if (error) {
    listError.textContent = 'No pudimos cargar las reseñas. Inténtalo de nuevo más tarde.';
    listError.hidden = false;
    list.replaceChildren();
    summary.textContent = 'No se pudo cargar la valoración ahora.';
    return;
  }
  renderReviews(data || []);
}

function setEditing(review) {
  currentReview = review;
  submitButton.textContent = review ? 'Guardar cambios' : 'Publicar reseña';
  deleteButton.hidden = !review;
  if (!review) {
    form.reset();
    return;
  }
  const ratingField = form.querySelector(`input[name="puntuacion"][value="${review.puntuacion}"]`);
  if (ratingField) ratingField.checked = true;
  form.elements.comentario.value = review.comentario;
}

async function setupEditor() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    loginMessage.hidden = false;
    return;
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    loginMessage.hidden = false;
    return;
  }
  currentUser = user;

  if (!user.user_metadata?.nombre_usuario) {
    profileMessage.hidden = false;
    return;
  }

  form.hidden = false;
  const { data: review, error } = await supabase
    .from('cosechador_resenas')
    .select('id, puntuacion, comentario, creado_en, actualizado_en')
    .eq('usuario_id', user.id)
    .maybeSingle();
  if (error) {
    showFormStatus('No pudimos cargar tu reseña guardada. Vuelve a intentarlo más tarde.', true);
    return;
  }
  setEditing(review);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearFormMessages();
  const rating = Number(new FormData(form).get('puntuacion'));
  const comment = form.elements.comentario.value.trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return showFormError('Elige una puntuación del 1 al 5.', 'puntuacion');
  }
  if (comment.length < 10) {
    return showFormError('Escribe un comentario de al menos 10 caracteres.', 'comentario');
  }
  if (comment.length > 1200) {
    return showFormError('El comentario no puede superar los 1200 caracteres.', 'comentario');
  }
  if (!currentUser) {
    loginMessage.hidden = false;
    return;
  }

  const wasEditing = Boolean(currentReview);
  submitButton.disabled = true;
  submitButton.textContent = wasEditing ? 'Guardando…' : 'Publicando…';
  const values = { puntuacion: rating, comentario: comment };
  let result;
  if (wasEditing) {
    result = await supabase
      .from('cosechador_resenas')
      .update(values)
      .eq('id', currentReview.id)
      .select('id, puntuacion, comentario, creado_en, actualizado_en')
      .single();
  } else {
    result = await supabase
      .from('cosechador_resenas')
      .insert(values)
      .select('id, puntuacion, comentario, creado_en, actualizado_en')
      .single();
  }
  submitButton.disabled = false;
  submitButton.textContent = wasEditing ? 'Guardar cambios' : 'Publicar reseña';
  if (result.error) {
    if (/duplicate key|cosechador_resenas_usuario_id_key|23505/i.test(`${result.error.message} ${result.error.code}`)) {
      showFormError('Ya tienes una reseña. Recarga la página para editarla.');
    } else if (/Completa primero tu nombre de usuario/i.test(result.error.message)) {
      showFormError('Completa primero tu nombre de usuario público en Mi cuenta.');
    } else {
      showFormError('No pudimos guardar la reseña. Revisa tu conexión e inténtalo de nuevo.');
    }
    return;
  }

  setEditing(result.data);
  showFormStatus(wasEditing ? 'Tu reseña se actualizó.' : 'Tu reseña se publicó.');
  await loadReviews();
});

deleteButton.addEventListener('click', async () => {
  clearFormMessages();
  if (!currentReview || !window.confirm('¿Quieres eliminar tu reseña? Esta acción no se puede deshacer.')) return;
  deleteButton.disabled = true;
  const { error } = await supabase.from('cosechador_resenas').delete().eq('id', currentReview.id);
  deleteButton.disabled = false;
  if (error) {
    showFormError('No pudimos eliminar la reseña. Inténtalo de nuevo.');
    return;
  }
  setEditing(null);
  showFormStatus('Tu reseña se eliminó.');
  await loadReviews();
});

loadReviews();
setupEditor();
