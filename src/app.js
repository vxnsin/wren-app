import {
  h, put, icon, scene, EMPTY, label, iconFor, fmtTime, fmtFull, fmtSize, initials, debounce, toast, logoBird,
} from './lib/dom.js';
import {
  api, settings, isMobile, isMac, mod, platform, modDown, haptic, notify, openExternal, saveFile, reveal,
  setUnread, setTrayMode, onTrayCompose, logout, saveSettings, applyTheme,
} from './lib/core.js';
import { compose } from './compose.js';
import { renderSettings, providerName } from './settings.js';
import { appUpdate, onAppUpdate, startAppUpdates, installApp } from './lib/updates.js';

const BUILTIN = ['inbox', 'newsletters', 'notifications', 'spam', 'sent', 'trash'];
const BOX_CATEGORIES = ['inbox', 'newsletters', 'notifications', 'sent', 'spam', 'trash'];
const S = { me: null, counts: {}, boxCounts: {}, accounts: [], shared: [] };
const V = {
  key: '', scope: null, category: 'inbox', q: '', pendingQ: null, messages: [], offset: 0, done: false, loading: false,
  open: null, openMsg: null, selected: new Set(), zoom: 1, images: false, searching: false,
};
const narrow = matchMedia('(max-width: 760px)');
const enc = encodeURIComponent;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let root, appEl, side, main, tabs, mailEl, listEl, headEl, itemsEl, readerEl, searchInput, signedOut;

// ---------- entry ----------

export function startApp(rootEl, session, opts) {
  root = rootEl;
  signedOut = opts.onSignedOut;
  S.me = session.me;
  S.accounts = session.accounts || [];
  S.shared = session.shared || [];
  renderShell();
  route();
  refreshCounts();
  ensureLive();
  setTrayMode(settings.tray);
  if (!started) {
    started = true;
    onTrayCompose(() => { if (S.me) newMessage(); });
    onAppUpdate(appUpdateChanged);
    startAppUpdates();
  }
  serverUpdateNotice();
  meTimer = setInterval(async () => {
    try { S.me.update = (await api('GET', 'me')).update; drawTopEnd(); serverUpdateNotice(); } catch { /* offline */ }
  }, 30 * 60 * 1000);
}

let started = false, meTimer = 0;

export function stopApp() {
  for (const l of loops.values()) l.ctrl.abort();
  loops.clear();
  clearInterval(meTimer);
  S.me = null;
  mailEl = null;
}

// ---------- update notices ----------

function drawTopEnd() {
  const end = appEl && appEl.querySelector('.topbar-end');
  if (!end || !S.me) return;
  put(end, S.me.user.admin && S.me.update
    ? h('button', { class: 'pill', title: 'A new wren server version is out', onclick: () => { location.hash = '#/settings/updates'; } }, icon('download'), 'Server ' + S.me.update)
    : null);
}

/// Admins hear once per version that the server can be updated.
function serverUpdateNotice() {
  const v = S.me && S.me.user.admin && S.me.update;
  if (!v || settings.serverUpdateSeen === v) return;
  saveSettings({ serverUpdateSeen: v });
  notify('wren server ' + v + ' is available', 'Open Settings, Updates to install it.');
  toast('wren server ' + v + ' is available', false, { label: 'Show', ms: 10000, run: () => { location.hash = '#/settings/updates'; } });
}

let toldApp = '';
function appUpdateChanged(a) {
  if (!S.me) return;
  drawSide();
  if ((a.state === 'available' || a.state === 'ready') && toldApp !== a.latest && (isMobile || a.state === 'ready' || !settings.autoUpdate)) {
    toldApp = a.latest;
    const verb = a.state === 'ready' ? 'Restart' : platform === 'ios' ? 'Open' : 'Install';
    toast('wren ' + a.latest + (a.state === 'ready' ? ' is ready' : ' is available'), false, { label: verb, ms: 12000, run: () => installApp().catch((e) => toast(e.message || String(e), true)) });
  }
}

const ctx = {
  get me() { return S.me; },
  get accounts() { return S.accounts; },
  get shared() { return S.shared; },
  avatarEl,
  forgetAvatar: (a) => avatarCache.delete(a),
  async reloadMe() {
    S.me = await api('GET', 'me');
    S.accounts = await api('GET', 'me/accounts').catch(() => S.accounts);
    S.shared = await api('GET', 'shared').catch(() => S.shared);
    drawSide();
    drawTopEnd();
  },
  setAccounts(list) { S.accounts = list; drawSide(); },
  refreshCounts: () => refreshCounts(),
  settingsChanged() { ensureLive(); setTrayMode(settings.tray); },
  signOut() {
    stopApp();
    logout();
    signedOut();
  },
};

// ---------- avatars ----------

