import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles.css';

import { api, settings, saveSettings, applyTheme, hasSession, whenLoggedOut, setToken, platform, isMobile } from './lib/core.js';
import { startApp, stopApp } from './app.js';
import { renderSetup, renderOffline, showSplash } from './startup.js';

const root = document.getElementById('app');
document.documentElement.dataset.platform = platform;
document.documentElement.classList.toggle('mobile', isMobile);
applyTheme();

async function loadSession() {
  const me = await api('GET', 'me');
  if (!me.user || !me.user.address) throw new Error('This login has no mailbox of its own. Log in with your mail address.');
  const [accounts, shared] = await Promise.all([api('GET', 'me/accounts').catch(() => []), api('GET', 'shared').catch(() => [])]);
  return { me, accounts, shared };
}

function enter(session) {
  if (!location.hash || location.hash === '#') location.hash = '#/mail/inbox';
  startApp(root, session, { onSignedOut: signedOut });
}

function setup(step, error) {
  renderSetup(root, { step, error, animate: step === 'server' && !error, load: loadSession, onDone: enter });
}

function signedOut() {
  stopApp();
  history.replaceState(null, '', location.pathname + location.search);
  setup('login');
}

whenLoggedOut(() => signedOut());

async function boot() {
  if (!hasSession()) { setup(settings.server ? 'login' : 'server'); return; }
  const splash = settings.startAnimation ? showSplash() : null;
  let session;
  try {
    session = await loadSession();
  } catch (e) {
    if (splash) splash.leave();
    if (!hasSession()) return;
    if (/^Cannot reach/.test(e.message)) {
      renderOffline(root, e.message + '. Check your connection or the server address.', boot, () => { setToken(null); saveSettings({ server: '' }); setup('server'); });
    } else {
      setToken(null);
      setup('login', e.message);
    }
    return;
  }
  if (splash) await splash.done;
  enter(session);
  if (splash) splash.leave();
}

boot();
