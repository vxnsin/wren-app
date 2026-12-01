import { getVersion } from '@tauri-apps/api/app';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { isTauri, isMobile, platform, settings, openExternal } from './core.js';

const RELEASES = 'https://github.com/vxnsin/wren-app/releases';

/// state: idle, checking, none, available, downloading, ready or error
export const appUpdate = { current: null, latest: null, notes: '', state: 'idle', error: null, checked: 0 };
export const appUpdatesSupported = isTauri;

let pending = null;
const subs = new Set();
export function onAppUpdate(fn) { subs.add(fn); return () => subs.delete(fn); }
const emit = () => subs.forEach((fn) => fn(appUpdate));

function newer(a, b) {
  const parts = (s) => String(s).replace(/^v/, '').split(/[.+-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
  const x = parts(a), y = parts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

const message = (e) => String((e && e.message) || e || 'unknown error');

async function download() {
  appUpdate.state = 'downloading';
  emit();
  try {
    await pending.download();
    appUpdate.state = 'ready';
  } catch (e) {
    appUpdate.state = 'error';
    appUpdate.error = message(e);
  }
  emit();
}

export async function checkApp() {
  if (!isTauri || appUpdate.state === 'downloading' || appUpdate.state === 'ready') return appUpdate;
  appUpdate.state = 'checking';
  appUpdate.error = null;
  emit();
  try {
    appUpdate.current = appUpdate.current || (await getVersion());
    if (!isMobile) {
      pending = await check();
      if (pending) {
        appUpdate.latest = pending.version;
        appUpdate.notes = pending.body || '';
        appUpdate.state = 'available';
      } else appUpdate.state = 'none';
    } else {
      // Phones read the same latest.json the desktop updater uses, only for the version.
      const r = await tauriFetch(RELEASES + '/latest/download/latest.json');
      if (r.status === 404) appUpdate.state = 'none';
      else if (!r.ok) throw new Error('GitHub answered ' + r.status);
      else {
        const j = await r.json();
        if (newer(j.version, appUpdate.current)) {
          appUpdate.latest = String(j.version).replace(/^v/, '');
          appUpdate.notes = j.notes || '';
          appUpdate.state = 'available';
        } else appUpdate.state = 'none';
      }
    }
  } catch (e) {
    appUpdate.state = 'error';
    appUpdate.error = message(e);
  }
  appUpdate.checked = Date.now();
  emit();
  if (appUpdate.state === 'available' && settings.autoUpdate && !isMobile) await download();
  return appUpdate;
}

/// Desktop installs and restarts. Android downloads the APK, and the system asks before installing it.
/// iOS apps cannot install themselves, so the release page opens instead.
export async function installApp() {
  if (platform === 'android') return openExternal(RELEASES + '/latest/download/wren-android.apk');
  if (platform === 'ios') return openExternal(RELEASES + '/latest');
  if (!pending) return;
  if (appUpdate.state !== 'ready') await download();
  if (appUpdate.state !== 'ready') return;
  await pending.install();
  await relaunch();
}

export function startAppUpdates() {
  if (!isTauri) return;
  setTimeout(checkApp, 8000);
  setInterval(checkApp, 6 * 3600 * 1000);
}