const avatarCache = new Map();
export function avatarEl(address, name, size) {
  const el = h('span', { class: 'avatar', style: size ? 'width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size / 2.7) + 'px' : null }, initials(name || address));
  if (!address) return el;
  if (!avatarCache.has(address)) {
    avatarCache.set(address, api('GET', 'avatar?address=' + enc(address)).then((b) => (b instanceof Blob && b.size ? URL.createObjectURL(b) : null)).catch(() => null));
  }
  avatarCache.get(address).then((url) => { if (url) put(el, h('img', { src: url, alt: '' })); });
  return el;
}

// ---------- shell ----------

function renderShell() {
  side = h('aside', { class: 'side', 'aria-label': 'Mailboxes' });
  main = h('main', { class: 'main' });
  tabs = h('nav', { class: 'tabs', 'aria-label': 'Main' });
  const top = h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/mail/inbox', 'aria-label': 'wren, go to Inbox' }, logoBird(), h('span', {}, 'wren')),
    h('button', { class: 'searchbox', onclick: () => openPalette() }, icon('search'), h('span', {}, 'Search mail or run a command'), h('kbd', {}, mod + ' K')),
    h('span', { class: 'topbar-end' }));
  appEl = h('div', { class: 'app' }, top, h('div', { class: 'frame' }, side, main), tabs);
  put(root, appEl);
  drawSide();
  drawTabs();
  drawTopEnd();
}

const categories = () => (S.me.categories || BUILTIN).slice();
const unreadOf = (counts, k) => (counts[k] && counts[k].unread) || 0;
const totalOf = (counts, k) => (counts[k] && counts[k].total) || 0;
const boxUnread = (box) => unreadOf(S.boxCounts[box] || {}, 'inbox');

function navLink(href, ic, text, n, opts = {}) {
  return h('a', { href, class: 'nav-link', 'data-key': opts.key || href },
    opts.dot ? h('span', { class: 'dot ' + opts.dot }) : icon(ic),
    h('span', { class: 't' }, text), n ? h('span', { class: 'n' + (opts.strong ? ' strong' : '') }, n) : null);
}

function drawSide() {
  if (!side || !S.me) return;
  const me = S.me, c = S.counts, cats = categories();
  const builtin = ['inbox', 'starred', 'newsletters', 'notifications', 'sent', 'spam', 'trash'].filter((x) => x === 'starred' || cats.includes(x));
  const custom = cats.filter((x) => !BUILTIN.includes(x));
  const count = (k) => (['spam', 'trash', 'sent', 'starred'].includes(k) ? [totalOf(c, k), false] : [unreadOf(c, k), true]);
  put(side,
    h('button', { class: 'btn primary compose-btn', onclick: () => newMessage() }, icon('compose'), 'New message'),
    h('nav', { class: 'nav' },
      h('h6', {}, me.user.address),
      builtin.map((k) => { const [n, strong] = count(k); return navLink('#/mail/' + k, iconFor(k), label(k), n, { strong: strong && n > 0 }); }),
      custom.length ? h('h6', {}, 'Categories') : null,
      custom.map((k) => navLink('#/mail/' + enc(k), 'tag', k, unreadOf(c, k), { strong: true })),
      S.accounts.length ? h('h6', {}, 'Linked') : null,
      S.accounts.map((a) => navLink('#/via/' + enc(a.email) + '/inbox', null, a.email, null, { dot: 'grey', key: '#/via/' + enc(a.email) })),
      S.shared.length ? h('h6', {}, 'Shared') : null,
      S.shared.map((s) => { const n = boxUnread(s.email); return navLink('#/box/' + enc(s.email) + '/inbox', null, s.email, n, { dot: 'accent', strong: n > 0, key: '#/box/' + enc(s.email) }); }),
      h('h6', {}, 'Tools'),
      navLink('#/newsletters', 'unsub', 'Unsubscribe'),
      navLink('#/settings', 'settings', 'Settings')),
    h('div', { class: 'side-foot' },
      appUpdate.state === 'available' || appUpdate.state === 'ready'
        ? h('div', { class: 'update-note' }, h('span', {}, 'wren ' + appUpdate.latest + (appUpdate.state === 'ready' ? ' is ready' : ' is available')),
          h('button', { class: 'btn small primary', onclick: () => installApp().catch((e) => toast(e.message || String(e), true)) }, appUpdate.state === 'ready' ? 'Restart' : 'Update'))
        : null,
      h('p', { class: 'hint' }, 'J / K move · E done · # trash · R reply'),
      h('a', { class: 'me', href: '#/settings/profile' }, avatarEl(me.user.address, me.user.name || me.user.address, 32),
        h('span', { class: 'who' }, h('b', {}, me.user.name || me.user.address.split('@')[0]), h('span', {}, me.user.address)))));
  markNav();
}

function drawTabs() {
  if (!tabs) return;
  const unread = unreadOf(S.counts, 'inbox');
  const shared = S.shared.reduce((n, s) => n + boxUnread(s.email), 0);
  const tab = (href, ic, text, key, n) => h('a', { href, class: 'tab', 'data-tab': key }, h('span', { class: 'tab-i' }, icon(ic), n ? h('span', { class: 'tab-n' }, n > 99 ? '99+' : n) : null), text);
  put(tabs, tab('#/mail/inbox', 'inbox', 'Mail', 'mail', unread), tab('#/shared', 'users', 'Shared', 'shared', shared),
    tab('#/newsletters', 'unsub', 'Unsubscribe', 'newsletters'), tab('#/settings', 'settings', 'Settings', 'settings'));
  markNav();
}

function routeKey(r) {
  if (!r) return '';
  if (r.page === 'mail') {
    if (r.scope.kind === 'box') return '#/box/' + enc(r.scope.box);
    if (r.scope.kind === 'via') return '#/via/' + enc(r.scope.via);
    return '#/mail/' + enc(r.category);
  }
  return '#/' + r.page;
}

function markNav() {
  const r = parseRoute();
  const key = routeKey(r);
  if (side) for (const a of side.querySelectorAll('.nav-link')) a.classList.toggle('on', a.dataset.key === key);
  const tab = !r ? '' : r.page === 'mail' ? (r.scope.kind === 'box' ? 'shared' : 'mail') : r.page;
  if (tabs) for (const a of tabs.querySelectorAll('.tab')) a.classList.toggle('on', a.dataset.tab === tab);
}

// ---------- routing ----------

function parseRoute() {
  const p = (location.hash.slice(1) || '/mail/inbox').split('/').filter(Boolean).map(decodeURIComponent);
  if (p[0] === 'mail') return { page: 'mail', scope: { kind: 'own' }, category: p[1] || 'inbox', id: p[2] || null };
  if (p[0] === 'box' && p[1]) return { page: 'mail', scope: { kind: 'box', box: p[1].toLowerCase() }, category: p[2] || 'inbox', id: p[3] || null };
  if (p[0] === 'via' && p[1]) return { page: 'mail', scope: { kind: 'via', via: p[1].toLowerCase() }, category: 'inbox', id: p[3] || null };
  if (p[0] === 'shared') return { page: 'shared' };
  if (p[0] === 'newsletters') return { page: 'newsletters' };
  if (p[0] === 'settings') return { page: 'settings', section: p[1] || null };
  return null;
}

function hrefFor(scope, cat, id) {
  const tail = id ? '/' + enc(id) : '';
  if (scope.kind === 'box') return '#/box/' + enc(scope.box) + '/' + enc(cat) + tail;
  if (scope.kind === 'via') return '#/via/' + enc(scope.via) + '/inbox' + tail;
  return '#/mail/' + enc(cat) + tail;
}

window.addEventListener('hashchange', () => { if (S.me) route(); });

function route() {
  const r = parseRoute();
  if (!r) { location.hash = '#/mail/inbox'; return; }
  closeLayers();
  appEl.dataset.page = r.page;
  if (r.page === 'mail') showMail(r);
  else {
    mailEl = null;
    V.key = '';
    ensureLive();
    if (r.page === 'shared') pageShared();
    else if (r.page === 'newsletters') pageNewsletters();
    else renderSettings(main, r.section, ctx);
    main.scrollTop = 0;
  }
  markNav();
}

// ---------- mail view ----------

function showMail(r) {
  const key = JSON.stringify([r.scope, r.category]);
  if (!mailEl || !main.contains(mailEl) || V.key !== key || V.pendingQ != null) {
    V.key = key;
    V.scope = r.scope;
    V.category = r.category;
    V.q = V.pendingQ || '';
    V.searching = !!V.pendingQ && narrow.matches;
    V.pendingQ = null;
    V.selected.clear();
    V.selecting = false;
    V.messages = [];
    V.done = false;
    buildMailView();
    loadList(true);
    ensureLive();
  }
  if (r.id) openMessage(r.id);
  else closeReader();
}

function buildMailView() {
  headEl = h('div', { class: 'heads' });
  itemsEl = h('div', { class: 'items', role: 'list' });
  listEl = h('section', { class: 'list', 'aria-label': 'Messages' }, headEl, itemsEl);
  readerEl = h('section', { class: 'reader', 'aria-label': 'Message' });
  searchInput = h('input', { type: 'search', placeholder: 'Search all mail', 'aria-label': 'Search all mail', value: V.q, enterkeyhint: 'search' });
  searchInput.addEventListener('input', debounce(() => { V.q = searchInput.value.trim(); loadList(true); drawHead(); }, 250));
  const fab = h('button', { class: 'fab', 'aria-label': 'New message', onclick: () => newMessage() }, icon('compose'));
  mailEl = h('div', { class: 'mail' }, listEl, readerEl, fab);
  put(main, mailEl);
  attachSwipe(itemsEl);
  attachPull(itemsEl);
  itemsEl.addEventListener('scroll', () => {
    if (!V.done && !V.loading && itemsEl.scrollTop + itemsEl.clientHeight > itemsEl.scrollHeight - 300) loadList(false);
  });
  itemsEl.addEventListener('click', onItemClick);
  itemsEl.addEventListener('contextmenu', onItemMenu);
  drawHead();
  drawList();
}

function scopeTitle() {
  const sc = V.scope;
  if (V.q) return 'Search';
  if (sc.kind === 'box') return sc.box;
  if (sc.kind === 'via') return sc.via;
  return label(V.category);
}

function chipsFor() {
  const sc = V.scope;
  if (sc.kind === 'via') return [];
  const counts = sc.kind === 'box' ? S.boxCounts[sc.box] || {} : S.counts;
  const list = sc.kind === 'box' ? BOX_CATEGORIES
    : ['inbox', 'newsletters', 'notifications', 'starred', ...categories().filter((x) => !BUILTIN.includes(x)), 'sent', 'spam', 'trash'];
  return list.map((k) => {
    const n = ['spam', 'trash', 'sent', 'starred'].includes(k) ? 0 : unreadOf(counts, k);
    return h('a', { class: 'chip-tab' + (k === V.category && !V.q ? ' on' : ''), href: hrefFor(sc, k), role: 'tab', 'aria-selected': k === V.category ? 'true' : 'false' },
      label(k), n ? h('span', { class: 'n' }, n) : null);
  });
}

function drawHead() {
  if (!headEl || !S.me) return;
  if (document.activeElement === searchInput) return;
  const sc = V.scope, me = S.me;
  const title = scopeTitle();
  const counts = sc.kind === 'box' ? S.boxCounts[sc.box] || {} : S.counts;
  const unread = unreadOf(counts, V.category === 'starred' ? 'inbox' : V.category);
  const who = sc.kind === 'own' ? me.user.address : sc.kind === 'box' ? 'Shared mailbox' : 'Linked account';
  const sub = V.q ? 'Results for “' + V.q + '”' : who + (unread ? ' · ' + unread + ' unread' : '');
  const chips = h('div', { class: 'cats', role: 'tablist', 'aria-label': 'Categories' }, chipsFor());
  const mhead = h('div', { class: 'mhead' + (V.searching ? ' searching' : '') },
    h('div', { class: 'mtop' },
      h('button', { class: 'avatar-btn', 'aria-label': 'Accounts', onclick: (e) => openAccounts(e.currentTarget) }, avatarEl(me.user.address, me.user.name || me.user.address, 40)),
      h('div', { class: 'titles' }, h('h1', {}, title), h('span', {}, sub)),
      V.messages.length ? h('button', { class: 'round' + (inSelect() ? ' on' : ''), 'aria-label': 'Select messages', 'aria-pressed': inSelect() ? 'true' : 'false', onclick: () => (inSelect() ? clearSelection() : startSelect()) }, icon('select')) : null,
      h('button', { class: 'round', 'aria-label': 'Search', onclick: () => { V.searching = true; drawHead(); searchInput.focus(); } }, icon('search'))),
    h('div', { class: 'msearch' }, icon('search'), searchInput,
      h('button', { class: 'btn ghost small', onclick: () => { V.searching = false; searchInput.value = ''; if (V.q) { V.q = ''; loadList(true); } drawHead(); } }, 'Cancel')),
    sc.kind === 'via' ? null : chips);
  const empty = (V.category === 'trash' || V.category === 'spam') && V.messages.length && !V.q;
  const lhead = h('div', { class: 'lhead' },
    h('div', { class: 'ltitle' }, h('h2', {}, title), h('span', {}, V.q ? 'Results for “' + V.q + '”' : sc.kind === 'own' ? (S.accounts.length ? 'All accounts' : me.user.address) : who)),
    V.q ? h('button', { class: 'btn small', onclick: () => { V.q = ''; searchInput.value = ''; loadList(true); drawHead(); } }, 'Clear search') : null,
    empty ? h('button', { class: 'btn small danger', onclick: emptyFolder }, 'Empty') : null,
    V.messages.length ? h('button', { class: 'btn ghost icon small' + (inSelect() ? ' on' : ''), 'aria-label': 'Select messages', title: 'Select messages', 'aria-pressed': inSelect() ? 'true' : 'false',
      onclick: () => (inSelect() ? clearSelection() : startSelect()) }, icon('select')) : null,
    h('button', { class: 'btn ghost icon small', 'aria-label': 'Refresh', title: 'Refresh', onclick: refreshAll }, icon('refresh')));
  put(headEl, mhead, lhead, inSelect() ? selectionBar() : null);
  const on = chips.querySelector('.on');
  if (on) requestAnimationFrame(() => on.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
}

function selectionBar() {
  const msgs = selectedMessages();
  const allRead = msgs.every((m) => m.seen), allStar = msgs.every((m) => m.starred);
  const all = visible();
  const allSpam = msgs.length > 0 && msgs.every((m) => m.category === 'spam');
  const none = !msgs.length;
  const b = (ic, text, fn, cls) => h('button', { class: 'btn small ' + (cls || ''), disabled: none, onclick: fn }, icon(ic), h('span', { class: 'lbl' }, text));
  return h('div', { class: 'selbar' },
    h('b', {}, none ? 'Select messages' : msgs.length + ' selected'),
    h('button', { class: 'btn ghost small', disabled: !all.length, onclick: () => {
      if (msgs.length === all.length) V.selected.clear(); else for (const m of all) V.selected.add(m.id);
      drawList();
      drawHead();
    } }, all.length && msgs.length === all.length ? 'None' : 'All'),
    h('span', { class: 'grow' }),
    b('mail', none || !allRead ? 'Read' : 'Unread', () => doAction('read', msgs)),
    b('starred', none || !allStar ? 'Star' : 'Unstar', () => doAction('star', msgs)),
    b(allSpam ? 'check' : 'spam', allSpam ? 'Not spam' : 'Spam', () => doAction('spam', msgs)),
    b('tag', 'Move', (e) => pickMove(msgs, e.currentTarget)),
    b('trash', 'Delete', () => doAction('trash', msgs), 'danger'),
    h('button', { class: 'btn ghost small', title: 'Esc', onclick: clearSelection }, 'Cancel'));
}

const visible = () => (V.scope.kind === 'via' ? V.messages.filter((m) => (m.account || '').toLowerCase() === V.scope.via) : V.messages);
const byId = (id) => V.messages.find((m) => m.id === id);
const selectedMessages = () => [...V.selected].map(byId).filter(Boolean);

function viaName(email) {
  const acc = S.accounts.find((a) => a.email === email);
  return acc ? providerName(acc.provider) : email;
}

function rowFor(m) {
  const via = m.account ? viaName(m.account) : null;
  const who = V.category === 'sent' ? 'To: ' + (m.to || '') : m.from_name || m.from || '(unknown sender)';
  const item = h('div', { class: 'item' + (m.seen ? '' : ' unread') + (V.open === m.id ? ' on' : '') + (V.selected.has(m.id) ? ' sel' : '') },
    inSelect() ? h('span', { class: 'pick', 'aria-hidden': 'true' }, V.selected.has(m.id) ? icon('check') : null) : h('span', { class: 'dot', 'aria-hidden': 'true' }),
    h('span', { class: 'from' }, h('span', { class: 'name' }, who), via ? h('span', { class: 'badge' }, 'via ' + via) : null),
    h('span', { class: 'time' }, m.starred ? icon('starred', 'star-on') : null, m.attachments ? icon('clip') : null, fmtTime(m.received)),
    h('span', { class: 'subj' }, m.subject || '(no subject)',
      V.category === 'spam' && m.spam_score > 0 ? h('span', { class: 'badge warn' }, 'score ' + m.spam_score.toFixed(1)) : null),
    h('span', { class: 'prev' }, m.preview || ''));
  const row = h('a', { class: 'row', 'data-id': m.id, href: hrefFor(V.scope, V.category, m.id), role: 'listitem', draggable: 'false',
    'aria-label': (m.seen ? '' : 'Unread, ') + who + ', ' + (m.subject || 'no subject') }, h('div', { class: 'under', 'aria-hidden': 'true' }), item);
  return row;
}

function drawList() {
  if (!itemsEl) return;
  const top = itemsEl.scrollTop;
  const rows = visible().map(rowFor);
  const [art, note] = V.q ? ['search', 'Nothing matches your search.'] : EMPTY[V.category] || ['tag', 'Nothing in this category yet.'];
  put(itemsEl,
    h('div', { class: 'pull', 'aria-hidden': 'true' }, icon('refresh')),
    rows,
    rows.length ? null : V.loading ? h('div', { class: 'empty' }, h('span', { class: 'muted' }, 'Loading…')) : h('div', { class: 'empty' }, scene(art), h('div', {}, note)),
    !V.done && rows.length ? h('button', { class: 'btn small more', onclick: () => loadList(false) }, 'Load more') : null);
  itemsEl.scrollTop = top;
}

function updateRow(m) {
  if (!itemsEl) return;
  const old = itemsEl.querySelector('.row[data-id="' + CSS.escape(m.id) + '"]');
  if (old) old.replaceWith(rowFor(m));
}

function highlight() {
  if (!itemsEl) return;
  for (const el of itemsEl.querySelectorAll('.row')) el.querySelector('.item').classList.toggle('on', el.dataset.id === V.open);
}

async function loadList(reset) {
  if (V.loading && !reset) return;
  const key = V.key;
  const via = V.scope.kind === 'via';
  const limit = via ? 200 : 50;
  const offset = reset ? 0 : V.offset;
  V.loading = true;
  if (reset && !V.messages.length) drawList();
  const params = new URLSearchParams({ limit, offset });
  if (!V.q) params.set('category', V.category);
  else params.set('q', V.q);
  if (V.scope.kind === 'box') params.set('mailbox', V.scope.box);
  try {
    const r = await api('GET', 'mailbox?' + params);
    if (key !== V.key) return;
    V.messages = reset ? r.messages : V.messages.concat(r.messages);
    V.offset = offset + r.messages.length;
    V.done = r.messages.length < limit;
    for (const id of [...V.selected]) if (!byId(id)) V.selected.delete(id);
  } catch (e) {
    if (key === V.key) toast(e.message, true);
  } finally {
    if (key === V.key) V.loading = false;
  }
  if (key === V.key) { drawList(); drawHead(); }
}

async function refreshAll() {
  await Promise.all([loadList(true), refreshCounts(),
    ...S.accounts.filter((a) => a.enabled !== false).map((a) => api('POST', 'me/accounts/' + a.id + '/sync').catch(() => null))]);
}

let anchorId = null;
function onItemClick(e) {
  const row = e.target.closest('.row');
  if (!row) return;
  e.preventDefault();
  if (suppressClick) return;
  const id = row.dataset.id;
  if (e.shiftKey && (anchorId || V.open)) {
    const vis = visible().map((m) => m.id);
    const a = vis.indexOf(anchorId || V.open), b = vis.indexOf(id);
    if (a >= 0 && b >= 0) {
      for (const x of vis.slice(Math.min(a, b), Math.max(a, b) + 1)) V.selected.add(x);
      drawList();
      drawHead();
      return;
    }
  }
  anchorId = id;
  if (inSelect() || modDown(e)) { toggleSelect(id); return; }
  location.hash = hrefFor(V.scope, V.category, id);
}

function onItemMenu(e) {
  const row = e.target.closest('.row');
  if (!row) return;
  e.preventDefault();
  // Touch screens open the same menu with a long press.
  if (isMobile || e.pointerType === 'touch') return;
  const at = { getBoundingClientRect: () => ({ left: e.clientX, top: e.clientY, bottom: e.clientY }) };
  itemMenu(row.dataset.id, at);
}

/// The actions of the web panel's context menu, for one message or the selection it belongs to.
function itemMenu(id, at) {
  const m = byId(id);
  if (!m) return;
  const msgs = V.selected.has(m.id) ? selectedMessages() : [m];
  const one = msgs.length === 1;
  const withFull = (forward) => async () => {
    try { reply(await api('GET', 'messages/' + enc(m.id) + '?peek=1'), forward); } catch (e) { toast(e.message, true); }
  };
  menu(at, [
    one ? { label: 'Open', icon: 'mail', run: () => { location.hash = hrefFor(V.scope, V.category, m.id); } } : null,
    one && V.category !== 'sent' ? { label: 'Reply', icon: 'reply', run: withFull(false) } : null,
    one ? { label: 'Forward', icon: 'forward', run: withFull(true) } : null,
    { label: msgs.every((x) => x.seen) ? 'Mark as unread' : 'Mark as read', icon: 'unread', run: () => doAction('read', msgs) },
    { label: msgs.every((x) => x.starred) ? 'Remove star' : 'Star', icon: 'starred', run: () => doAction('star', msgs) },
    { label: 'Move to…', icon: 'tag', run: () => pickMove(msgs) },
    { label: msgs.every((x) => x.category === 'spam') ? 'Not spam' : 'Spam', icon: msgs.every((x) => x.category === 'spam') ? 'check' : 'spam', run: () => doAction('spam', msgs) },
    { label: one ? 'Block sender' : 'Block senders', icon: 'block', run: () => blockSenders(msgs) },
    one ? { label: V.selected.has(m.id) ? 'Deselect' : 'Select', icon: 'check', run: () => toggleSelect(m.id) } : null,
    { label: msgs.every((x) => x.category === 'trash') ? 'Delete for good' : 'Delete', icon: 'trash', danger: true, run: () => doAction('trash', msgs) },
  ], one ? m.from_name || m.from : msgs.length + ' messages');
}

async function blockSenders(msgs) {
  const prefs = S.me.prefs || {};
  const had = prefs.blocked || [];
  const known = had.map((x) => x.toLowerCase());
  const senders = [...new Set(msgs.map((m) => (m.from || '').toLowerCase()).filter((s) => s && !known.includes(s)))];
  if (!senders.length) { toast(msgs.length === 1 ? 'That sender is blocked already' : 'Those senders are blocked already'); return; }
  try {
    S.me.prefs = (await api('PUT', 'me/prefs', { ...prefs, blocked: [...had, ...senders] })).prefs;
    lastUndo = { until: Date.now() + 6000, undo: async () => { S.me.prefs = (await api('PUT', 'me/prefs', { ...S.me.prefs, blocked: had })).prefs; } };
    toast(senders.length === 1 ? 'Blocked ' + senders[0] + ', their mail goes to Trash' : senders.length + ' senders blocked', false, { label: 'Undo', ms: 6000, run: runUndo });
  } catch (e) { toast(e.message, true); }
}

function toggleSelect(id) {
  if (V.selected.has(id)) V.selected.delete(id); else V.selected.add(id);
  const m = byId(id);
  if (m) updateRow(m);
  drawHead();
}

/// Select mode stays on with nothing picked until it is cancelled.
const inSelect = () => V.selecting || V.selected.size > 0;

function startSelect() {
  V.selecting = true;
  drawList();
  drawHead();
}

function clearSelection() {
  V.selecting = false;
  V.selected.clear();
  drawList();
  drawHead();
}

async function emptyFolder() {
  if (!confirm('Delete every message in ' + label(V.category) + ' for good?')) return;
  for (const m of V.messages) await api('DELETE', 'messages/' + m.id + '?permanent=1' + boxParam()).catch(() => {});
  loadList(true);
  refreshCounts();
}

const boxParam = () => (V.scope && V.scope.kind === 'box' ? '&mailbox=' + enc(V.scope.box) : '');

// ---------- swipe: touch, pen, mouse drag and trackpad ----------

const SWIPE = {
  read: ['#f59e0b', '#1c1917', 'mail'],
  star: ['#ea580c', '#fff', 'starred'],
  move: ['#0d9488', '#fff', 'tag'],
  trash: ['#b91c1c', '#fff', 'trash'],
  spam: ['#57534e', '#fff', 'spam'],
};

export function swipeLabel(act, m) {
  if (act === 'read') return m && !m.seen ? 'Read' : m ? 'Unread' : 'Read / unread';
  if (act === 'star') return m && m.starred ? 'Unstar' : 'Star';
  if (act === 'move') return 'Move';
  if (act === 'trash') return 'Trash';
  if (act === 'spam') return m && m.category === 'spam' ? 'Not spam' : 'Spam';
  return 'Nothing';
}

let suppressClick = false;
let swiping = 0;

function swipeAction(dx, stage) {
  const a = settings.swipeActions;
  if (dx > 0) return stage === 'long' ? a.rightLong : a.rightShort;
  return stage === 'long' ? a.leftLong : a.leftShort;
}

function limits(row) {
  const w = row.clientWidth;
  return { short: 64, long: Math.max(150, Math.min(w * 0.45, 260)), max: w };
}

function paintSwipe(d) {
  const { short, long, max } = limits(d.row);
  const dx = Math.max(-max, Math.min(max, d.dx));
  const abs = Math.abs(dx);
  const stage = abs >= long ? 'long' : abs >= short ? 'short' : null;
  const act = swipeAction(dx, stage || 'short');
  const real = stage && act && act !== 'none';
  if (stage !== d.stage) { if (stage || d.stage) haptic('select'); d.stage = stage; }
  const sig = (dx > 0 ? 'r' : 'l') + act + (real ? 1 : 0);
  if (sig !== d.sig) {
    d.sig = sig;
    const [bg, fg, ic] = SWIPE[act] || ['', '', 'x'];
    d.under.style.background = real ? bg : 'var(--sunken)';
    d.under.style.color = real ? fg : 'var(--muted)';
    d.under.style.justifyContent = dx > 0 ? 'flex-start' : 'flex-end';
    put(d.under, act && act !== 'none' ? h('span', { class: 'act' }, icon(ic), swipeLabel(act, byId(d.id))) : null);
  }
  d.item.style.transform = 'translateX(' + dx + 'px)';
}

function snapBack(d) {
  d.item.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)';
  d.item.style.transform = '';
  setTimeout(() => {
    d.item.style.transition = '';
    d.row.classList.remove('swiping');
    swiping = Math.max(0, swiping - 1);
  }, 230);
}

async function finishSwipe(d) {
  const m = byId(d.id);
  const act = d.stage && m ? swipeAction(d.dx, d.stage) : null;
  if (!act || act === 'none') { snapBack(d); return; }
  haptic('impact');
  if (act === 'trash' || act === 'spam') {
    d.item.style.transition = 'transform .18s ease-in';
    d.item.style.transform = 'translateX(' + (d.dx > 0 ? 1 : -1) * d.row.clientWidth + 'px)';
    await sleep(170);
    swiping = Math.max(0, swiping - 1);
    await doAction(act, [m], { fromSwipe: true });
    return;
  }
  snapBack(d);
  if (act === 'move') pickMove([m], d.row);
  else doAction(act, [m]);
}

function attachSwipe(el) {
  let d = null;
  let pressTimer = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const row = e.target.closest('.row');
    if (!row || e.target.closest('button')) return;
    d = { id: row.dataset.id, row, item: row.querySelector('.item'), under: row.querySelector('.under'), x0: e.clientX, y0: e.clientY, dx: 0, active: false, stage: null, sig: '' };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      if (!d || d.active) return;
      haptic('impact');
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);
      if (inSelect()) toggleSelect(d.id);
      else itemMenu(d.id, d.row);
      d = null;
    }, 480);
  });
  el.addEventListener('pointermove', (e) => {
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.active) {
      if (settings.swipe && !inSelect() && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        d.active = true;
        swiping++;
        clearTimeout(pressTimer);
        d.row.classList.add('swiping');
        try { d.row.setPointerCapture(e.pointerId); } catch { /* already released */ }
      } else if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        clearTimeout(pressTimer);
        if (Math.abs(dy) > 10) d = null;
        return;
      } else return;
    }
    e.preventDefault();
    d.dx = dx;
    paintSwipe(d);
  });
  const end = () => {
    clearTimeout(pressTimer);
    if (!d) return;
    const cur = d;
    d = null;
    if (!cur.active) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    finishSwipe(cur);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('dragstart', (e) => e.preventDefault());

  // Two-finger horizontal scroll on a trackpad arrives as wheel events with deltaX.
  let w = null;
  let lockUntil = 0;
  el.addEventListener('wheel', (e) => {
    if (!settings.swipe || e.ctrlKey || inSelect()) return;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (Date.now() < lockUntil) { if (horizontal) e.preventDefault(); return; }
    if (!w) {
      if (!horizontal || Math.abs(e.deltaX) < 2) return;
      const row = e.target.closest('.row');
      if (!row) return;
      w = { id: row.dataset.id, row, item: row.querySelector('.item'), under: row.querySelector('.under'), dx: 0, stage: null, sig: '' };
      row.classList.add('swiping');
      swiping++;
    }
    e.preventDefault();
    const px = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
    w.dx = Math.max(-w.row.clientWidth, Math.min(w.row.clientWidth, w.dx - px));
    paintSwipe(w);
    clearTimeout(w.timer);
    w.timer = setTimeout(() => {
      const cur = w;
      w = null;
      lockUntil = Date.now() + 450;
      finishSwipe(cur);
    }, 150);
  }, { passive: false });
}

