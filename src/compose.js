import { h, put, icon, fmtSize, toast, busy } from './lib/dom.js';
import { api, isMobile, mod } from './lib/core.js';
import { providerName } from './settings.js';

/// Address field that turns each entry into a removable chip.
function recipients(initial, placeholder, labelText) {
  const list = [];
  const input = h('input', { class: 'rcpt-input', placeholder, autocomplete: 'email', spellcheck: 'false', inputmode: 'email', autocapitalize: 'off', 'aria-label': labelText });
  const box = h('div', { class: 'rcpts', onclick: (e) => { if (e.target === box) input.focus(); } });
  const valid = (v) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test((v.match(/<([^>]+)>/) || [, v])[1].trim());
  const draw = () => {
    put(box, list.map((v, i) => h('span', { class: 'rcpt' + (valid(v) ? '' : ' bad'), title: valid(v) ? v : 'Not a valid address' }, v,
      h('button', { type: 'button', 'aria-label': 'Remove ' + v, onclick: () => { list.splice(i, 1); draw(); input.focus(); } }, icon('x')))), input);
    input.placeholder = list.length ? '' : placeholder;
  };
  const commit = (text) => {
    const parts = (text || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) if (!list.includes(p)) list.push(p);
    if (parts.length) draw();
    return parts.length > 0;
  };
  input.addEventListener('keydown', (e) => {
    if (['Enter', ',', ';', 'Tab', ' '].includes(e.key) && input.value.trim() && !(e.key === ' ' && !input.value.includes('@'))) {
      if (e.key !== 'Tab' || input.value.includes('@')) e.preventDefault();
      commit(input.value);
      input.value = '';
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) return;
      input.focus();
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
    } else if (e.key === 'Backspace' && !input.value && list.length) {
      list.pop();
      draw();
      input.focus();
    }
  });
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData && e.clipboardData.getData('text');
    if (text && /[,;\n]/.test(text)) { e.preventDefault(); commit(text); }
  });
  input.addEventListener('blur', () => { if (commit(input.value)) input.value = ''; });
  commit(initial);
  draw();
  return {
    el: box,
    values: () => { commit(input.value); input.value = ''; return list.slice(); },
    empty: () => !list.length && !input.value.trim(),
    focus: () => input.focus(),
  };
}

const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');

