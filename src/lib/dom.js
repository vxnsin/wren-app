export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function put(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false));
}

/// Fixed markup only, never user data.
export function svg(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export const ICONS = {
  inbox: 'M3 13h5l2 3h4l2-3h5|M5.5 5h13l2.5 8v6H3v-6z',
  newsletters: 'M4 5h13v14H6a2 2 0 0 1-2-2z|M17 9h3v8a2 2 0 0 1-2 2|M8 9h5|M8 13h5|M8 16h3',
  notifications: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z|M10 21a2 2 0 0 0 4 0',
  starred: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z',
  sent: 'M21 3L10 14|M21 3l-7 18-4-7-7-4z',
  spam: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M12 8v5|M12 16h.01',
  trash: 'M4 7h16|M9 7V4h6v3|M6 7l1 13h10l1-13',
  tag: 'M3 12V4h8l10 10-8 8z|M7.5 7.5h.01',
  settings: 'M4 6h9|M17 6h3|M15 4v4|M4 12h3|M11 12h9|M9 10v4|M4 18h11|M19 18h1|M17 16v4',
  users: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M22 20v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8',
  compose: 'M4 20h4L19 9l-4-4L4 16z|M14 6l4 4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z|M21 21l-5-5',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|M16 17l5-5-5-5|M21 12H9',
  reply: 'M9 17l-5-5 5-5|M4 12h11a5 5 0 0 1 5 5v2',
  forward: 'M15 17l5-5-5-5|M20 12H9a5 5 0 0 0-5 5v2',
  clip: 'M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7',
  download: 'M12 3v12|M7 10l5 5 5-5|M4 21h16',
  image: 'M4 4h16v16H4z|M4 16l5-5 5 5|M14 14l2-2 4 4|M15 8h.01',
  camera: 'M3 8h4l2-3h6l2 3h4v12H3z|M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  check: 'M5 12l5 5 9-10',
  select: 'M4 4h16v16H4z|M8 12l3 3 5-6',
  alert: 'M12 3l10 18H2z|M12 10v4|M12 17.5v.5',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  x: 'M6 6l12 12|M18 6L6 18',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7L20 8|M20 3v5h-5',
  back: 'M15 18l-6-6 6-6',
  chevron: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  more: 'M5 12h.01|M12 12h.01|M19 12h.01',
  mail: 'M3 5h18v14H3z|M3 6l9 7 9-7',
  unread: 'M3 5h18v14H3z|M3 6l9 7 9-7|M19 3h.01',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  unsub: 'M3 5h18v7|M3 6l9 7 9-7|M3 5v14h10|M17 17l4 4|M21 17l-4 4',
  block: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M5.6 5.6l12.8 12.8',
  plus: 'M12 5v14|M5 12h14',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7|M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  external: 'M14 4h6v6|M20 4l-9 9|M18 14v6H4V6h6',
  copy: 'M8 8h12v12H8z|M4 16V4h12',
  keyboard: 'M3 6h18v12H3z|M7 10h.01|M11 10h.01|M15 10h.01|M7 14h10',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z|M10 21a2 2 0 0 0 4 0',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3-3.5 3H15a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 21z|M7.5 11h.01|M12 7.5h.01|M16.5 11h.01',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2|M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V12|M11 11V4a1.5 1.5 0 0 1 3 0v7|M14 11V5.5a1.5 1.5 0 0 1 3 0V13|M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.4L4 15a1.5 1.5 0 0 1 2.6-1.5L8 15',
};

export function icon(name, cls) {
  const ns = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(ns, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('class', 'i' + (cls ? ' ' + cls : ''));
  el.setAttribute('aria-hidden', 'true');
  for (const d of (ICONS[name] || ICONS.tag).split('|')) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    el.append(p);
  }
  return el;
}

let gradients = 0;
const grad = (id) => '<linearGradient id="' + id + '" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ea580c"/><stop offset="1" stop-color="#fbbf24"/></linearGradient>';

/// The bird from docs/logo.svg: standing, so with legs; the wing stripes always show.
export const LOGO_BIRD = (g) =>
  '<path class="tail" d="M22 50 L6 14 Q5 10 9 11 L19 15 Q24 17 26 22 L32 40 Z" fill="url(#' + g + ')"/>' +
  '<path d="M18 52 C18 36 32 26 48 28 C54 28.8 58 31 61 34 C62 22 70 16 78 18 C85 19.5 89 25 89 31 C89 46 78 66 52 68 C32 69.5 18 64 18 52 Z" fill="url(#' + g + ')"/>' +
  '<path d="M88 26 L99 29.5 L88 33 Z" fill="#f59e0b"/>' +
  '<circle class="eye" cx="79" cy="26" r="3.2" fill="#1c1917"/><circle cx="80.2" cy="25" r="1" fill="#fff"/>' +
  '<path d="M34 48 C42 40 54 40 62 46" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.5" stroke-linecap="round"/>' +
  '<path d="M38 56 C46 50 56 50 63 54" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3.5" stroke-linecap="round"/>' +
  '<path d="M44 68 L40 78 M56 67 L58 78" stroke="#a8a29e" stroke-width="3" stroke-linecap="round"/>';

export const WORDMARK = (g) =>
  '<g transform="translate(122 28)" fill="none" stroke="url(#' + g + ')" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M4 4 L14 40 L24 12 L34 40 L44 4"/><path d="M60 40 V4 M60 19 C60 9 68 4 78 4"/>' +
  '<path d="M90 22 H126 C126 10 118 3 108 3 C97 3 90 11 90 22 C90 33 97 41 108 41 C115 41 121 38 124 33"/>' +
  '<path d="M142 40 V4 M142 18 C142 9 149 4 157 4 C166 4 172 10 172 19 V40"/></g>';

export const nextId = (p) => p + ++gradients;
export const gradient = grad;

/// Just the bird, sized by CSS.
export function logoBird(cls) {
  const g = nextId('lg');
  return svg('<svg class="logo-bird ' + (cls || '') + '" viewBox="4 14 104 78" aria-hidden="true"><defs>' + grad(g) + '</defs><g transform="translate(6 10)">' + LOGO_BIRD(g) + '</g></svg>');
}

/// Bird and wordmark side by side, as in docs/logo.svg.
export function logoFull(cls) {
  const g = nextId('lf');
  return svg('<svg class="logo-full ' + (cls || '') + '" viewBox="0 0 300 96" role="img" aria-label="wren"><defs>' + grad(g) + '</defs><g transform="translate(6 10)">' +
    LOGO_BIRD(g) + '</g>' + WORDMARK(g) + '</svg>');
}

// The empty-state scenes of the web panel.
const PART = {
  tail: (g) => '<path class="tail" d="M22 50 L6 14 Q5 10 9 11 L19 15 Q24 17 26 22 L32 40 Z" fill="url(#' + g + ')"/>',
  body: (g) => '<path d="M18 52 C18 36 32 26 48 28 C54 28.8 58 31 61 34 C62 22 70 16 78 18 C85 19.5 89 25 89 31 C89 46 78 66 52 68 C32 69.5 18 64 18 52 Z" fill="url(#' + g + ')"/>',
  beak: '<path d="M88 26 L99 29.5 L88 33 Z" fill="#f59e0b"/>',
  eye: '<circle class="eye" cx="79" cy="26" r="3.2" fill="#1c1917"/>',
  closed: '<path d="M75 26 q4 3.5 8 0" fill="none" stroke="#1c1917" stroke-width="2.4" stroke-linecap="round"/>',
  wing: '<path d="M34 48 C42 40 54 40 62 46" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.5" stroke-linecap="round"/><path d="M38 56 C46 50 56 50 63 54" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3.5" stroke-linecap="round"/>',
  legs: '<path d="M44 68 L41 79 M56 67 L58 79 M36 79 H46 M53 79 H63" fill="none" stroke="#a8a29e" stroke-width="3" stroke-linecap="round"/>',
};
const base = (g, eye) => PART.tail(g) + PART.body(g) + PART.beak + (eye || PART.eye) + PART.wing + PART.legs;
const SCENES = {
  sit: (g) => base(g),
  sleep: (g) => base(g, PART.closed) +
    '<g class="zz" fill="none" stroke="#a8a29e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M92 8h8l-8 9h8"/><path d="M104 -4h5l-5 6h5"/></g>',
  search: (g) => base(g) +
    '<g class="glass" fill="none" stroke="#a8a29e" stroke-width="3" stroke-linecap="round"><circle cx="104" cy="44" r="9" fill="rgba(255,255,255,.12)"/><path d="M97 51 L89 60"/></g>',
  letter: (g) => PART.tail(g) + PART.body(g) + PART.eye + PART.wing + PART.legs +
    '<g class="note"><rect x="84" y="27" width="24" height="16" rx="2.5" fill="#f5f2ee" stroke="#a8a29e" stroke-width="2"/><path d="M85 29 L96 37 L107 29" fill="none" stroke="#a8a29e" stroke-width="2" stroke-linejoin="round"/></g>' + PART.beak,
  // Flying: no legs, the wing (with its two stripes) lifted.
  fly: (g) => '<g transform="rotate(-8 55 45)">' + PART.tail(g) + PART.body(g) + PART.beak + PART.eye +
    '<g class="flap"><path d="M34 44 C36 22 52 6 72 6 C63 17 59 30 57 44 Z" fill="url(#' + g + ')"/>' +
    '<path d="M43 36 C48 25 56 17 65 13" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.5" stroke-linecap="round"/>' +
    '<path d="M48 41 C52 33 57 27 62 24" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3.5" stroke-linecap="round"/></g></g>' +
    '<path d="M2 70 h14 M8 80 h18" fill="none" stroke="#a8a29e" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>',
  star: (g) => base(g, '<circle class="eye" cx="80" cy="24.5" r="3.2" fill="#1c1917"/>') +
    '<g class="prop"><path d="M104 -6 l3.2 6.6 7.2 1 -5.2 5 1.2 7.2 -6.4 -3.4 -6.4 3.4 1.2 -7.2 -5.2 -5 7.2 -1z" fill="#fbbf24"/>' +
    '<path d="M118 -4 l3 -3 M120 8 h4 M90 -6 l-3 -3" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/></g>',
  read: (g) => base(g) +
    '<g class="notes" fill="#a8a29e"><circle cx="104" cy="14" r="2.6"/><path d="M106.4 14 V3 l5 2" fill="none" stroke="#a8a29e" stroke-width="1.8" stroke-linecap="round"/>' +
    '<circle cx="114" cy="4" r="2.2"/><path d="M116 4 V-5 l4 1.6" fill="none" stroke="#a8a29e" stroke-width="1.6" stroke-linecap="round"/></g>' +
    '<g class="prop"><rect x="123" y="52" width="6" height="28" rx="1.5" fill="#78716c"/>' +
    '<path d="M108 54 V42 a11 11 0 0 1 11 -11 h14 a11 11 0 0 1 11 11 V54 z" fill="#a8a29e"/>' +
    '<path d="M108 54 V42 a11 11 0 0 1 11 -11" fill="none" stroke="#78716c" stroke-width="2"/>' +
    '<path d="M144 40 v12 h4 v-12 z" fill="#ea580c"/>' +
    '<path d="M131 31 l6 7 M134 31 l2 9 M131 35 l7 2 M131 33 q3 1 4 4" fill="none" stroke="#f5f2ee" stroke-opacity=".55" stroke-width=".9"/>' +
    '<path d="M86 80 h62" stroke="#a8a29e" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/></g>',
  bell: (g) => base(g) +
    '<g class="prop"><path d="M106 56 h30 l-4 5 v11 a11 11 0 0 1 -22 0 v-11 z" fill="#fbbf24"/>' +
    '<path d="M106 56 h30" stroke="#d97706" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M117 80 h8" stroke="#d97706" stroke-width="3" stroke-linecap="round"/></g>' +
    '<g class="sprout"><path d="M121 56 v-14" fill="none" stroke="#16a34a" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M121 48 q-9 -1 -11 -9 q9 0 11 9 z" fill="#22c55e"/><path d="M121 44 q8 -3 10 -11 q-9 2 -10 11 z" fill="#16a34a"/></g>',
  plane: (g) => base(g, '<circle class="eye" cx="80" cy="24.5" r="3.2" fill="#1c1917"/>') +
    '<g class="prop plane"><path d="M100 4 l24 -10 -8 24 -5 -8 z" fill="#f5f2ee" stroke="#a8a29e" stroke-width="2" stroke-linejoin="round"/><path d="M111 10 l13 -16" stroke="#a8a29e" stroke-width="2"/></g>' +
    '<path d="M86 18 q6 -6 12 -10" fill="none" stroke="#a8a29e" stroke-width="2" stroke-dasharray="2 4" stroke-linecap="round"/>',
  shield: (g) => PART.tail(g) + PART.body(g) + PART.beak + PART.wing + PART.legs +
    '<path d="M75 27.5 q4 -4.5 8 0" fill="none" stroke="#1c1917" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M68 38 q3 2 6 0" fill="none" stroke="#fde68a" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>' +
    '<g class="prop"><rect x="102" y="60" width="34" height="20" rx="4" fill="#a8a29e"/>' +
    '<rect x="102" y="65" width="34" height="10" fill="#ea580c" fill-opacity=".85"/>' +
    '<path d="M106 60 v20 M132 60 v20" stroke="#78716c" stroke-width="1.6"/>' +
    '<ellipse cx="136" cy="70" rx="3" ry="10" fill="#78716c"/>' +
    '<path d="M137 61 q12 -4 10 -16 q-1 -4 -5 -3" fill="none" stroke="#a8a29e" stroke-width="2.4" stroke-linecap="round"/>' +
    '<circle cx="144" cy="79" r="1.6" fill="#d6a46a"/><circle cx="96" cy="79" r="1.3" fill="#d6a46a"/><circle cx="91" cy="80" r="1.8" fill="#d6a46a"/>' +
    '<path d="M86 81 h62" stroke="#a8a29e" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/></g>',
  bin: (g) => base(g) +
    '<g class="prop"><path d="M108 48 h30 l-3.5 32 h-23 z" fill="#78716c"/>' +
    '<path d="M116 54 l1 21 M123 54 v21 M130 54 l-1 21" stroke="#a8a29e" stroke-width="2" stroke-linecap="round"/>' +
    '<rect x="105" y="43" width="36" height="6" rx="3" fill="#a8a29e"/>' +
    '<path d="M86 81 h62" stroke="#a8a29e" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/></g>' +
    '<g class="sparkle" fill="#fbbf24"><path d="M143 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/><path d="M106 26 l1.3 3.7 3.7 1.3 -3.7 1.3 -1.3 3.7 -1.3 -3.7 -3.7 -1.3 3.7 -1.3z"/>' +
    '<path d="M128 30 l1 2.8 2.8 1 -2.8 1 -1 2.8 -1 -2.8 -2.8 -1 2.8 -1z"/></g>',
  tag: (g) => base(g) + '<g class="prop"><path d="M102 52 h14 l8 8 -8 8 h-14 z" fill="#fbbf24"/><circle cx="106.5" cy="60" r="2" fill="#1b1816"/></g>',
};

export function scene(kind) {
  const g = nextId('sc');
  const wrap = h('span', { class: 'bird-art ' + kind });
  wrap.append(svg('<svg viewBox="-2 -12 156 100" aria-hidden="true"><defs>' + grad(g) + '</defs>' + (SCENES[kind] || SCENES.sit)(g) + '</svg>'));
  return wrap;
}

export const EMPTY = {
  inbox: ['sleep', 'All caught up.'],
  starred: ['star', 'No starred mail yet. Star a message to keep it here.'],
  newsletters: ['read', 'No newsletters. Nice and quiet.'],
  notifications: ['bell', 'No notifications. The bell has not rung in a while.'],
  sent: ['plane', 'Nothing sent yet.'],
  spam: ['shield', 'No spam. The filter ate it all.'],
  trash: ['bin', 'Trash is empty. Spotless.'],
};

export const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/// Keeps formatting tags, links and images; drops scripts, styles and event handlers.
export function cleanHtml(html) {
  const allowed = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'A', 'BR', 'P', 'DIV', 'SPAN', 'FONT', 'IMG', 'UL', 'OL', 'LI', 'SMALL', 'HR']);
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
  const walk = (node) => {
    for (const child of [...node.children]) {
      if (!allowed.has(child.tagName)) { child.replaceWith(...(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT'].includes(child.tagName) ? [] : child.childNodes)); continue; }
      for (const a of [...child.attributes]) {
        const ok = ['href', 'src', 'alt', 'style', 'color', 'width', 'height', 'target'].includes(a.name) && !/^\s*javascript:/i.test(a.value);
        if (!ok) child.removeAttribute(a.name);
      }
      if (child.tagName === 'A') child.setAttribute('target', '_blank');
      walk(child);
    }
  };
  const root = doc.body.firstChild;
  walk(root);
  return root.innerHTML;
}

export const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
export function fmtTime(ts) {
  const d = new Date(ts * 1000), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (now - d < 6 * 86400000 && d < now) return d.toLocaleDateString(undefined, { weekday: 'short' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
export const fmtFull = (ts) => new Date(ts * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const initials = (s) => (s || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
export const label = (c) => ({ inbox: 'Inbox', newsletters: 'Newsletters', notifications: 'Notifications', starred: 'Starred', sent: 'Sent', spam: 'Spam', trash: 'Trash' })[c] || c;
export const iconFor = (c) => ICONS[c] ? c : 'tag';
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/// `action` = { label, run, ms } adds a button, e.g. Undo.
export function toast(msg, bad, action) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status' }, h('span', {}, msg),
    action ? h('button', { class: 'toast-action', onclick: () => { t.remove(); action.run(); } }, action.label) : null);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), action ? action.ms || 6000 : bad ? 6000 : 3200);
  return t;
}

export function busy(btn, fn) {
  return async (ev) => {
    if (ev && ev.preventDefault) ev.preventDefault();
    if (btn.disabled) return;
    btn.disabled = true;
    try { await fn(); } catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
  };
}

/// Switch built on a real checkbox.
export function toggle(checked, onchange, labelText) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked, onchange: (e) => onchange(e.target.checked), 'aria-label': labelText });
  return h('span', { class: 'switch' }, input, h('span', { class: 'track', 'aria-hidden': 'true' }));
}

/// Center crop to a square JPEG, returned as base64.
export function squareImage(file, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      resolve(c.toDataURL('image/jpeg', 0.88).split(',')[1]);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('That file is not an image'));
    img.src = URL.createObjectURL(file);
  });
}