function attachPull(el) {
  let p = null;
  el.addEventListener('touchstart', (e) => { if (el.scrollTop <= 0 && e.touches.length === 1) p = { y0: e.touches[0].clientY, dy: 0 }; }, { passive: true });
  el.addEventListener('touchmove', (e) => {
    if (!p) return;
    if (swiping) { p = null; return; }
    p.dy = e.touches[0].clientY - p.y0;
    const pull = el.querySelector('.pull');
    if (!pull) return;
    const hgt = Math.max(0, Math.min(72, p.dy * 0.45));
    pull.style.height = hgt + 'px';
    pull.classList.toggle('ready', hgt >= 60);
  }, { passive: true });
  el.addEventListener('touchend', async () => {
    if (!p) return;
    const pull = el.querySelector('.pull');
    const ready = pull && pull.classList.contains('ready');
    p = null;
    if (!pull) return;
    if (ready) {
      haptic('impact');
      pull.classList.add('spin');
      await refreshAll().catch(() => {});
    }
    pull.style.height = '';
    pull.classList.remove('ready', 'spin');
  });
}

// ---------- actions ----------

let lastUndo = null;

function undoable(msg, undo) {
  lastUndo = { undo, until: Date.now() + 6000 };
  toast(msg, false, { label: 'Undo', ms: 6000, run: runUndo });
}

