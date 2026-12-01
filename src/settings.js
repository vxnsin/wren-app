import { h, put, icon, toast, busy, toggle, cleanHtml, escapeHtml, squareImage, fmtTime } from './lib/dom.js';
import {
  api, settings, saveSettings, applyTheme, isMobile, platform, mod, notificationsAllowed,
  autostartSupported, autostartEnabled, setAutostart, openExternal,
} from './lib/core.js';
import { appUpdate, appUpdatesSupported, checkApp, installApp, onAppUpdate } from './lib/updates.js';

const PROVIDERS = {
  gmail: { name: 'Gmail', help: 'Turn on 2-step verification for your Google account, then create an app password at myaccount.google.com/apppasswords and paste it here.' },
  icloud: { name: 'iCloud', help: 'Create an app-specific password at account.apple.com under Sign-In and Security, and use your iCloud address.' },
  proton: { name: 'Proton', help: 'Proton has no direct IMAP. Install Proton Mail Bridge on the machine that runs wren, sign in there, and use the password the Bridge shows.' },
  outlook: { name: 'Outlook', help: 'Microsoft only allows OAuth sign-in for Outlook.com and Hotmail, which wren does not support. Forward your Outlook mail to your wren address instead.', blocked: true },
  yahoo: { name: 'Yahoo', help: 'Create an app password in your Yahoo account security settings.' },
  gmx: { name: 'GMX', help: 'Allow IMAP access in the GMX settings under POP3 & IMAP, then use your normal password.' },
  webde: { name: 'WEB.DE', help: 'Allow IMAP access in the WEB.DE settings under POP3 & IMAP, then use your normal password.' },
  other: { name: 'Other (IMAP)', help: 'Any provider with IMAP and SMTP. Enter the servers from your provider’s help page.' },
};
export const providerName = (p) => (PROVIDERS[p] || PROVIDERS.other).name;

export const SWIPE_CHOICES = [['read', 'Read / unread'], ['star', 'Star'], ['move', 'Move to a category'], ['trash', 'Move to Trash'], ['spam', 'Spam'], ['none', 'Nothing']];

const SECTIONS = [
  ['profile', 'Profile and signature', 'user'],
  ['accounts', 'Accounts', 'users'],
  ['gestures', isMobile ? 'Swipe and gestures' : 'Gestures and keyboard', 'hand'],
  ['notifications', 'Notifications', 'bell'],
  ['appearance', 'Appearance', 'palette'],
  ['updates', 'Updates', 'download'],
  ['spamfilter', 'Spam filter', 'spam', 'admin'],
];

const wide = () => !matchMedia('(max-width: 760px)').matches;
let nav0 = 0;
const sectionsFor = (ctx) => SECTIONS.filter((s) => !s[3] || ctx.me.user.admin);

export function renderSettings(main, section, ctx) {
  if (!section && wide()) section = 'profile';
  if (!section) return put(main, mobileRoot(ctx));
  const known = sectionsFor(ctx).find((s) => s[0] === section);
  if (!known) { location.hash = '#/settings'; return; }
  const body = h('div', { class: 'set-body' });
  const nav = h('nav', { class: 'set-nav', 'aria-label': 'Settings sections' },
    sectionsFor(ctx).map(([k, t, ic, admin]) => [admin && !nav0++ ? h('h6', {}, 'Server') : null, h('a', { href: '#/settings/' + k, class: k === section ? 'on' : '' }, icon(ic), t)]));
  nav0 = 0;
  put(main, h('div', { class: 'settings' }, nav,
    h('section', { class: 'set-main' },
      h('div', { class: 'set-top' }, h('a', { class: 'btn ghost icon set-back', href: '#/settings', 'aria-label': 'All settings' }, icon('back')), h('h1', {}, known[1])),
      body)));
  ({ profile, accounts, gestures, notifications, appearance, updates, spamfilter })[section](body, ctx);
}

// ---------- shared bits ----------

const card = (...c) => h('div', { class: 'set-card' }, ...c);
const cardTitle = (t, extra) => h('div', { class: 'set-card-head' }, h('b', {}, t), extra || null);

function switchRow(title, sub, checked, onchange) {
  return h('label', { class: 'set-row' },
    h('span', { class: 'set-text' }, h('span', {}, title), sub ? h('small', {}, sub) : null),
    toggle(checked, onchange, title));
}