export function compose(pre, cx) {
  pre = pre || {};
  const me = cx.me;
  const files = [];
  const to = recipients(pre.to, 'Add people', 'To');
  const cc = recipients('', '', 'Cc');
  const bcc = recipients('', '', 'Bcc');
  const ccLine = h('div', { class: 'cline hide' }, h('span', { class: 'cl' }, 'Cc'), cc.el);
  const bccLine = h('div', { class: 'cline hide' }, h('span', { class: 'cl' }, 'Bcc'), bcc.el);
  const subject = h('input', { class: 'csubject', value: pre.subject || '', 'aria-label': 'Subject' });
  const prefs = me.prefs || {};
  const sigHtml = prefs.signature_html || '';
  const sigText = !sigHtml && prefs.signature ? '\n\n-- \n' + prefs.signature : '';
  const text = h('textarea', { class: 'cbody', 'aria-label': 'Message', placeholder: 'Write your message' });
  text.value = pre.text !== undefined ? sigText + pre.text : sigText;
  const withSig = h('input', { type: 'checkbox', checked: true });
  const sigBody = h('div', { class: 'sig-body' });
  sigBody.innerHTML = sigHtml;
  const sigPreview = sigHtml ? h('div', { class: 'sig-preview' }, h('label', { class: 'check' }, withSig, 'Signature'), sigBody) : null;

  const chips = h('div', { class: 'attach-list' });
  const drawChips = () => put(chips, ...files.map((f, i) => h('span', { class: 'attach' },
    icon(/^image\//.test(f.content_type) ? 'image' : 'clip'), h('span', { class: 'an' }, f.filename), h('span', { class: 'muted' }, fmtSize(f.size)),
    h('button', { type: 'button', 'aria-label': 'Remove ' + f.filename, onclick: () => { files.splice(i, 1); drawChips(); } }, icon('x')))));
  const addFiles = (list) => {
    for (const f of list || []) {
      if (!f || (f.size === 0 && !f.type)) continue;
      const name = f.name && f.name !== 'image.png' ? f.name : 'pasted-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.' + ((f.type || 'image/png').split('/')[1] || 'bin');
      const reader = new FileReader();
      reader.onload = () => {
        files.push({ filename: name, content_type: f.type || 'application/octet-stream', data: String(reader.result).split(',')[1] || '', size: f.size });
        drawChips();
      };
      reader.readAsDataURL(f);
    }
  };
  const picker = h('input', { type: 'file', multiple: true, class: 'hide' });
  const photos = h('input', { type: 'file', multiple: true, accept: 'image/*', class: 'hide' });
  for (const p of [picker, photos]) p.addEventListener('change', () => { addFiles(p.files); p.value = ''; });
  text.addEventListener('paste', (e) => {
    const pasted = [...(e.clipboardData ? e.clipboardData.files : [])];
    if (pasted.length) { e.preventDefault(); addFiles(pasted); }
  });

  const own = (me.user.name ? me.user.name + ' ' : '') + '<' + me.user.address + '>';
  const external = (cx.accounts || []).filter((a) => a.enabled !== false);
  const shared = cx.shared || [];
  if (!pre.account && cx.box) {
    const s = shared.find((x) => x.email === cx.box);
    if (s) pre.account = s.id;
  }
  const fromSelect = h('select', { class: 'cfrom', 'aria-label': 'From' }, h('option', { value: '' }, own),
    external.map((a) => h('option', { value: a.id, selected: pre.account === a.id }, a.email + ' (' + providerName(a.provider) + ')')),
    shared.map((s) => h('option', { value: s.id, selected: pre.account === s.id }, s.email + ' (shared)')));
  const fromLine = external.length || shared.length
    ? h('label', { class: 'cline' }, h('span', { class: 'cl' }, 'From'), fromSelect, icon('down', 'cfrom-i'))
    : h('div', { class: 'cline' }, h('span', { class: 'cl' }, 'From'), h('span', { class: 'cstatic' }, me.user.address));

  const send = h('button', { class: 'btn primary send' }, icon('sent'), 'Send');
  const title = pre.subject ? pre.subject : 'New message';
  const dirty = () => !to.empty() || subject.value.trim() || text.value.trim() !== sigText.trim() || files.length;
  const close = () => { layer.remove(); document.removeEventListener('keydown', onKey, true); };
  const cancel = () => { if (!dirty() || confirm('Discard this message?')) close(); };
  const sheet = h('div', { class: 'sheet compose', role: 'dialog', 'aria-label': title },
    h('header', { class: 'chead' },
      h('button', { class: 'btn ghost cancel', onclick: cancel }, 'Cancel'),
      h('b', { class: 'ctitle' }, title),
      send),
    h('div', { class: 'cform' },
      fromLine,
      h('div', { class: 'cline' }, h('span', { class: 'cl' }, 'To'), to.el,
        h('button', { class: 'btn ghost small', type: 'button', onclick: (e) => { ccLine.classList.remove('hide'); bccLine.classList.remove('hide'); e.currentTarget.remove(); cc.focus(); } }, 'Cc/Bcc')),
      ccLine, bccLine,
      h('label', { class: 'cline' }, h('span', { class: 'cl' }, 'Subject'), subject),
      text, sigPreview, chips, picker, photos),
    h('footer', { class: 'cfoot' },
      h('button', { class: 'btn icon tool', type: 'button', 'aria-label': 'Attach a file', title: 'Attach a file', onclick: () => picker.click() }, icon('clip')),
      isMobile ? h('button', { class: 'btn icon tool', type: 'button', 'aria-label': 'Add a photo', onclick: () => photos.click() }, icon('camera')) : null,
      h('span', { class: 'grow' }),
      h('span', { class: 'chint' }, isMobile ? 'Sends after 6 s, Undo until then' : mod + '+Enter sends · Undo for 6 s')),
    h('div', { class: 'dropzone', 'aria-hidden': 'true' }, icon('clip'), 'Drop files to attach'));
  const layer = h('div', { class: 'compose-layer', onclick: (e) => { if (e.target === layer) cancel(); } }, sheet);

  const doSend = busy(send, async () => {
    const body = { to: to.values(), cc: cc.values(), bcc: bcc.values(), subject: subject.value, text: text.value,
      attachments: files.map(({ filename, content_type, data }) => ({ filename, content_type, data })) };
    if (sigHtml && withSig.checked) {
      const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      body.html = '<div style="white-space:pre-wrap">' + esc(text.value) + '</div><br><div>-- </div>' + sigHtml;
      body.text = text.value + '\n\n-- \n' + sigBody.innerText;
    }
    if (pre.in_reply_to) body.in_reply_to = pre.in_reply_to;
    if (fromSelect.value) body.account = fromSelect.value;
    if (!body.to.length && !body.cc.length && !body.bcc.length) throw new Error('Add a recipient');
    // Held for six seconds so Undo brings the window back unchanged.
    layer.classList.add('hide');
    let cancelled = false;
    const pending = toast('Sending…', false, { label: 'Undo', ms: 6000, run: () => { cancelled = true; layer.classList.remove('hide'); text.focus(); } });
    await new Promise((res) => setTimeout(res, 6000));
    if (cancelled) return;
    pending.remove();
    try {
      await api('POST', 'send', body);
    } catch (e) {
      layer.classList.remove('hide');
      throw e;
    }
    toast('Sent');
    close();
    cx.onSent();
  });
  send.addEventListener('click', doSend);
  const onKey = (e) => {
    if (layer.classList.contains('hide')) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doSend(e); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
  };
  document.addEventListener('keydown', onKey, true);

  let depth = 0;
  sheet.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); depth++; sheet.classList.add('dropping'); } });
  sheet.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  sheet.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) sheet.classList.remove('dropping'); });
  sheet.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    depth = 0;
    sheet.classList.remove('dropping');
    addFiles(e.dataTransfer.files);
  });
  const grow = () => { if (!isMobile) return; text.style.height = 'auto'; text.style.height = Math.max(160, text.scrollHeight) + 'px'; };
  text.addEventListener('input', grow);

  document.body.append(layer);
  addFiles(pre.files);
  grow();
  if (pre.to) { text.focus(); text.setSelectionRange(0, 0); } else to.focus();
}