async function runUndo() {
  const u = lastUndo;
  lastUndo = null;
  if (!u || Date.now() > u.until) return;
  for (const t of document.querySelectorAll('.toast')) if (t.querySelector('.toast-action')) t.remove();
  try { await u.undo(); toast('Undone'); } catch (e) { toast(e.message, true); }
  if (mailEl) loadList(true);
  refreshCounts();
}

function syncMessage(updated) {
  const m = byId(updated.id);
  if (m) { Object.assign(m, updated); updateRow(m); }
  if (V.openMsg && V.openMsg.message.id === updated.id) {
    Object.assign(V.openMsg.message, updated);
    const star = readerEl && readerEl.querySelector('.star-btn');
    if (star) {
      star.classList.toggle('on', !!updated.starred);
      star.setAttribute('aria-pressed', updated.starred ? 'true' : 'false');
      star.setAttribute('aria-label', updated.starred ? 'Unstar' : 'Star');
    }
  }
}

async function patchAll(msgs, change) {
  const res = await Promise.all(msgs.map((m) => api('PATCH', 'messages/' + m.id, change)));
  res.forEach(syncMessage);
  refreshCountsSoon();
  if (inSelect()) drawHead();
  return res;
}

function removeFromList(ids, advance) {
  const set = new Set(ids);
  const vis = visible();
  const openIdx = vis.findIndex((m) => m.id === V.open);
  const next = advance && openIdx >= 0 ? vis.slice(openIdx + 1).find((m) => !set.has(m.id)) || vis.slice(0, openIdx).reverse().find((m) => !set.has(m.id)) : null;
  V.messages = V.messages.filter((m) => !set.has(m.id));
  V.offset = Math.max(0, V.offset - ids.length);
  for (const id of ids) {
    V.selected.delete(id);
    const row = itemsEl && itemsEl.querySelector('.row[data-id="' + CSS.escape(id) + '"]');
    if (row) {
      row.style.height = row.offsetHeight + 'px';
      requestAnimationFrame(() => { row.classList.add('gone'); row.style.height = '0px'; });
      setTimeout(() => { row.remove(); if (!visible().length) drawList(); }, 200);
    }
  }
  if (set.has(V.open)) {
    if (next) location.hash = hrefFor(V.scope, V.category, next.id);
    else closeToList();
  }
  drawHead();
}

async function moveTo(msgs, cat, opts = {}) {
  const before = msgs.map((m) => [m.id, m.category]);
  await Promise.all(msgs.map((m) => api('PATCH', 'messages/' + m.id, { category: cat })));
  if (V.category !== cat || V.q) removeFromList(msgs.map((m) => m.id), opts.advance);
  const what = cat === 'spam' ? 'Marked as spam' : cat === 'inbox' && before.every(([, c]) => c === 'spam') ? 'Moved to Inbox, not spam' : 'Moved to ' + label(cat);
  undoable(msgs.length > 1 ? what + ' (' + msgs.length + ')' : what, () => Promise.all(before.map(([id, c]) => api('PATCH', 'messages/' + id, { category: c }))));
  refreshCountsSoon();
}

async function trash(msgs, opts = {}) {
  const permanent = msgs.every((m) => m.category === 'trash');
  if (permanent) {
    if (!confirm(msgs.length > 1 ? 'Delete ' + msgs.length + ' messages for good?' : 'Delete this message for good?')) { if (opts.fromSwipe) drawList(); return; }
    await Promise.all(msgs.map((m) => api('DELETE', 'messages/' + m.id)));
    removeFromList(msgs.map((m) => m.id), opts.advance);
    toast(msgs.length > 1 ? msgs.length + ' messages deleted' : 'Deleted');
  } else {
    const before = msgs.map((m) => [m.id, m.category]);
    await Promise.all(msgs.map((m) => api('DELETE', 'messages/' + m.id)));
    removeFromList(msgs.map((m) => m.id), opts.advance);
    undoable(msgs.length > 1 ? msgs.length + ' moved to Trash' : 'Moved to Trash', () => Promise.all(before.map(([id, c]) => api('PATCH', 'messages/' + id, { category: c }))));
  }
  refreshCountsSoon();
}

