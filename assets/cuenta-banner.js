import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://ilzdgjecfiajxnftpiws.supabase.co';
const SUPABASE_PUBLIC_KEY = 'sb_publishable_JIrPSDwByDLPZmz3lDw02Q_m_aNrV7F';
const DISMISS_KEY = 'audiojuegos-account-banner-until';
const DISMISS_DAYS = 30;
const ACTION_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const siteRoot = new URL('../', import.meta.url);
const registerUrl = new URL('es/cuenta/registro/', siteRoot).href;
const signInUrl = new URL('es/cuenta/iniciar-sesion/', siteRoot).href;
const currentPath = window.location.pathname;

const translations = {
  es: {
    label: 'Cuenta de Atlas Software',
    title: '¡Ahora puedes crear una cuenta en la página!',
    intro: 'Te servirá para cualquier juego que la requiera, para contactarnos desde la web y para publicar reseñas de nuestros juegos.',
    existing: '¿Creaste una cuenta en Cosechador de Héroes? Usa aquí el mismo correo y contraseña; no necesitas crear otra.',
    create: 'Crear cuenta',
    signIn: 'Ya tengo cuenta · Iniciar sesión',
    later: 'Más tarde',
    dismiss: 'Ocultar el aviso de creación de cuenta'
  },
  en: {
    label: 'Atlas Software account',
    title: 'You can now create an account on our website!',
    intro: 'Use it for any game that requires an account, to contact us through the website, and to post reviews of our games.',
    existing: 'Already created an account for HERO HARVESTER? Use the same email and password to sign in here; you do not need another account.',
    create: 'Create account',
    signIn: 'I already have an account · Sign in',
    later: 'Maybe later',
    dismiss: 'Dismiss the account sign-up notice'
  },
  pt: {
    label: 'Conta da Atlas Software',
    title: 'Agora você pode criar uma conta no site!',
    intro: 'Use-a em qualquer jogo que exigir uma conta, para falar conosco pelo site e para publicar avaliações dos nossos jogos.',
    existing: 'Já criou uma conta no COSECHADOR DE HÉROES? Use aqui o mesmo e-mail e a mesma senha; não precisa criar outra conta.',
    create: 'Criar conta',
    signIn: 'Já tenho uma conta · Entrar',
    later: 'Mais tarde',
    dismiss: 'Fechar o aviso para criar uma conta'
  },
  fr: {
    label: 'Compte Atlas Software',
    title: 'Vous pouvez maintenant créer un compte sur le site !',
    intro: 'Il servira pour tous les jeux qui nécessitent un compte, pour nous contacter depuis le site et pour publier des avis sur nos jeux.',
    existing: 'Vous avez déjà créé un compte pour COSECHADOR DE HÉROES ? Utilisez ici la même adresse e-mail et le même mot de passe ; inutile d’en créer un autre.',
    create: 'Créer un compte',
    signIn: 'J’ai déjà un compte · Se connecter',
    later: 'Plus tard',
    dismiss: 'Masquer l’avis de création de compte'
  }
};

function currentLanguage() {
  const pathLanguage = currentPath.split('/').find((part) => Object.hasOwn(translations, part));
  if (pathLanguage) return pathLanguage;
  const documentLanguage = (document.documentElement.lang || '').toLowerCase().split('-')[0];
  if (Object.hasOwn(translations, documentLanguage)) return documentLanguage;
  try {
    const savedLanguage = localStorage.getItem('audiojuegos-language');
    if (Object.hasOwn(translations, savedLanguage)) return savedLanguage;
  } catch (_) {}
  const browserLanguage = (navigator.language || '').toLowerCase().split('-')[0];
  return Object.hasOwn(translations, browserLanguage) ? browserLanguage : 'es';
}

function isDismissed() {
  try {
    return Number(localStorage.getItem(DISMISS_KEY)) > Date.now();
  } catch (_) {
    try { return sessionStorage.getItem(DISMISS_KEY) === 'dismissed'; } catch (_) { return false; }
  }
}

function dismissFor(days) {
  const until = String(Date.now() + days * DAY_MS);
  try {
    localStorage.setItem(DISMISS_KEY, until);
  } catch (_) {
    try { sessionStorage.setItem(DISMISS_KEY, 'dismissed'); } catch (_) {}
  }
}

function element(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function createBanner() {
  const copy = translations[currentLanguage()];
  const banner = element('aside', 'cuenta-banner');
  banner.id = 'aviso-cuenta-atlas';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-labelledby', 'aviso-cuenta-titulo');
  banner.lang = currentLanguage();

  const content = element('div', 'cuenta-banner-contenido');
  const text = element('div', 'cuenta-banner-texto');
  text.append(
    element('p', 'cuenta-banner-etiqueta', copy.label),
    element('h2', 'cuenta-banner-titulo', copy.title),
    element('p', 'cuenta-banner-intro', copy.intro),
    element('p', 'cuenta-banner-cuenta-existente', copy.existing)
  );
  text.querySelector('h2').id = 'aviso-cuenta-titulo';

  const actions = element('div', 'cuenta-banner-acciones');
  const register = element('a', 'cuenta-banner-crear', copy.create);
  register.href = registerUrl;
  const signIn = element('a', 'cuenta-banner-iniciar', copy.signIn);
  signIn.href = signInUrl;
  const later = element('button', 'cuenta-banner-despues', copy.later);
  later.type = 'button';
  later.setAttribute('aria-label', copy.dismiss);
  later.addEventListener('click', () => {
    dismissFor(DISMISS_DAYS);
    banner.remove();
  });
  [register, signIn].forEach((link) => link.addEventListener('click', () => dismissFor(ACTION_DAYS)));
  actions.append(register, signIn, later);
  content.append(text, actions);
  banner.append(content);
  return banner;
}

function isAdminPage() {
  return /\/admin(?:-contacto)?(?:\/|$)/.test(currentPath);
}

function mountBanner() {
  if (document.getElementById('aviso-cuenta-atlas')) return;
  const banner = createBanner();
  const skipLink = document.querySelector('.saltar');
  if (skipLink?.parentNode) {
    skipLink.parentNode.insertBefore(banner, skipLink.nextSibling);
  } else {
    document.body.insertBefore(banner, document.body.firstChild);
  }
}

function removeBanner() {
  document.getElementById('aviso-cuenta-atlas')?.remove();
}

async function initialize() {
  // Los paneles de administración no son páginas de promoción.
  if (isAdminPage()) return;
  const supabase = window.audiojuegosSupabase || createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    auth: { detectSessionInUrl: false, autoRefreshToken: false }
  });
  window.audiojuegosSupabase = supabase;

  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user || isDismissed()) return;
  mountBanner();

  supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user && ['INITIAL_SESSION', 'SIGNED_IN', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
      removeBanner();
    }
  });
}

void initialize();
