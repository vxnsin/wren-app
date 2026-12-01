import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { openUrl, revealItemInDir } from '@tauri-apps/plugin-opener';
import * as autostart from '@tauri-apps/plugin-autostart';
import { impactFeedback, selectionFeedback } from '@tauri-apps/plugin-haptics';

const local = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage off */ } },
};

// ---------- platform ----------

export const isTauri = typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;

function detectPlatform() {
  // A plain browser can pretend, so the Mac and Windows texts can be checked without both machines.
  const forced = !isTauri && new URLSearchParams(location.search).get('platform');
  if (forced) return forced;
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Mac/.test(ua)) return 'macos';
  if (/Windows/.test(ua)) return 'windows';
  return 'linux';
}

export const platform = detectPlatform();
export const isMobile = platform === 'android' || platform === 'ios';
export const isMac = platform === 'macos';
export const mod = isMac ? '⌘' : 'Ctrl';
export const modDown = (e) => (isMac ? e.metaKey : e.ctrlKey);

// ---------- settings ----------

const DEFAULTS = {
  server: '',
  theme: 'system',
  startAnimation: true,
  swipe: true,
  swipeActions: { rightShort: 'read', rightLong: 'star', leftShort: 'move', leftLong: 'trash' },
  haptics: true,
  notify: true,
  notifyInboxOnly: true,
  notifyShared: false,
  tray: false,
  autoUpdate: false,
  serverUpdateSeen: '',
};

function readSettings() {
  let s = {};
  try { s = JSON.parse(local.get('wren.app.settings') || '{}'); } catch { s = {}; }
  return { ...DEFAULTS, ...s, swipeActions: { ...DEFAULTS.swipeActions, ...(s.swipeActions || {}) } };
}

export const settings = readSettings();

export function saveSettings(change) {
  Object.assign(settings, change);
  local.set('wren.app.settings', JSON.stringify(settings));
}

export function applyTheme() {
  const t = settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

// ---------- API ----------

let token = local.get('wren.app.token');
let onLoggedOut = () => {};

export const hasSession = () => !!(token && settings.server);
export function setToken(t) { token = t; local.set('wren.app.token', t); }
export function whenLoggedOut(fn) { onLoggedOut = fn; }

/// "mail.example.com" becomes "https://mail.example.com"; local addresses default to http.
export function normalizeServer(input) {
  let s = (input || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    const host = s.split(/[/:]/)[0];
    const localHost = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$|\.test$/.test(host);
    s = (localHost ? 'http://' : 'https://') + s;
  }
  return s;
}

const doFetch = (url, init) => (isTauri ? tauriFetch(url, init) : window.fetch(url, init));

export async function api(method, path, body, opts = {}) {
  const server = opts.server || settings.server;
  const headers = {};
  if (token && !opts.anonymous) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let r;
  try {
    r = await doFetch(server + '/api/' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: opts.signal });
  } catch (e) {
    if (e && e.name === 'AbortError') throw e;
    throw new Error('Cannot reach ' + server.replace(/^https?:\/\//, '') + (e && e.message ? ' (' + e.message + ')' : ''));
  }
  if (r.status === 401 && token && path !== 'login' && !opts.anonymous) {
    setToken(null);
    onLoggedOut();
    throw new Error('Your session ended, please log in again');
  }
  const json = (r.headers.get('content-type') || '').includes('json');
  const data = json ? await r.json() : await r.blob();
  if (!r.ok) throw new Error((json && data.error) || r.statusText || 'Request failed (' + r.status + ')');
  return data;
}

export function logout() {
  if (token) api('POST', 'logout').catch(() => {});
  setToken(null);
}

// ---------- native bits ----------

export async function openExternal(url) {
  if (!/^(https?:|mailto:|tel:)/i.test(url)) return;
  if (isTauri) await openUrl(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

/// Saves into Downloads in the app, or hands the file to the browser.
export async function saveFile(blob, name) {
  if (!isTauri) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return null;
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return invoke('save_download', bytes, { headers: { 'x-name': encodeURIComponent(name) } });
}

export async function reveal(path) {
  if (isTauri && path) await revealItemInDir(path).catch(() => {});
}

let notifyAllowed = null;
export async function notificationsAllowed(ask) {
  if (!isTauri) {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'default' && ask) await Notification.requestPermission();
    return Notification.permission === 'granted';
  }
  if (notifyAllowed === null || (ask && !notifyAllowed)) {
    notifyAllowed = await isPermissionGranted().catch(() => false);
    if (!notifyAllowed && ask) notifyAllowed = (await requestPermission().catch(() => 'denied')) === 'granted';
  }
  return notifyAllowed;
}

export async function notify(title, body) {
  if (!(await notificationsAllowed(false))) return;
  if (isTauri) sendNotification({ title, body });
  else new Notification(title, { body });
}

let lastHaptic = 0;
export function haptic(kind) {
  if (!isMobile || !isTauri || !settings.haptics) return;
  const now = Date.now();
  if (now - lastHaptic < 60) return;
  lastHaptic = now;
  (kind === 'select' ? selectionFeedback() : impactFeedback('light')).catch(() => {});
}

export async function setTrayMode(on) {
  if (isTauri && !isMobile) await invoke('set_tray_mode', { on }).catch(() => {});
}

export function setUnread(count) {
  if (isTauri && !isMobile) invoke('set_unread', { count }).catch(() => {});
}

export function onTrayCompose(fn) {
  if (isTauri && !isMobile) listen('tray-compose', fn).catch(() => {});
}

export const autostartSupported = isTauri && !isMobile;
export async function autostartEnabled() { return autostartSupported ? autostart.isEnabled().catch(() => false) : false; }
export async function setAutostart(on) {
  if (!autostartSupported) return;
  if (on) await autostart.enable(); else await autostart.disable();
}