async function doAction(act, msgs, opts = {}) {
  msgs = msgs.filter(Boolean);
  if (!msgs.length) return;
  try {
    if (act === 'read' || act === 'star') {
      const key = act === 'read' ? 'seen' : 'starred';
      const before = msgs.map((m) => [m.id, m[key]]);
      const value = !msgs.every((m) => m[key]);
      await patchAll(msgs, { [key]: value });
      if (msgs.length > 1) {
        V.selected.clear();
        drawList();
        const what = act === 'read' ? (value ? 'Marked as read' : 'Marked as unread') : value ? 'Starred' : 'Star removed';
        undoable(what + ' (' + msgs.length + ')', () => Promise.all(before.map(([id, v]) => api('PATCH', 'messages/' + id, { [key]: v }))));
      }
    }
    else if (act === 'unread') { await patchAll(msgs, { seen: false }); if (msgs.some((m) => m.id === V.open)) closeToList(); }
    else if (act === 'move') pickMove(msgs, opts.anchor);
    else if (act === 'spam') await moveTo(msgs, msgs.every((m) => m.category === 'spam') ? 'inbox' : 'spam', opts);
    else if (act === 'trash') await trash(msgs, opts);
    else if (act === 'done') {
      const unread = msgs.filter((m) => !m.seen);
      if (unread.length) await patchAll(unread, { seen: true });
      step(1);
    }
  } catch (e) {
    toast(e.message, true);
    if (opts.fromSwipe) drawList();
  }
}

function pickMove(msgs, anchor) {
  const cats = V.scope.kind === 'box' ? BOX_CATEGORIES : categories();
  const here = msgs.every((m) => m.category === msgs[0].category) ? msgs[0].category : null;
  menu(anchor, cats.filter((c) => c !== here && c !== 'sent').map((c) => ({ label: label(c), icon: iconFor(c), run: () => moveTo(msgs, c).catch((e) => toast(e.message, true)) })),
    msgs.length > 1 ? 'Move ' + msgs.length + ' messages' : 'Move to');
}

// ---------- menus and sheets ----------

function closeLayers() {
  hideHover();
  for (const l of document.querySelectorAll('.menu-layer, .palette-layer, .preview-layer')) l.remove();
}

function menu(anchor, items, title) {
  closeLayers();
  const close = () => { layer.remove(); document.removeEventListener('keydown', onKey, true); if (anchor && anchor.focus) anchor.focus({ preventScroll: true }); };
  const buttons = items.filter(Boolean).map((it) => h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', onclick: () => { close(); it.run(); } },
    it.avatar || (it.icon ? icon(it.icon) : null), h('span', { class: 't' }, it.label, it.sub ? h('small', {}, it.sub) : null), it.n ? h('span', { class: 'n' }, it.n) : null));
  const list = h('div', { class: 'menu', role: 'menu', 'aria-label': title || 'Menu' }, title ? h('div', { class: 'menu-title' }, title) : null, buttons);
  const layer = h('div', { class: 'menu-layer' + (narrow.matches || !anchor ? ' as-sheet' : ''), onclick: (e) => { if (e.target === layer) close(); } }, list);
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const i = buttons.indexOf(document.activeElement);
      const n = (i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[n].focus();
    }
  };
  document.addEventListener('keydown', onKey, true);
  document.body.append(layer);
  if (!layer.classList.contains('as-sheet')) {
    const r = anchor.getBoundingClientRect();
    const top = r.bottom + 6 + list.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - 6 - list.offsetHeight) : r.bottom + 6;
    list.style.top = top + 'px';
    list.style.left = Math.max(8, Math.min(r.left, innerWidth - list.offsetWidth - 8)) + 'px';
  }
  if (buttons[0]) buttons[0].focus({ preventScroll: true });
  return close;
}

function openAccounts(anchor) {
  const me = S.me;
  const items = [
    { label: 'All mail', sub: me.user.address, avatar: avatarEl(me.user.address, me.user.name || me.user.address, 32), run: () => { location.hash = '#/mail/inbox'; } },
    ...S.accounts.map((a) => ({ label: a.email, sub: 'Linked · ' + providerName(a.provider), icon: 'link', run: () => { location.hash = '#/via/' + enc(a.email) + '/inbox'; } })),
    ...S.shared.map((s) => ({ label: s.email, sub: 'Shared', icon: 'users', n: boxUnread(s.email) || null, run: () => { location.hash = '#/box/' + enc(s.email) + '/inbox'; } })),
    { label: 'Accounts and settings', icon: 'settings', run: () => { location.hash = '#/settings/accounts'; } },
  ];
  menu(anchor, items, 'Accounts');
}

// ---------- reader ----------

function closeReader() {
  V.open = null;
  V.openMsg = null;
  if (!mailEl) return;
  mailEl.classList.remove('reading');
  highlight();
  put(readerEl, h('div', { class: 'empty reader-empty' }, scene('letter'), h('div', {}, 'Pick a message to read it.')));
}

function closeToList() {
  location.hash = hrefFor(V.scope, V.category);
}

async function openMessage(id) {
  if (V.open !== id) { V.zoom = 1; V.images = false; }
  V.open = id;
  highlight();
  mailEl.classList.add('reading');
  const row = itemsEl.querySelector('.row[data-id="' + CSS.escape(id) + '"]');
  if (row) row.scrollIntoView({ block: 'nearest' });
  put(readerEl, h('div', { class: 'empty' }, h('span', { class: 'muted' }, 'Loading…')));
  let r;
  try { r = await api('GET', 'messages/' + enc(id)); } catch (e) {
    if (V.open === id) put(readerEl, h('div', { class: 'empty' }, e.message, h('button', { class: 'btn small', onclick: closeToList }, 'Back')));
    return;
  }
  if (V.open !== id) return;
  V.openMsg = r;
  const listed = byId(id);
  if (listed && !listed.seen) { listed.seen = true; updateRow(listed); highlight(); refreshCountsSoon(); }
  drawReader(r);
}

