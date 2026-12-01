import { h, put, svg, nextId, gradient, LOGO_BIRD, WORDMARK, scene, busy } from './lib/dom.js';
import { api, settings, saveSettings, normalizeServer, setToken, openExternal } from './lib/core.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/// The bird sits down, then the wordmark appears behind one feathered mask that slides to the right.
function introLogo() {
  const g = nextId('ig'), f = nextId('if'), m = nextId('im');
  return svg('<svg class="intro-logo" viewBox="0 0 300 96" role="img" aria-label="wren"><defs>' + gradient(g) +
    '<linearGradient id="' + f + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>' +
    '<mask id="' + m + '" maskUnits="userSpaceOnUse" x="100" y="0" width="220" height="96"><rect class="wipe" x="110" y="10" width="250" height="80" fill="url(#' + f + ')"/></mask></defs>' +
    '<g transform="translate(6 10)"><g class="bird">' + LOGO_BIRD(g) + '</g></g><g mask="url(#' + m + ')">' + WORDMARK(g) + '</g></svg>');
}

/// The short version for a normal start. It lies over the app, which is drawn underneath meanwhile.
export function showSplash() {
  const el = h('div', { class: 'splash intro short' + (reduced() ? ' still' : '') }, introLogo());
  document.body.append(el);
  const done = new Promise((res) => setTimeout(res, reduced() ? 0 : 1050));
  return {
    done,
    leave() {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), reduced() ? 0 : 260);
    },
  };
}

/// First start: animation, then the card with server address and login.
export function renderSetup(root, opts) {
  const animate = opts.animate && !reduced();
  let server = settings.server || '';
  let info = null;
  const card = h('div', { class: 'setup-card' + (animate ? ' later' : '') });
  const stage = h('div', { class: 'setup-stage intro' + (animate ? '' : ' still') }, introLogo());
  put(root, h('div', { class: 'setup' }, stage, card));

  const errorBox = (msg) => h('div', { class: 'error', role: 'alert' }, msg);

  const drawServer = (err) => {
    const input = h('input', { type: 'url', value: server.replace(/^https?:\/\//, ''), placeholder: 'mail.example.com', autocomplete: 'url', autocapitalize: 'off', spellcheck: 'false', inputmode: 'url', required: true, enterkeyhint: 'go' });
    const go = h('button', { class: 'btn primary big', type: 'submit' }, 'Continue');
    const form = h('form', { class: 'setup-form', novalidate: true },
      h('div', { class: 'setup-text' }, h('h1', {}, 'Your mail, your server'), h('p', {}, 'Connect to your wren server. Your Gmail and iCloud can come along later.')),
      err ? errorBox(err) : null,
      h('label', { class: 'field' }, h('span', {}, 'Server address'), input),
      go);
    form.addEventListener('submit', busy(go, async () => {
      const s = normalizeServer(input.value);
      if (!s) { drawServer('Enter the address of your wren server.'); return; }
      let r;
      try { r = await api('GET', 'setup', undefined, { server: s, anonymous: true }); } catch (e) { drawServer(e.message); return; }
      if (!r || typeof r.needs_setup !== 'boolean') { drawServer('That address answers, but it is not a wren server.'); return; }
      server = s;
      info = r;
      if (r.needs_setup) drawUnfinished();
      else drawLogin();
    }));
    put(card, form);
    if (!animate) input.focus();
  };

  const drawUnfinished = () => {
    put(card, h('div', { class: 'setup-form' },
      h('div', { class: 'setup-text' }, h('h1', {}, 'Almost there'), h('p', {}, 'This wren server has no account yet. Create the first one in its web panel with the setup code from the server log, then log in here.')),
      h('button', { class: 'btn primary big', onclick: () => openExternal(server) }, 'Open the web panel'),
      h('button', { class: 'btn ghost', onclick: () => drawServer() }, 'Use another server')));
  };

  const drawLogin = (err) => {
    const address = h('input', { type: 'email', autocomplete: 'username', placeholder: 'you@example.com', autocapitalize: 'off', spellcheck: 'false', required: true });
    const password = h('input', { type: 'password', autocomplete: 'current-password', required: true, enterkeyhint: 'go' });
    const go = h('button', { class: 'btn primary big', type: 'submit' }, 'Log in');
    const host = server.replace(/^https?:\/\//, '');
    const form = h('form', { class: 'setup-form', novalidate: true },
      h('div', { class: 'setup-text' }, h('h1', {}, 'Log in'), h('p', {}, 'to ', h('b', {}, host), info && info.version ? ' · wren ' + info.version : '')),
      err ? errorBox(err) : null,
      h('label', { class: 'field' }, h('span', {}, 'Address'), address),
      h('label', { class: 'field' }, h('span', {}, 'Password'), password),
      go,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => drawServer() }, 'Use another server'));
    form.addEventListener('submit', busy(go, async () => {
      if (!address.value.trim() || !password.value) { drawLogin('Enter your address and password.'); return; }
      let r;
      try { r = await api('POST', 'login', { address: address.value.trim(), password: password.value }, { server, anonymous: true }); } catch (e) { drawLogin(e.message); return; }
      saveSettings({ server });
      setToken(r.token);
      let session;
      try { session = await opts.load(); } catch (e) { setToken(null); drawLogin(e.message); return; }
      root.firstElementChild.classList.add('leaving');
      setTimeout(() => opts.onDone(session), reduced() ? 0 : 220);
    }));
    put(card, form);
    if (!animate || !card.classList.contains('later')) address.focus();
  };

  if (opts.step === 'login' && server) drawLogin(opts.error); else drawServer(opts.error);
  if (animate) card.addEventListener('animationend', () => { card.classList.remove('later'); const i = card.querySelector('input'); if (i) i.focus(); }, { once: true });
}

/// The session is fine but the server does not answer, e.g. on a train.
export function renderOffline(root, message, retry, change) {
  const again = h('button', { class: 'btn primary big', onclick: retry }, 'Try again');
  put(root, h('div', { class: 'setup' },
    h('div', { class: 'setup-stage' }, scene('fly')),
    h('div', { class: 'setup-card' }, h('div', { class: 'setup-form' },
      h('div', { class: 'setup-text' }, h('h1', {}, 'No connection'), h('p', {}, message)),
      again,
      h('button', { class: 'btn ghost', onclick: change }, 'Use another server')))));
  again.focus();
}