function linkRow(href, title, value) {
  return h('a', { class: 'set-row link', href },
    h('span', { class: 'set-text' }, h('span', {}, title)), value ? h('span', { class: 'set-value' }, value) : null, icon('chevron'));
}

async function savePrefs(ctx, change) {
  const p = { ...(ctx.me.prefs || {}), ...change };
  const r = await api('PUT', 'me/prefs', p);
  ctx.me.prefs = r.prefs;
  ctx.me.categories = r.categories;
  return r;
}

function trayWord() {
  return platform === 'macos' ? 'menu bar' : 'system tray';
}

// ---------- mobile overview ----------

function mobileRoot(ctx) {
  const me = ctx.me, prefs = me.prefs || {};
  const pick = h('input', { type: 'file', accept: 'image/*', class: 'hide' });
  pick.addEventListener('change', () => uploadAvatar(ctx, pick.files[0], () => renderSettings(document.querySelector('.main'), null, ctx)));
  const sig = prefs.signature_html ? 'HTML' + (/<img/i.test(prefs.signature_html) ? ', with logo' : '') : prefs.signature ? 'Plain text' : 'None';
  const short = { read: 'Read', star: 'Star', move: 'Move', trash: 'Trash', spam: 'Spam', none: '–' };
  const swipe = settings.swipe ? ['rightShort', 'rightLong', 'leftShort', 'leftLong'].map((k) => short[settings.swipeActions[k]] || '–').join(' · ') : 'Off';
  return h('div', { class: 'page set-root' },
    h('h1', {}, 'Settings'),
    h('div', { class: 'profile-card' },
      h('button', { class: 'pc-avatar', 'aria-label': 'Change your picture', onclick: () => pick.click() },
        ctx.avatarEl(me.user.address, me.user.name || me.user.address, 64), h('span', { class: 'pc-cam' }, icon('camera'))),
      h('div', { class: 'pc-text' }, h('b', {}, me.user.name || me.user.address.split('@')[0]), h('span', {}, me.user.address),
        h('small', { class: prefs.avatar_public ? 'accent' : 'muted' }, prefs.avatar_public ? 'Picture shown to other wren servers' : 'Picture stays on this server')),
      pick),
    h('div', { class: 'group' },
      linkRow('#/settings/profile', 'Signature', sig),
      linkRow('#/settings/accounts', 'Linked accounts', ctx.accounts.length ? ctx.accounts.map((a) => providerName(a.provider)).join(', ') : 'None'),
      linkRow('#/settings/gestures', 'Swipe actions', swipe),
      linkRow('#/settings/updates', 'Updates', updateSummary(ctx)),
      ctx.me.user.admin ? linkRow('#/settings/spamfilter', 'Spam filter', 'Server') : null),
    h('h6', { class: 'group-label' }, 'Notifications'),
    h('div', { class: 'group' }, notificationRows(ctx)),
    h('h6', { class: 'group-label' }, 'Appearance'),
    h('div', { class: 'group' }, appearanceRows(ctx)),
    h('div', { class: 'group' },
      h('div', { class: 'set-row' }, h('span', { class: 'set-text' }, h('span', {}, 'Server'), h('small', {}, settings.server.replace(/^https?:\/\//, '') + ' · wren ' + (me.version || ''))),
        h('button', { class: 'btn small danger', onclick: () => { if (confirm('Log out of ' + me.user.address + '?')) ctx.signOut(); } }, icon('logout'), 'Log out'))));
}

// ---------- profile ----------

async function uploadAvatar(ctx, file, done) {
  if (!file) return;
  try {
    const data = await squareImage(file, 256);
    await api('PUT', 'me/avatar', { content_type: 'image/jpeg', data });
    ctx.forgetAvatar(ctx.me.user.address);
    ctx.me.has_avatar = true;
    toast('Picture saved');
    done();
  } catch (e) { toast(e.message, true); }
}

function signatureEditor(initial) {
  const area = h('div', { class: 'sig-edit', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Signature' });
  area.innerHTML = cleanHtml(initial || '');
  const cmd = (name, value) => { area.focus(); document.execCommand(name, false, value); };
  const tool = (content, title, fn) => h('button', { type: 'button', class: 'btn small', title, 'aria-label': title, onclick: fn }, content);
  const color = h('input', { type: 'color', value: '#ea580c', title: 'Text color', 'aria-label': 'Text color', class: 'sig-color', oninput: (e) => cmd('foreColor', e.target.value) });
  const bar = h('div', { class: 'sig-bar' },
    tool(h('b', {}, 'B'), 'Bold', () => cmd('bold')),
    tool(h('i', {}, 'I'), 'Italic', () => cmd('italic')),
    tool(h('u', {}, 'U'), 'Underline', () => cmd('underline')),
    tool('Small', 'Smaller text', () => cmd('fontSize', '2')),
    tool('Link', 'Add a link', () => { const u = prompt('Link address (https://…)'); if (u && /^https?:\/\//.test(u)) cmd('createLink', u); }),
    tool(icon('image'), 'Image from a web address, such as your logo', () => { const u = prompt('Image address (https://…)'); if (u && /^https:\/\//.test(u)) cmd('insertImage', u); }),
    color,
    tool('Clear', 'Remove formatting', () => cmd('removeFormat')));
  area.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    if (html) cmd('insertHTML', cleanHtml(html)); else cmd('insertText', e.clipboardData.getData('text/plain'));
  });
  return {
    el: h('div', { class: 'sig-wrap' }, bar, area),
    html: () => cleanHtml(area.innerHTML).replace(/^(<br>)+|(<br>)+$/g, ''),
    text: () => area.innerText.trim(),
  };
}

function profile(body, ctx) {
  const me = ctx.me, prefs = me.prefs || {};
  const pic = h('div', { class: 'avatar-edit' });
  const drawPic = () => {
    const pick = h('input', { type: 'file', accept: 'image/*', class: 'hide' });
    pick.addEventListener('change', () => uploadAvatar(ctx, pick.files[0], drawPic));
    const share = toggle(!!(me.prefs || {}).avatar_public, async (on) => {
      try { await savePrefs(ctx, { avatar_public: on }); toast(on ? 'Other wren servers can show your picture' : 'Your picture stays on this server'); } catch (e) { toast(e.message, true); }
    }, 'Show my picture to other wren servers I write to');
    put(pic, ctx.avatarEl(me.user.address, me.user.name || me.user.address, 72),
      h('div', { class: 'avatar-actions' },
        h('div', { class: 'row-btns' },
          h('button', { class: 'btn', onclick: () => pick.click() }, icon('camera'), me.has_avatar ? 'Change picture' : 'Upload picture'),
          me.has_avatar ? h('button', { class: 'btn danger', onclick: async () => {
            try { await api('DELETE', 'me/avatar'); ctx.forgetAvatar(me.user.address); me.has_avatar = false; drawPic(); } catch (e) { toast(e.message, true); }
          } }, 'Remove') : null),
        h('label', { class: 'inline-switch' }, share, h('span', {}, 'Show it to other wren servers I write to')), pick));
  };
  drawPic();
  const name = h('input', { value: me.user.name || '', autocomplete: 'name' });
  const saveName = h('button', { class: 'btn' }, 'Save');
  saveName.addEventListener('click', busy(saveName, async () => { const u = await api('PUT', 'me', { name: name.value }); me.user.name = u.name; toast('Saved'); }));
  const sig = signatureEditor(prefs.signature_html || escapeHtml(prefs.signature || '').replace(/\n/g, '<br>'));
  const saveSig = h('button', { class: 'btn primary' }, 'Save signature');
  saveSig.addEventListener('click', busy(saveSig, async () => { await savePrefs(ctx, { signature_html: sig.html(), signature: sig.text() }); toast('Signature saved'); }));
  const images = toggle(!!prefs.load_images, async (on) => { try { await savePrefs(ctx, { load_images: on }); } catch (e) { toast(e.message, true); } }, 'Always load remote images');
  put(body,
    card(cardTitle('Picture'), pic),
    card(cardTitle('Name shown to recipients'), h('div', { class: 'inline-form' }, name, saveName)),
    card(cardTitle('Signature'), h('p', { class: 'muted' }, 'Added below new messages and replies. Paste your logo as an image address.'), sig.el, h('div', { class: 'card-foot' }, saveSig)),
    card(h('label', { class: 'set-row flat' }, h('span', { class: 'set-text' }, h('span', {}, 'Always load remote images'), h('small', {}, 'Otherwise senders cannot see when you open their mail.')), images)));
}

// ---------- accounts ----------

function accounts(body, ctx) {
  const me = ctx.me;
  const list = h('div', {});
  const draw = async () => {
    let items = ctx.accounts;
    try { items = await api('GET', 'me/accounts'); ctx.setAccounts(items); } catch (e) { toast(e.message, true); }
    put(list, items.length ? h('div', { class: 'group' }, items.map((a) => h('div', { class: 'acc' },
      h('span', { class: 'dot grey' }),
      h('div', { class: 'acc-main' }, h('b', {}, a.email),
        h('small', { class: 'muted' }, providerName(a.provider) + ' · ' + (a.last_sync ? 'checked ' + fmtTime(a.last_sync) : 'not checked yet') + ' · ' + (a.imported || 0) + ' fetched'),
        a.last_error ? h('small', { class: 'bad' }, a.last_error) : null),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn small', onclick: async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { const r = await api('POST', 'me/accounts/' + a.id + '/sync'); toast(r.fetched ? r.fetched + ' new' : 'No new mail'); draw(); ctx.refreshCounts(); } catch (er) { toast(er.message, true); } finally { b.disabled = false; }
        } }, icon('refresh'), 'Fetch now'),
        h('button', { class: 'btn small danger', onclick: async () => {
          if (!confirm('Disconnect ' + a.email + '? Mail already fetched stays.')) return;
          try { await api('DELETE', 'me/accounts/' + a.id); draw(); } catch (e) { toast(e.message, true); }
        } }, 'Remove'))))) : h('p', { class: 'muted' }, 'No linked accounts yet.'));
  };
  draw();

  const provider = h('select', {}, Object.entries(PROVIDERS).map(([k, v]) => h('option', { value: k }, v.name)));
  const help = h('p', { class: 'muted' });
  const email = h('input', { type: 'email', placeholder: 'you@gmail.com', autocomplete: 'off', autocapitalize: 'off' });
  const user = h('input', { placeholder: 'only if it differs from the address', autocomplete: 'off', autocapitalize: 'off' });
  const pass = h('input', { type: 'password', autocomplete: 'new-password' });
  const imapHost = h('input', { placeholder: 'imap.example.com', autocapitalize: 'off' });
  const imapPort = h('input', { type: 'number', value: 993 });
  const smtpHost = h('input', { placeholder: 'smtp.example.com', autocapitalize: 'off' });
  const smtpPort = h('input', { type: 'number', value: 465 });
  const field = (t, el) => h('label', { class: 'field' }, h('span', {}, t), el);
  const manual = h('div', { class: 'grid2 hide' }, field('IMAP server', imapHost), field('IMAP port (TLS)', imapPort), field('SMTP server', smtpHost), field('SMTP port (465 TLS, 587 STARTTLS)', smtpPort));
  const connect = h('button', { class: 'btn primary' }, 'Connect');
  const sync = () => {
    const p = PROVIDERS[provider.value];
    help.textContent = p.help;
    manual.classList.toggle('hide', provider.value !== 'other');
    connect.disabled = !!p.blocked;
  };
  provider.addEventListener('change', sync);
  sync();
  connect.addEventListener('click', busy(connect, async () => {
    const b = { provider: provider.value, email: email.value, username: user.value, password: pass.value };
    if (provider.value === 'other') {
      const sp = Number(smtpPort.value);
      Object.assign(b, { imap_host: imapHost.value, imap_port: Number(imapPort.value), imap_security: 'tls', smtp_host: smtpHost.value, smtp_port: sp, smtp_security: sp === 587 ? 'starttls' : 'tls' });
    }
    await api('POST', 'me/accounts', b);
    toast('Connected, fetching the latest 50 messages');
    pass.value = '';
    draw();
    setTimeout(() => ctx.refreshCounts(), 4000);
  }));

  put(body,
    card(cardTitle('This app'),
      h('div', { class: 'kv' }, h('span', {}, 'Server'), h('b', {}, settings.server.replace(/^https?:\/\//, ''))),
      h('div', { class: 'kv' }, h('span', {}, 'Signed in as'), h('b', {}, me.user.address)),
      h('div', { class: 'kv' }, h('span', {}, 'wren version'), h('b', {}, me.version || '?')),
      h('p', { class: 'muted' }, 'The app only uses your own session. Nobody else on the server, admins included, reads your mail through it.'),
      h('div', { class: 'card-foot' }, h('button', { class: 'btn danger', onclick: () => { if (confirm('Log out of ' + me.user.address + '?')) ctx.signOut(); } }, icon('logout'), 'Log out'))),
    card(cardTitle('Linked accounts'), h('p', { class: 'muted' }, 'Only for you. wren fetches new mail from these every two minutes and sorts it like the rest. You can send from them too.'), list,
      h('div', { class: 'connect' }, h('div', { class: 'grid2' }, field('Provider', provider), h('span', {})), help,
        h('div', { class: 'grid2' }, field('Address', email), field('App password', pass), field('Login name', user)), manual, connect)),
    card(cardTitle('Shared with you'),
      ctx.shared.length ? h('div', { class: 'group' }, ctx.shared.map((s) => h('a', { class: 'group-row', href: '#/box/' + encodeURIComponent(s.email) + '/inbox' },
        h('span', { class: 'dot accent' }), h('span', { class: 'grow' }, s.email), h('small', { class: 'muted' }, providerName(s.provider)), icon('chevron'))))
        : h('p', { class: 'muted' }, 'Nothing yet. An admin shares mailboxes such as info@ in the web panel.')));
}

// ---------- gestures and keyboard ----------

function swipeSelect(key) {
  const sel = h('select', { 'aria-label': key }, SWIPE_CHOICES.map(([v, t]) => h('option', { value: v, selected: settings.swipeActions[key] === v }, t)));
  sel.addEventListener('change', () => saveSettings({ swipeActions: { ...settings.swipeActions, [key]: sel.value } }));
  return sel;
}

function gestures(body) {
  const rows = h('div', { class: 'swipe-grid' + (settings.swipe ? '' : ' off') },
    h('span', {}, 'Short swipe right'), swipeSelect('rightShort'),
    h('span', {}, 'Long swipe right'), swipeSelect('rightLong'),
    h('span', {}, 'Short swipe left'), swipeSelect('leftShort'),
    h('span', {}, 'Long swipe left'), swipeSelect('leftLong'));
  const swipeToggle = toggle(settings.swipe, (on) => { saveSettings({ swipe: on }); rows.classList.toggle('off', !on); }, 'Swipe a message');
  const how = isMobile ? 'Works with your finger.' : platform === 'macos' ? 'Works with two fingers on the trackpad, or by dragging with the mouse.' : 'Works with two fingers on the touchpad, by touch, or by dragging with the mouse.';
  const swipeCard = card(cardTitle('Swipe a message', swipeToggle), h('p', { class: 'muted' }, how + ' A short and a long swipe can do different things. Everything that removes a message shows Undo for 6 seconds.'), rows,
    isMobile ? h('label', { class: 'set-row flat' }, h('span', { class: 'set-text' }, h('span', {}, 'Haptics on swipe')), toggle(settings.haptics, (on) => saveSettings({ haptics: on }), 'Haptics on swipe')) : null);

  const list = (pairs) => h('div', { class: 'gesture-list' }, pairs.map(([g, what]) => [h('span', { class: 'muted' }, g), h('span', {}, what)]));
  if (isMobile) {
    put(body, swipeCard, card(cardTitle('Other gestures'), list([
      ['Long press', 'Select several, then act on all'],
      ['Pull down', 'Fetch now, also linked accounts'],
      ['Swipe in from the left edge', 'Back to the list'],
      ['Pinch in the reader', 'Zoom the message'],
      ['Press and hold a link or file', 'Preview it'],
    ])));
    return;
  }
  const mac = platform === 'macos';
  const pad = card(cardTitle(mac ? 'Trackpad on this Mac' : platform === 'windows' ? 'Touchpad on this PC' : 'Touchpad on this computer'), list([
    ['Two-finger swipe right in a message', 'Back to the list'],
    ['Pinch in the reader', 'Zoom the message'],
    [mac ? 'Force click' : 'Press and hold', 'Preview a link or attachment'],
  ]));
  const kbd = (...keys) => h('span', { class: 'keys' }, keys.map((k, i) => [i ? ' / ' : null, h('kbd', {}, k)]));
  const keys = [
    [kbd(mod + ' K'), 'Search and commands'], [kbd('C'), 'New message'], [kbd('R'), 'Reply'], [kbd('F'), 'Forward'],
    [kbd('J', 'K'), 'Next / previous'], [kbd('E'), 'Done, mark read and go on'], [kbd('#'), 'Trash'], [kbd('S'), 'Star'],
    [kbd('U'), 'Mark as unread'], [kbd(mod + ' Z'), 'Undo'], [kbd(mod + ' Enter'), 'Send'], [kbd(mod + ' ,'), 'Settings'],
  ];
  put(body, h('div', { class: 'cols2' }, swipeCard, pad),
    card(cardTitle('Keyboard'), h('div', { class: 'key-grid' }, keys.map(([k, t]) => h('span', { class: 'key-row' }, k, h('span', {}, t))))));
}

// ---------- notifications ----------

function notificationRows(ctx) {
  return [
    switchRow('Notify about new mail', isMobile ? 'While wren is open' : 'While wren is open or in the ' + trayWord(), settings.notify, async (on) => {
      if (on && !(await notificationsAllowed(true))) toast('Notifications are blocked for wren in the system settings', true);
      saveSettings({ notify: on });
      ctx.settingsChanged();
    }),
    switchRow('Only Inbox, not newsletters', null, settings.notifyInboxOnly, (on) => { saveSettings({ notifyInboxOnly: on }); ctx.settingsChanged(); }),
    switchRow('Shared mailboxes', ctx.shared.length ? ctx.shared.map((s) => s.email).join(', ') : 'None shared with you yet', settings.notifyShared, (on) => { saveSettings({ notifyShared: on }); ctx.settingsChanged(); }),
  ];
}

function notifications(body, ctx) {
  put(body, card(h('div', { class: 'group flat' }, notificationRows(ctx)),
    h('p', { class: 'muted' }, 'wren keeps a line open to your server and shows new mail the moment it arrives. The message itself comes straight from your wren server, nothing passes through anyone else.')));
}

// ---------- appearance ----------

function appearanceRows(ctx) {
  const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Theme' });
  const drawSeg = () => put(seg, ['system', 'light', 'dark'].map((t) => h('button', { class: t === settings.theme ? 'on' : '', role: 'radio', 'aria-checked': t === settings.theme ? 'true' : 'false',
    onclick: () => { saveSettings({ theme: t }); applyTheme(); drawSeg(); } }, t[0].toUpperCase() + t.slice(1))));
  drawSeg();
  const rows = [
    h('div', { class: 'set-row' }, h('span', { class: 'set-text' }, h('span', {}, 'Theme')), seg),
    switchRow('Start animation', isMobile ? 'The wren lands when the app opens' : 'The wren lands when the window opens', settings.startAnimation, (on) => saveSettings({ startAnimation: on })),
  ];
  if (isMobile) rows.push(switchRow('Haptics on swipe', null, settings.haptics, (on) => saveSettings({ haptics: on })));
  if (autostartSupported) {
    const auto = switchRow('Start with the system', 'Starts hidden and lives in the ' + trayWord(), false, async (on) => {
      try { await setAutostart(on); if (on && !settings.tray) { saveSettings({ tray: true }); ctx.settingsChanged(); } } catch (e) { toast(e.message || String(e), true); }
    });
    autostartEnabled().then((on) => { const i = auto.querySelector('input'); if (i) i.checked = on; });
    rows.push(auto, switchRow('Keep running in the ' + trayWord(), 'Closing the window hides it, new mail still shows up', settings.tray, (on) => { saveSettings({ tray: on }); ctx.settingsChanged(); }));
  }
  return rows;
}

// ---------- updates ----------

function updateSummary(ctx) {
  const parts = [];
  if (appUpdate.state === 'available' || appUpdate.state === 'ready') parts.push('App ' + appUpdate.latest);
  if (ctx.me.user.admin && ctx.me.update) parts.push('Server ' + ctx.me.update);
  return parts.length ? parts.join(' · ') + ' ready' : 'Up to date';
}

function appUpdateCard() {
  const box = h('div', { class: 'set-card' });
  const draw = () => {
    const a = appUpdate;
    const busy = a.state === 'checking' || a.state === 'downloading';
    const status = !appUpdatesSupported ? 'Updates are checked in the installed app.'
      : a.state === 'checking' ? 'Checking…'
      : a.state === 'downloading' ? 'Downloading ' + a.latest + '…'
      : a.state === 'ready' ? 'Version ' + a.latest + ' is downloaded. Restart wren to finish.'
      : a.state === 'available' ? 'Version ' + a.latest + ' is available.'
      : a.state === 'none' ? 'This is the latest version.'
      : a.state === 'error' ? 'The last check failed: ' + a.error : '';
    const action = a.state === 'ready' ? 'Restart now'
      : a.state === 'available' ? (platform === 'android' ? 'Download and install' : platform === 'ios' ? 'Open the release page' : 'Install and restart') : null;
    put(box,
      cardTitle('wren app', h('span', { class: 'muted' }, a.current ? 'version ' + a.current : '')),
      h('p', { class: a.state === 'error' ? 'bad' : 'muted' }, status),
      a.notes && (a.state === 'available' || a.state === 'ready') ? h('pre', { class: 'notes' }, a.notes) : null,
      platform === 'android' && a.state === 'available' ? h('p', { class: 'muted' }, 'Android downloads the new version and asks you to confirm the install.') : null,
      platform === 'ios' ? h('p', { class: 'muted' }, 'iPhone and iPad apps can only be updated through the App Store or TestFlight, so wren shows when a new version is out and opens its release page.') : null,
      appUpdatesSupported && !isMobile ? h('label', { class: 'set-row flat' }, h('span', { class: 'set-text' }, h('span', {}, 'Install app updates automatically'), h('small', {}, 'Downloads in the background and asks for a restart')),
        toggle(settings.autoUpdate, (on) => { saveSettings({ autoUpdate: on }); if (on) checkApp(); }, 'Install app updates automatically')) : null,
      appUpdatesSupported ? h('div', { class: 'card-foot' },
        h('button', { class: 'btn', disabled: busy, onclick: () => checkApp() }, icon('refresh'), 'Check now'),
        action ? h('button', { class: 'btn primary', disabled: busy, onclick: () => installApp().catch((e) => toast(e.message || String(e), true)) }, action) : null) : null);
  };
  const off = onAppUpdate(() => { if (!box.isConnected) off(); else draw(); });
  draw();
  return box;
}

function serverUpdateCard(ctx) {
  const box = h('div', { class: 'set-card' }, cardTitle('wren server'), h('p', { class: 'muted' }, 'Loading…'));
  let st = null, applying = false;
  const save = async (change) => {
    try {
      const s = await api('GET', 'admin/settings');
      s.updates = { ...(s.updates || {}), check: st.check, auto: st.auto, ...change };
      await api('PUT', 'admin/settings', s);
      Object.assign(st, change);
      toast('Saved');
    } catch (e) { toast(e.message, true); }
    draw();
  };
  const waitForRestart = async (from) => {
    const until = Date.now() + 5 * 60 * 1000;
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 2500));
      try {
        const s = await api('GET', 'setup', undefined, { anonymous: true });
        if (s.version && s.version !== from) return s.version;
      } catch { /* restarting */ }
    }
    return null;
  };
  const apply = async () => {
    if (!confirm('Update the wren server to ' + st.latest.version + '? It restarts, logins stay.')) return;
    applying = true;
    draw();
    try {
      await api('POST', 'admin/update/apply');
      const v = await waitForRestart(st.current);
      if (v) { toast('The server now runs wren ' + v); await ctx.reloadMe(); }
      else toast('The server has not come back yet. Check its log.', true);
    } catch (e) { toast(e.message, true); }
    applying = false;
    await load();
  };
  const draw = () => {
    if (!st) return;
    const l = st.latest;
    const how = st.install === 'docker' ? 'wren runs in Docker here: pull the new image and restart the container.'
      : st.install === 'readonly' ? 'wren cannot replace its own file here. Install the new binary from the release page.'
      : st.install === 'unknown' ? 'wren does not know how it was installed, so it cannot update itself.' : null;
    put(box,
      cardTitle('wren server', h('span', { class: 'muted' }, 'version ' + st.current)),
      applying || st.applying ? h('p', { class: 'accent' }, 'Updating, the server restarts…')
        : l ? h('p', {}, 'Version ', h('b', {}, l.version), ' is available', l.published && !isNaN(Date.parse(l.published)) ? ' (' + fmtTime(Date.parse(l.published) / 1000) + ')' : '', '.')
        : h('p', { class: 'muted' }, 'The server runs the latest version.'),
      st.error ? h('p', { class: 'bad' }, 'The last check failed: ' + st.error) : null,
      st.checked ? h('small', { class: 'muted' }, 'Last checked ' + fmtTime(st.checked)) : null,
      l && l.notes ? h('pre', { class: 'notes' }, l.notes) : null,
      l && how ? h('p', { class: 'muted' }, how) : null,
      h('div', { class: 'group flat' },
        switchRow('Check every six hours', 'Asks GitHub for new releases', !!st.check, (on) => save({ check: on })),
        switchRow('Install automatically', 'Only works when wren can replace its own binary', !!st.auto, (on) => save({ auto: on }))),
      h('div', { class: 'card-foot' },
        l && l.url ? h('button', { class: 'btn ghost', onclick: () => openExternal(l.url) }, icon('external'), 'Release notes') : null,
        h('button', { class: 'btn', disabled: applying, onclick: async (e) => { e.currentTarget.disabled = true; try { st = await api('POST', 'admin/update/check'); } catch (er) { toast(er.message, true); } draw(); } }, icon('refresh'), 'Check now'),
        l && st.can_apply ? h('button', { class: 'btn primary', disabled: applying || st.applying, onclick: apply }, 'Update server') : null));
  };
  const load = async () => {
    try { st = await api('GET', 'admin/update'); draw(); } catch (e) { put(box, cardTitle('wren server'), h('p', { class: 'bad' }, e.message)); }
  };
  load();
  return box;
}

// ---------- spam filter (admins) ----------

function spamfilter(body) {
  const box = card(cardTitle('VirusTotal'), h('p', { class: 'muted' }, 'Loading…'));
  put(body, box, h('p', { class: 'muted small-note' }, 'Zip and gzip attachments are always checked for decompression bombs. Both checks raise the spam score, and the reader warns before such a file is saved.'));
  (async () => {
    let s;
    try { s = await api('GET', 'admin/settings'); } catch (e) { put(box, cardTitle('VirusTotal'), h('p', { class: 'bad' }, e.message)); return; }
    const sec = s.security || {};
    const set = !!sec.virustotal_key;
    const key = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: set ? 'A key is saved' : 'Paste your API key', 'aria-label': 'VirusTotal API key' });
    const save = h('button', { class: 'btn primary' }, 'Save');
    const store = async (value) => {
      const cur = await api('GET', 'admin/settings');
      cur.security = { ...(cur.security || {}), virustotal_key: value };
      await api('PUT', 'admin/settings', cur);
    };
    save.addEventListener('click', busy(save, async () => {
      if (!key.value.trim()) throw new Error('Paste a key first');
      await store(key.value.trim());
      toast('Key saved');
      spamfilter(body);
    }));
    put(box, cardTitle('VirusTotal', set ? h('span', { class: 'badge good' }, 'key saved') : null),
      h('p', { class: 'muted' }, 'With an API key, wren looks up the SHA-256 of every attachment on VirusTotal. Only the hash leaves the server, never the file. A free key from virustotal.com allows a few lookups per minute.'),
      h('label', { class: 'field' }, h('span', {}, 'API key'), key),
      h('div', { class: 'card-foot' },
        set ? h('button', { class: 'btn danger', onclick: async () => {
          if (!confirm('Remove the VirusTotal key?')) return;
          try { await store(''); toast('Key removed'); spamfilter(body); } catch (e) { toast(e.message, true); }
        } }, 'Remove key') : null,
        save));
  })();
}

function updates(body, ctx) {
  put(body, appUpdateCard(), ctx.me.user.admin ? serverUpdateCard(ctx) : null);
}

function appearance(body, ctx) {
  put(body, card(h('div', { class: 'group flat' }, appearanceRows(ctx))),
    h('p', { class: 'muted small-note' }, 'The start animation also stays off when your system asks for reduced motion.'));
}