function frameDoc(html, inline, images) {
  const withCid = html.replace(/cid:([^"'\s)>]+)/gi, (m, id) => inline[id] || inline[decodeURIComponent(id)] || m);
  const csp = images
    ? "default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline'; font-src data: https:"
    : "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || '#fff';
  return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
    '<meta name="viewport" content="width=device-width"><base target="_blank">' +
    '<style>html{color-scheme:light;overflow-y:hidden;background:' + paper + '}body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1917;margin:18px;overflow-wrap:anywhere;touch-action:pan-x pan-y}' +
    'img{max-width:100%;height:auto}a{color:#c2410c}pre{white-space:pre-wrap}</style></head><body>' + withCid + '</body></html>';
}

function drawReader(r) {
  const m = r.message, hd = r.headers || {};
  const images = V.images || (S.me.prefs && S.me.prefs.load_images);
  const remote = r.html && /<img[^>]+src\s*=\s*["']?https?:/i.test(r.html);
  const tbtn = (ic, text, fn, cls) => h('button', { class: 'btn small ' + (cls || ''), onclick: fn }, icon(ic), text);
  const where = V.scope.kind === 'own' ? (V.q ? 'Search' : label(V.category)) : V.scope.box || V.scope.via;
  const more = () => [
    { label: 'Mark as unread', icon: 'unread', run: () => doAction('unread', [m]) },
    m.category === 'spam'
      ? { label: 'Not spam', icon: 'check', run: () => moveTo([m], 'inbox').catch((e) => toast(e.message, true)) }
      : { label: 'Spam', icon: 'spam', run: () => moveTo([m], 'spam').catch((e) => toast(e.message, true)) },
    { label: 'Move…', icon: 'tag', run: () => pickMove([m]) },
    { label: 'Download .eml', icon: 'download', run: () => download('messages/' + enc(m.id) + '/raw', m.id + '.eml') },
  ];
  const bar = h('div', { class: 'rbar' },
    h('button', { class: 'btn ghost icon back', 'aria-label': 'Back to the list', onclick: closeToList }, icon('back')),
    h('span', { class: 'rwhere' }, where),
    h('div', { class: 'rtools' },
      tbtn('reply', 'Reply', () => reply(r, false)), tbtn('forward', 'Forward', () => reply(r, true)),
      tbtn('tag', 'Move', (e) => pickMove([m], e.currentTarget)), tbtn('trash', m.category === 'trash' ? 'Delete' : 'Trash', () => doAction('trash', [m], { advance: true }), 'danger')),
    h('span', { class: 'grow' }),
    h('button', { class: 'btn ghost icon star-btn' + (m.starred ? ' on' : ''), 'aria-label': m.starred ? 'Unstar' : 'Star', 'aria-pressed': m.starred ? 'true' : 'false', onclick: () => doAction('star', [m]) }, icon('starred')),
    h('button', { class: 'btn ghost icon', 'aria-label': 'More actions', onclick: (e) => menu(e.currentTarget, more()) }, icon('more', 'dots')));

  const notes = [];
  if (m.category === 'spam' || m.spam_score >= 3) {
    notes.push(h('div', { class: 'note warn' }, icon('spam'), h('div', { class: 'grow' }, h('b', {}, 'Spam score ' + (m.spam_score || 0).toFixed(1)),
      m.spam_reasons && m.spam_reasons.length ? h('ul', {}, m.spam_reasons.map((x) => h('li', {}, x))) : null)));
  }
  if (m.list_unsubscribe && m.category !== 'sent') {
    notes.push(h('div', { class: 'note accent' }, icon('newsletters'), h('span', { class: 'grow' }, 'Mailing list from ', h('b', {}, m.from)),
      h('button', { class: 'btn small', onclick: (e) => unsubscribe(m.id, false, e.currentTarget) }, 'Unsubscribe')));
  }
  if (remote && !images) {
    notes.push(h('div', { class: 'note' }, icon('image'), h('span', { class: 'grow' }, 'Remote images are hidden, so the sender cannot see that you opened this.'),
      h('button', { class: 'btn small', onclick: () => { V.images = true; drawReader(r); } }, 'Show images')));
  }

  let body;
  if (r.html) {
    const frame = h('iframe', { sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer', title: 'Message' });
    frame.srcdoc = frameDoc(r.html, r.inline || {}, images);
    frame.addEventListener('load', () => wireFrame(frame));
    body = h('div', { class: 'msg-body html' }, frame);
  } else {
    body = h('div', { class: 'msg-body' }, h('pre', { class: 'plain' }, r.text || ''));
  }

  const via = m.account ? viaName(m.account) : null;
  const sender = h('div', { class: 'sender' },
    avatarEl(m.from, m.from_name || m.from, 42),
    h('div', { class: 'meta' },
      h('div', { class: 'who' }, h('b', {}, m.from_name || m.from), m.from_name ? h('span', { class: 'addr' }, '<' + m.from + '>') : null,
        via ? h('span', { class: 'badge' }, 'via ' + via) : V.scope.kind === 'box' ? h('span', { class: 'badge accent' }, 'shared') : null),
      h('div', { class: 'muted' }, 'to ' + (hd.to || m.to || m.mailbox) + (hd.cc ? ', cc ' + hd.cc : '') + ' · ' + fmtFull(m.received))));

  const files = (r.attachments || []).length ? h('div', { class: 'files' }, r.attachments.map((a) => {
    const kind = a.danger ? null : previewKind(a);
    const path = 'messages/' + enc(m.id) + '/attachments/' + a.index;
    const btn = h('button', { class: 'file' + (a.danger ? ' danger' : a.warning ? ' warn' : ''), title: a.warning || (kind ? 'Preview ' + a.filename : 'Save ' + a.filename) },
      icon(a.danger || a.warning ? 'alert' : kind === 'image' ? 'image' : 'clip'),
      h('span', { class: 'fname' }, a.filename), h('span', { class: 'muted' }, fmtSize(a.size)),
      a.warning ? h('span', { class: 'fwarn' }, a.warning) : null);
    btn.addEventListener('click', () => {
      if (pressFired) return;
      hideHover();
      if (kind) previewAttachment(path, a, kind); else saveAttachment(path, a);
    });
    if (kind) {
      pressPreview(btn, () => previewAttachment(path, a, kind));
      hoverPreview(btn, path, a, kind);
    }
    return btn;
  })) : null;

  const big = (ic, text, fn, cls) => h('button', { class: 'act ' + (cls || ''), onclick: fn }, icon(ic), text);
  const actions = h('div', { class: 'ractions' },
    big('reply', 'Reply', () => reply(r, false), 'primary'), big('forward', 'Forward', () => reply(r, true)),
    big('tag', 'Move', () => pickMove([m])), big('trash', m.category === 'trash' ? 'Delete' : 'Trash', () => doAction('trash', [m], { advance: true }), 'danger'));

  const scroll = h('div', { class: 'rscroll' }, h('h1', {}, m.subject || '(no subject)'), sender, notes, body, files);
  put(readerEl, bar, scroll, actions);
  scroll.scrollTop = 0;
  readerGestures(scroll);
}

let pressFired = false;
/// Force click on a Mac, press and hold everywhere else.
function pressPreview(el, fn) {
  let t = 0;
  el.addEventListener('webkitmouseforcedown', (e) => { e.preventDefault(); pressFired = true; fn(); setTimeout(() => { pressFired = false; }, 400); });
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    pressFired = false;
    t = setTimeout(() => { pressFired = true; haptic('impact'); fn(); setTimeout(() => { pressFired = false; }, 400); }, isMac ? 900 : 550);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => clearTimeout(t));
  el.addEventListener('contextmenu', (e) => { if (pressFired) e.preventDefault(); });
}

let frameDocRef = null;
function setZoom(z) {
  V.zoom = Math.max(0.6, Math.min(3, z));
  if (frameDocRef && frameDocRef.body) {
    frameDocRef.body.style.zoom = V.zoom;
    fitFrame();
  }
  const pre = readerEl && readerEl.querySelector('pre.plain');
  if (pre) pre.style.fontSize = 15 * V.zoom + 'px';
}

function fitFrame() {
  const frame = readerEl && readerEl.querySelector('iframe');
  if (!frame || !frameDocRef) return;
  const d = frameDocRef;
  frame.style.height = Math.max(d.documentElement.scrollHeight, d.body ? d.body.scrollHeight : 0) + 'px';
}

function wireFrame(frame) {
  const doc = frame.contentDocument;
  if (!doc) return;
  frameDocRef = doc;
  if (V.zoom !== 1 && doc.body) doc.body.style.zoom = V.zoom;
  fitFrame();
  doc.addEventListener('load', fitFrame, true);
  setTimeout(fitFrame, 250);
  if (window.ResizeObserver && doc.body) new ResizeObserver(fitFrame).observe(doc.body);
  doc.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    e.preventDefault();
    if (!pressFired) followLink(a.getAttribute('href'));
  });
  for (const a of doc.querySelectorAll('a[href]')) pressPreview(a, () => previewLink(a.getAttribute('href')));
  doc.addEventListener('wheel', onReaderWheel, { passive: false });
  zoomGestures(doc);
}

function followLink(href, confirmed) {
  if (!href || href.startsWith('#')) return;
  if (!confirmed && openMsgIsSpam()) { spamLink(href); return; }
  if (/^mailto:/i.test(href)) {
    const [addr, query] = href.slice(7).split('?');
    const q = new URLSearchParams(query || '');
    newMessage({ to: decodeURIComponent(addr), subject: q.get('subject') || '', text: q.get('body') || undefined });
    return;
  }
  if (/^https?:/i.test(href)) openExternal(href);
}

let backAcc = 0, backTimer = 0, backLock = 0, gesture = false;
function onReaderWheel(e) {
  if (e.ctrlKey) {
    e.preventDefault();
    if (!gesture) setZoom(V.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
    return;
  }
  if (isMobile || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Date.now() < backLock) return;
  const doc = frameDocRef;
  const scrolledLeft = doc && doc.scrollingElement ? doc.scrollingElement.scrollLeft > 0 : false;
  if (scrolledLeft && e.currentTarget === doc) return;
  if (e.deltaX < 0) {
    backAcc += -e.deltaX * (e.deltaMode === 1 ? 16 : 1);
    clearTimeout(backTimer);
    backTimer = setTimeout(() => { backAcc = 0; }, 220);
    if (backAcc > 160) { backAcc = 0; backLock = Date.now() + 800; closeToList(); }
  }
}

function zoomGestures(target) {
  let base = 1;
  target.addEventListener('gesturestart', (e) => { e.preventDefault(); gesture = true; base = V.zoom; });
  target.addEventListener('gesturechange', (e) => { e.preventDefault(); setZoom(base * e.scale); });
  target.addEventListener('gestureend', (e) => { e.preventDefault(); gesture = false; });
  let pinch = null;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  target.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = { d0: dist(e.touches), z0: V.zoom }; }, { passive: true });
  target.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    setZoom(pinch.z0 * dist(e.touches) / pinch.d0);
  }, { passive: false });
  target.addEventListener('touchend', () => { pinch = null; });
}

function readerGestures(scroll) {
  readerEl.onwheel = onReaderWheel;
  zoomGestures(scroll);
  if (!isMobile && !narrow.matches) return;
  // Swipe in from the left edge to go back, like the system gesture.
  let s = null;
  readerEl.onpointerdown = (e) => { if (e.pointerType !== 'mouse' && e.clientX < 28) s = { x0: e.clientX, y0: e.clientY }; };
  readerEl.onpointermove = (e) => {
    if (!s) return;
    const dx = e.clientX - s.x0;
    if (Math.abs(e.clientY - s.y0) > 60) { s = null; readerEl.style.transform = ''; return; }
    if (dx > 0) readerEl.style.transform = 'translateX(' + dx * 0.6 + 'px)';
    if (dx > 110) { s = null; readerEl.style.transform = ''; closeToList(); }
  };
  readerEl.onpointerup = readerEl.onpointercancel = () => { s = null; readerEl.style.transform = ''; };
}

function previewLayer(content, cls) {
  closeLayers();
  const close = () => layer.remove();
  const layer = h('div', { class: 'preview-layer' + (cls ? ' ' + cls : ''), onclick: (e) => { if (e.target === layer) close(); } }, h('div', { class: 'preview' }, ...content(close)));
  layer.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.body.append(layer);
  const b = layer.querySelector('button');
  if (b) b.focus();
}

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => toast('Link copied'), () => toast('Copying is blocked here, select the address instead', true));
}

function previewLink(href) {
  if (!href || href.startsWith('#')) return;
  if (openMsgIsSpam()) { spamLink(href); return; }
  previewLayer((close) => [
    h('div', { class: 'preview-head' }, icon('link'), h('b', {}, 'Link')),
    h('p', { class: 'preview-url' }, href),
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn', onclick: () => { copyText(href); close(); } }, icon('copy'), 'Copy'),
      h('button', { class: 'btn primary', onclick: () => { close(); followLink(href, true); } }, icon('external'), /^mailto:/i.test(href) ? 'Write' : 'Open')),
  ]);
}

const openMsgIsSpam = () => !!(V.openMsg && V.openMsg.message.category === 'spam');

/// Links in Spam go through this question, as on the web panel's warning page.
function spamLink(href) {
  let url = null;
  try { url = new URL(href); } catch { /* shown as invalid */ }
  const ok = url && /^(https?|mailto):$/.test(url.protocol);
  const mail = ok && url.protocol === 'mailto:';
  previewLayer((close) => [
    h('div', { class: 'go-icon' }, icon('alert')),
    h('h2', { class: 'go-title' }, 'Open this link?'),
    h('p', { class: 'muted' }, 'It comes from a message in Spam. Links like this often lead to fake login pages or downloads that harm your computer.'),
    ok ? h('div', { class: 'go-host' }, h('span', { class: 'muted' }, mail ? 'Mail to' : 'Goes to'), h('b', {}, mail ? url.pathname : url.hostname)) : h('div', { class: 'error' }, 'This is not a web address.'),
    ok ? h('p', { class: 'preview-url' }, href) : null,
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn primary', onclick: close }, 'Close'),
      ok ? h('button', { class: 'btn', onclick: () => { close(); followLink(href, true); } }, mail ? 'Write anyway' : 'Open anyway') : null,
      ok ? h('button', { class: 'btn', onclick: () => copyText(href) }, icon('copy'), 'Copy link') : null),
  ], 'go');
}

function previewKind(a) {
  const t = (a.content_type || '').toLowerCase(), n = (a.filename || '').toLowerCase();
  if (/^image\/(png|jpe?g|gif|webp|avif|bmp)$/.test(t) || /\.(png|jpe?g|gif|webp|avif|bmp)$/.test(n)) return 'image';
  // Android's WebView cannot draw PDFs, so there they are only saved.
  if ((t === 'application/pdf' || n.endsWith('.pdf')) && platform !== 'android') return 'pdf';
  if (/^text\/(plain|csv)$/.test(t) || /\.(txt|csv|log|md)$/.test(n)) return 'text';
  return null;
}

const previews = new Map();
/// An object URL for images and PDFs, the text itself for text files. Kept while the app runs.
function previewData(path, a, kind) {
  if (!previews.has(path)) {
    previews.set(path, api('GET', path).then(async (blob) => {
      if (kind === 'text') return (await blob.slice(0, 200000).text());
      const type = kind === 'pdf' ? 'application/pdf' : a.content_type || 'image/png';
      return URL.createObjectURL(new Blob([blob], { type }));
    }));
  }
  return previews.get(path).catch((e) => { previews.delete(path); throw e; });
}

function previewBody(kind, data, name) {
  if (kind === 'image') return h('img', { src: data, alt: name });
  if (kind === 'pdf') return h('iframe', { src: data + '#toolbar=0&navpanes=0', title: name });
  return h('pre', {}, data);
}

let hoverEl = null, hoverTimer = 0;
function hideHover() {
  clearTimeout(hoverTimer);
  if (hoverEl) { hoverEl.remove(); hoverEl = null; }
}

function hoverPreview(btn, path, a, kind) {
  if (isMobile) return;
  btn.addEventListener('mouseenter', () => {
    if (narrow.matches) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(async () => {
      hideHover();
      const w = kind === 'pdf' ? 420 : 320, hgt = kind === 'pdf' ? 540 : 260;
      const box = h('div', { class: 'hover-preview ' + kind, style: 'width:' + w + 'px;height:' + hgt + 'px' }, h('div', { class: 'empty' }, 'Loading…'));
      const r = btn.getBoundingClientRect();
      const top = r.top - hgt - 8 > 8 ? r.top - hgt - 8 : Math.min(innerHeight - hgt - 8, r.bottom + 8);
      box.style.top = Math.max(8, top) + 'px';
      box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
      hoverEl = box;
      document.body.append(box);
      try {
        const data = await previewData(path, a, kind);
        if (hoverEl === box) put(box, previewBody(kind, data, a.filename));
      } catch (e) { if (hoverEl === box) put(box, h('div', { class: 'empty' }, e.message)); }
    }, 350);
  });
  btn.addEventListener('mouseleave', hideHover);
}

async function previewAttachment(path, a, kind) {
  hideHover();
  kind = kind || (a.danger ? null : previewKind(a));
  if (!kind) { saveAttachment(path, a); return; }
  const body = h('div', { class: 'preview-body ' + kind }, h('div', { class: 'empty' }, 'Loading…'));
  previewLayer((close) => [
    h('div', { class: 'preview-head' }, icon(kind === 'image' ? 'image' : 'clip'), h('b', {}, a.filename), h('span', { class: 'muted' }, fmtSize(a.size)),
      h('button', { class: 'btn small', onclick: () => saveAttachment(path, a) }, icon('download'), 'Download'),
      h('button', { class: 'btn small icon ghost', 'aria-label': 'Close', onclick: close }, icon('x'))),
    a.warning ? h('div', { class: 'note warn' }, icon('alert'), a.warning) : null,
    body,
  ], 'viewer');
  try { put(body, previewBody(kind, await previewData(path, a, kind), a.filename)); } catch (e) { put(body, h('div', { class: 'empty' }, e.message)); }
}

/// Dangerous files (a zip bomb, or malware on VirusTotal) are only saved after a question.
function saveAttachment(path, a) {
  if (a.danger && !confirm(a.filename + '\n\n' + (a.warning || 'This file looks dangerous.') + '\n\nDownload it anyway?')) return;
  download(path, a.filename);
}

async function download(path, name) {
  try {
    const blob = await api('GET', path);
    const saved = await saveFile(blob, name);
    if (saved) toast('Saved to Downloads', false, isMobile ? undefined : { label: 'Show', run: () => reveal(saved) });
  } catch (e) { toast(e.message, true); }
}

async function unsubscribe(messageId, block, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await api('POST', 'newsletters/unsubscribe', { message_id: messageId, block });
    if (r.method === 'link' && r.url) { openExternal(r.url); toast('The sender wants you to confirm on their page'); }
    else toast(r.method === 'one-click' ? 'Unsubscribed' : 'Unsubscribe mail sent');
    if (block) toast('Sender blocked, their mail now goes to Trash');
    S.me = await api('GET', 'me');
    return r;
  } catch (e) { toast(e.message, true); } finally { if (btn) btn.disabled = false; }
  return null;
}

// ---------- compose ----------

function composeCtx() {
  return {
    me: S.me, accounts: S.accounts, shared: S.shared,
    box: V.scope && V.scope.kind === 'box' && mailEl ? V.scope.box : null,
    onSent: () => { if (V.category === 'sent' && mailEl) loadList(true); refreshCountsSoon(); },
  };
}

function newMessage(pre) { compose(pre || {}, composeCtx()); }

function reply(r, forward) {
  const m = r.message, hd = r.headers || {};
  const quoted = (r.text || '').split('\n').map((l) => '> ' + l).join('\n');
  const when = fmtFull(m.received);
  const via = S.accounts.find((a) => a.email === m.account) || S.shared.find((s) => s.email === m.mailbox);
  const account = via ? via.id : undefined;
  if (forward) {
    newMessage({ account, subject: /^fwd?:/i.test(m.subject) ? m.subject : 'Fwd: ' + m.subject,
      text: '\n\n---------- Forwarded message ----------\nFrom: ' + (hd.from || m.from) + '\nDate: ' + when + '\nSubject: ' + m.subject + '\nTo: ' + (hd.to || '') + '\n\n' + (r.text || '') });
  } else {
    newMessage({ account, to: hd.reply_to || hd.from || m.from, subject: /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject,
      text: '\n\nOn ' + when + ', ' + (m.from_name || m.from) + ' wrote:\n' + quoted, in_reply_to: hd.message_id });
  }
}

const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
let pageDrag = 0;
window.addEventListener('dragenter', (e) => {
  if (!S.me || !hasFiles(e) || document.querySelector('.compose-layer')) return;
  pageDrag++;
  document.body.classList.add('page-drop');
});
window.addEventListener('dragleave', () => { pageDrag = Math.max(0, pageDrag - 1); if (!pageDrag) document.body.classList.remove('page-drop'); });
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  pageDrag = 0;
  document.body.classList.remove('page-drop');
  if (S.me && !document.querySelector('.compose-layer')) newMessage({ files: [...e.dataTransfer.files] });
});

// ---------- counts and live updates ----------

async function refreshCounts() {
  if (!S.me) return;
  try { S.counts = await api('GET', 'mailbox/counts'); } catch { /* keep the old numbers */ }
  await Promise.all(S.shared.map(async (s) => {
    try { S.boxCounts[s.email] = await api('GET', 'mailbox/counts?mailbox=' + enc(s.email)); } catch { /* not reachable now */ }
  }));
  const unread = unreadOf(S.counts, 'inbox');
  document.title = unread ? '(' + unread + ') wren' : 'wren';
  setUnread(unread);
  drawSide();
  drawTabs();
  if (mailEl && main.contains(mailEl)) drawHead();
}
const refreshCountsSoon = debounce(refreshCounts, 300);

const loops = new Map();

function ensureLive() {
  if (!S.me) return;
  const wanted = new Set(['']);
  if (V.scope && V.scope.kind === 'box' && mailEl) wanted.add(V.scope.box);
  if (settings.notify && settings.notifyShared) for (const s of S.shared) wanted.add(s.email);
  for (const [k, l] of loops) if (!wanted.has(k)) { l.ctrl.abort(); loops.delete(k); }
  for (const k of wanted) if (!loops.has(k)) liveLoop(k);
}

async function recent(box) {
  const q = new URLSearchParams({ limit: 20 });
  if (settings.notifyInboxOnly) q.set('category', 'inbox');
  if (box) q.set('mailbox', box);
  return (await api('GET', 'mailbox?' + q)).messages;
}

/// The server holds /api/mailbox/wait open until something changes, so new mail shows up at once.
async function liveLoop(box) {
  const l = { ctrl: new AbortController(), version: null, seen: 0 };
  loops.set(box, l);
  try { l.seen = Math.max(0, ...(await recent(box)).map((m) => m.received)); } catch { l.seen = Date.now() / 1000; }
  while (loops.get(box) === l) {
    try {
      const q = new URLSearchParams();
      if (box) q.set('mailbox', box);
      if (l.version != null) q.set('since', l.version);
      const r = await api('GET', 'mailbox/wait?' + q, undefined, { signal: l.ctrl.signal });
      if (loops.get(box) !== l) return;
      if (l.version != null && r.version !== l.version) changed(box, l);
      l.version = r.version;
    } catch {
      if (l.ctrl.signal.aborted || loops.get(box) !== l) return;
      await sleep(4000);
    }
  }
}

function changed(box, l) {
  refreshCountsSoon();
  const viewing = mailEl && main.contains(mailEl) && V.scope && (box ? V.scope.kind === 'box' && V.scope.box === box : V.scope.kind !== 'box');
  if (viewing && !V.q && V.offset <= 50 && !inSelect() && !swiping) loadList(true);
  announce(box, l);
}

async function announce(box, l) {
  if (!settings.notify || (box && !settings.notifyShared)) return;
  let list;
  try { list = await recent(box); } catch { return; }
  const fresh = list.filter((m) => !m.seen && m.received > l.seen && !['sent', 'spam', 'trash'].includes(m.category));
  l.seen = Math.max(l.seen, ...list.map((m) => m.received));
  if (!fresh.length || (document.visibilityState === 'visible' && document.hasFocus())) return;
  if (fresh.length === 1) {
    const m = fresh[0];
    notify((m.from_name || m.from) + (box ? ' · ' + box : ''), (m.subject || '(no subject)') + (m.preview ? '\n' + m.preview : ''));
  } else {
    notify((box || 'wren') + ' · ' + fresh.length + ' new', (fresh[0].subject || '(no subject)') + ', and ' + (fresh.length - 1) + ' more');
  }
}

// ---------- pages ----------

function page(title, lead, ...content) {
  put(main, h('div', { class: 'page' }, h('h1', {}, title), lead ? h('p', { class: 'lead' }, lead) : null, ...content));
}

function pageShared() {
  const group = (items) => h('div', { class: 'group' }, items);
  const row = (href, dot, text, sub, n) => h('a', { class: 'group-row', href },
    h('span', { class: 'dot ' + dot }), h('span', { class: 'grow' }, h('span', { class: 'gr-t' }, text), sub ? h('small', {}, sub) : null),
    n ? h('span', { class: 'count' }, n) : null, icon('chevron'));
  page('Shared', 'Mailboxes your team shares with you, and the accounts you linked yourself.',
    S.shared.length ? [h('h6', { class: 'group-label' }, 'Shared'), group(S.shared.map((s) => row('#/box/' + enc(s.email) + '/inbox', 'accent', s.email, providerName(s.provider), boxUnread(s.email))))] : null,
    S.accounts.length ? [h('h6', { class: 'group-label' }, 'Linked'), group(S.accounts.map((a) => row('#/via/' + enc(a.email) + '/inbox', 'grey', a.email, providerName(a.provider))))] : null,
    !S.shared.length && !S.accounts.length ? h('div', { class: 'empty' }, scene('tag'), h('div', {}, 'Nothing shared with you yet. An admin can share a mailbox such as info@ in the web panel.')) : null);
}

async function pageNewsletters() {
  const lead = 'Every mailing list that writes to you, by sender. Unsubscribing uses the one-click method when the sender offers it.';
  page('Unsubscribe', lead, h('p', { class: 'muted' }, 'Loading…'));
  let r;
  try { r = await api('GET', 'newsletters'); } catch (e) { toast(e.message, true); return; }
  if (parseRoute().page !== 'newsletters') return;
  const blocked = new Set(((S.me.prefs && S.me.prefs.blocked) || []).map((x) => x.toLowerCase()));
  const toggleBlock = async (sender, on) => {
    const p = { ...S.me.prefs };
    p.blocked = on ? [...(p.blocked || []), sender] : (p.blocked || []).filter((b) => b.toLowerCase() !== sender);
    try {
      const res = await api('PUT', 'me/prefs', p);
      S.me.prefs = res.prefs;
      toast(on ? 'Blocked, their mail goes to Trash' : 'Unblocked', false, { label: 'Undo', run: () => toggleBlock(sender, !on) });
      pageNewsletters();
    } catch (e) { toast(e.message, true); }
  };
  const items = r.senders.map((s) => {
    const isBlocked = blocked.has(s.sender) || s.blocked;
    return h('div', { class: 'nl' },
      avatarEl(s.sender, s.name || s.sender, 40),
      h('div', { class: 'nl-main' },
        h('div', { class: 'nl-top' }, h('b', {}, s.name || s.sender), h('span', { class: 'badge' }, s.count),
          s.unsubscribed ? h('span', { class: 'badge good' }, 'unsubscribed') : s.one_click ? h('span', { class: 'badge accent' }, 'one-click') : null,
          isBlocked ? h('span', { class: 'badge warn' }, 'blocked') : null),
        h('div', { class: 'muted nl-sub' }, s.sender + ' · ' + (s.last_subject || '') + ' · ' + fmtTime(s.last_received))),
      h('div', { class: 'nl-btns' },
        s.can_unsubscribe && !s.unsubscribed ? h('button', { class: 'btn small', onclick: async (e) => { if (await unsubscribe(s.message_id, false, e.currentTarget)) pageNewsletters(); } }, 'Unsubscribe') : null,
        isBlocked ? h('button', { class: 'btn small', onclick: () => toggleBlock(s.sender, false) }, 'Unblock')
          : h('button', { class: 'btn small danger', onclick: () => toggleBlock(s.sender, true) }, icon('block'), 'Block')));
  });
  page('Unsubscribe', lead, items.length ? h('div', { class: 'group' }, items) : h('div', { class: 'empty' }, scene('read'), h('div', {}, 'No mailing lists yet.')));
}

// ---------- command palette ----------

function openPalette() {
  if (!S.me || document.querySelector('.palette-layer')) return;
  closeLayers();
  const input = h('input', { type: 'text', placeholder: 'Search mail or run a command', 'aria-label': 'Search mail or run a command', autocomplete: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'pal-list', role: 'listbox', 'aria-label': 'Results' });
  const close = () => layer.remove();
  const layer = h('div', { class: 'palette-layer', onclick: (e) => { if (e.target === layer) close(); } },
    h('div', { class: 'palette', role: 'dialog', 'aria-label': 'Search and commands' }, h('div', { class: 'pal-input' }, icon('search'), input, h('kbd', {}, 'Esc')), list));
  let items = [], idx = 0, mails = [], seq = 0;
  const go = (hash) => () => { location.hash = hash; };
  const commands = () => [
    { label: 'New message', icon: 'compose', kbd: 'C', run: () => newMessage() },
    ...['inbox', 'starred', 'newsletters', 'notifications', 'sent', 'spam', 'trash'].map((c) => ({ label: 'Go to ' + label(c), icon: iconFor(c), run: go('#/mail/' + c) })),
    ...categories().filter((c) => !BUILTIN.includes(c)).map((c) => ({ label: 'Go to ' + c, icon: 'tag', run: go('#/mail/' + enc(c)) })),
    ...S.shared.map((s) => ({ label: 'Open shared mailbox ' + s.email, icon: 'users', run: go('#/box/' + enc(s.email) + '/inbox') })),
    ...S.accounts.map((a) => ({ label: 'Show mail from ' + a.email, icon: 'link', run: go('#/via/' + enc(a.email) + '/inbox') })),
    { label: 'Unsubscribe from mailing lists', icon: 'unsub', run: go('#/newsletters') },
    { label: 'Settings', icon: 'settings', kbd: mod + ' ,', run: go('#/settings') },
    { label: 'Gestures and keyboard', icon: 'keyboard', run: go('#/settings/gestures') },
    ...['system', 'light', 'dark'].map((t) => ({ label: 'Theme: ' + t[0].toUpperCase() + t.slice(1), icon: 'moon', run: () => { saveSettings({ theme: t }); applyTheme(); } })),
    { label: 'Fetch new mail now', icon: 'refresh', run: () => refreshAll() },
    { label: 'Log out', icon: 'logout', run: () => ctx.signOut() },
  ];
  const mark = () => list.querySelectorAll('.pal-item').forEach((b, i) => { b.classList.toggle('on', i === idx); b.setAttribute('aria-selected', i === idx ? 'true' : 'false'); if (i === idx) b.scrollIntoView({ block: 'nearest' }); });
  const run = (i) => { const it = items[i]; if (!it) return; close(); it.run(); };
  const draw = () => {
    const raw = input.value.trim(), t = raw.toLowerCase();
    items = [];
    if (t) items.push({ label: 'Search mail for “' + raw + '”', icon: 'search', run: () => searchFor(raw) });
    items.push(...commands().filter((c) => !t || c.label.toLowerCase().includes(t)).slice(0, t ? 6 : 9));
    items.push(...mails.map((m) => ({ label: m.subject || '(no subject)', sub: (m.from_name || m.from) + ' · ' + label(m.category) + ' · ' + fmtTime(m.received), icon: 'mail',
      run: go('#/mail/' + enc(m.category) + '/' + enc(m.id)) })));
    idx = Math.max(0, Math.min(idx, items.length - 1));
    put(list, items.map((it, i) => h('button', { class: 'pal-item', role: 'option', onmousemove: () => { if (idx !== i) { idx = i; mark(); } }, onclick: () => run(i) },
      icon(it.icon || 'chevron'), h('span', { class: 'pal-t' }, it.label, it.sub ? h('small', {}, it.sub) : null), it.kbd ? h('kbd', {}, it.kbd) : null)));
    mark();
  };
  const searchMail = debounce(async () => {
    const t = input.value.trim(), my = ++seq;
    if (t.length < 2) { mails = []; draw(); return; }
    try { const r = await api('GET', 'mailbox?' + new URLSearchParams({ q: t, limit: 6 })); if (my === seq) { mails = r.messages; draw(); } } catch { /* offline */ }
  }, 220);
  input.addEventListener('input', () => { idx = 0; draw(); searchMail(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); idx = (idx + 1) % Math.max(1, items.length); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); idx = (idx - 1 + items.length) % Math.max(1, items.length); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(idx); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  document.body.append(layer);
  draw();
  input.focus();
}

function searchFor(q) {
  V.pendingQ = q;
  if (location.hash.startsWith('#/mail/inbox') && !location.hash.slice(12).includes('/')) route();
  else location.hash = '#/mail/inbox';
}

// ---------- keyboard ----------

function current() {
  if (V.selected.size) return selectedMessages();
  if (V.open) return [byId(V.open) || (V.openMsg && V.openMsg.message)].filter(Boolean);
  return [];
}

function step(dir) {
  if (!mailEl) return;
  const vis = visible();
  if (!vis.length) return;
  const i = vis.findIndex((m) => m.id === V.open);
  const next = i < 0 ? vis[0] : vis[i + dir];
  if (next) location.hash = hrefFor(V.scope, V.category, next.id);
  else if (dir > 0 && i >= 0 && !V.done) loadList(false);
}

document.addEventListener('keydown', (e) => {
  if (!S.me) return;
  const k = e.key;
  const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
  const layer = document.querySelector('.compose-layer, .palette-layer, .menu-layer, .preview-layer');
  if (modDown(e) && k.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (modDown(e) && k.toLowerCase() === 'z' && !typing && lastUndo) { e.preventDefault(); runUndo(); return; }
  if (modDown(e) && k === ',') { e.preventDefault(); location.hash = '#/settings'; return; }
  if (modDown(e) && k.toLowerCase() === 'n' && !layer) { e.preventDefault(); newMessage(); return; }
  if (typing || layer || e.ctrlKey || e.metaKey || e.altKey) return;
  const inMail = mailEl && main.contains(mailEl);
  if (k === 'c') newMessage();
  else if (k === '/') openPalette();
  else if (!inMail) return;
  else if (k === 'j') step(1);
  else if (k === 'k') step(-1);
  else if (k === 'r' && V.openMsg) reply(V.openMsg, false);
  else if (k === 'f' && V.openMsg) reply(V.openMsg, true);
  else if (k === 'e') doAction('done', current());
  else if (k === '#' || k === 'Delete') doAction('trash', current(), { advance: true });
  else if (k === 's') doAction('star', current());
  else if (k === 'u') doAction('unread', current());
  else if (k === 'Escape') { if (inSelect()) clearSelection(); else if (V.open) closeToList(); else return; }
  else return;
  e.preventDefault();
});

narrow.addEventListener('change', () => { if (mailEl) drawHead(); });
