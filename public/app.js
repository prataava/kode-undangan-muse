const $ = (s) => document.querySelector(s);
$('#logo').src = window.MUSE_LOGO || '';

let codes = [];
let content = null;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function copyText(text, btn, label) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (btn) {
    const old = btn.textContent;
    btn.textContent = 'Tersalin!';
    setTimeout(() => { btn.textContent = label || old; }, 1600);
  }
}

function promoText() {
  const active = codes.find((c) => c.active);
  const code = active ? active.code : '';
  return `Kode undangan Muse: ${code}\nSalin kodenya di sini: ${location.href}\nTukarkan di aplikasi Muse (Setelan > Redeem referral code) dalam 48 jam pertama setelah bergabung, atau di muse.ai.`;
}

function renderShare() {
  const text = encodeURIComponent(promoText());
  const url = encodeURIComponent(location.href);
  $('#share-wa').href = `https://wa.me/?text=${text}`;
  $('#share-tg').href = `https://t.me/share/url?url=${url}&text=${text}`;
  $('#share-x').href = `https://twitter.com/intent/tweet?text=${text}`;
}

function renderCodes() {
  const main = $('#codes');
  if (!codes.length) {
    main.innerHTML = '<div class="card fade-in">Belum ada kode. Cek lagi nanti ya.</div>';
    return;
  }
  main.innerHTML = codes.map((c) => `
    <div class="card fade-in">
      <div class="code-row">
        <div class="code">${esc(c.code)}</div>
        <span class="badge ${c.active ? 'on' : 'off'}">${c.active ? 'Aktif' : 'Habis'}</span>
      </div>
      ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      <button class="btn" data-copy="${esc(c.code)}" ${c.active ? '' : 'disabled'}>${c.active ? 'Salin Kode' : 'Sudah Habis'}</button>
    </div>`).join('');
  main.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.copy, btn, 'Salin Kode'));
  });
  renderShare();
}

const SHORTCUT_DESC = {
  web: 'muse.ai · langsung dari browser',
  android: 'Google Play · Muse from Meta',
  ios: 'App Store · Muse from Meta',
};

function renderShortcuts() {
  const nav = $('#shortcuts');
  if (!nav) return;
  const ua = navigator.userAgent || '';
  const device = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'web';
  if (content && Array.isArray(content.shortcuts) && content.shortcuts.length) {
    const icons = {};
    nav.querySelectorAll('[data-shortcut]').forEach((a) => { icons[a.dataset.shortcut] = a.querySelector('.ic').innerHTML; });
    nav.innerHTML = content.shortcuts.map((s) => `
      <a class="shortcut${s.id === device ? ' primary' : ''}" data-shortcut="${esc(s.id)}" href="${esc(s.url)}" target="_blank" rel="noopener">
        <span class="ic">${icons[s.id] || icons.web || ''}</span>
        <span class="tx"><span class="lb">${esc(s.label)}</span><span class="ds">${esc(SHORTCUT_DESC[s.id] || '')}</span></span>
        <span class="arr">›</span>
      </a>`).join('');
  } else {
    nav.querySelectorAll('[data-shortcut]').forEach((a) => {
      a.classList.toggle('primary', a.dataset.shortcut === device);
    });
  }
}

const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 9 7 7 7-7"/></svg>';

function bindAccordion() {
  const cards = document.querySelectorAll('#tutorial .tut-card');
  cards.forEach((card) => {
    const btn = card.querySelector('.tut-head');
    if (!btn || btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const willOpen = !card.classList.contains('open');
      cards.forEach((other) => {
        other.classList.remove('open');
        const b = other.querySelector('.tut-head');
        if (b) {
          b.setAttribute('aria-expanded', 'false');
          const cta = b.querySelector('.tut-cta');
          if (cta) cta.textContent = 'Ketuk untuk lihat langkahnya';
        }
      });
      if (willOpen) {
        card.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
        const cta = btn.querySelector('.tut-cta');
        if (cta) cta.textContent = 'Ketuk untuk tutup';
      }
    });
  });
}

function renderContent() {
  renderShortcuts();
  if (!content) return;
  if (content.title) {
    $('#page-title').textContent = content.title;
    document.title = `${content.title} — Kata Prata`;
  }
  if (content.intro) $('#page-intro').textContent = content.intro;
  if (Array.isArray(content.sections) && content.sections.length) {
    $('#tutorial').innerHTML = content.sections.map((sec, i) => `
      <section class="tut-card fade-in">
        <h2 class="tut-head-wrap"><button class="tut-head" type="button" aria-expanded="false" aria-controls="tut-panel-${i}" id="tut-btn-${i}">
          <span class="tut-head-tx"><span class="tut-title">${esc(sec.title)}</span>${sec.hint ? `<span class="tut-hint">${esc(sec.hint)}</span>` : ''}<span class="tut-cta">Ketuk untuk lihat langkahnya</span></span>
          <span class="chev" aria-hidden="true">${CHEV}</span>
        </button></h2>
        <div class="tut-panel" id="tut-panel-${i}" role="region" aria-labelledby="tut-btn-${i}"><div class="tut-panel-inner"><div class="tut-steps">
          ${(sec.steps || []).map((step, j) => `<div class="step"><span class="num">${j + 1}</span><span>${esc(step)}</span></div>`).join('')}
        </div></div></div>
      </section>`).join('');
    bindAccordion();
  }
}

async function loadCodes() {
  try {
    const r = await fetch('/api/codes');
    const d = await r.json();
    codes = d.codes || [];
    content = d.content || null;
  } catch {
    codes = [];
  }
  renderContent();
  renderCodes();
}

$('#copy-promo').addEventListener('click', (e) => copyText(promoText(), e.currentTarget, 'Salin Teks'));
bindAccordion();
loadCodes();

/* ---------- Panel tersembunyi ---------- */
const overlay = $('#overlay');
const sheet = $('#sheet');
let taps = 0;
let tapTimer = null;

$('#logo').addEventListener('click', () => {
  taps += 1;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => { taps = 0; }, 3000);
  if (taps >= 7) {
    taps = 0;
    openAdmin();
  }
});

overlay.addEventListener('click', (e) => {
  if (e.target === overlay) overlay.classList.remove('open');
});

async function adminApi(payload) {
  const r = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Terjadi kesalahan');
  return d;
}

async function openAdmin() {
  overlay.classList.add('open');
  sheet.innerHTML = '<p>Memuat…</p>';
  try {
    const st = await adminApi({ action: 'status' });
    if (st.authenticated) return renderPanel();
    if (!st.pinSet) return renderSetup();
    return renderLogin();
  } catch (e) {
    sheet.innerHTML = `<h3>Admin</h3><div class="err">${esc(e.message)}</div><button class="ghost" onclick="document.querySelector('#overlay').classList.remove('open')">Tutup</button>`;
  }
}

function pinForm(title, desc, buttonLabel, onSubmit) {
  sheet.innerHTML = `
    <h3>${title}</h3><p>${desc}</p>
    <input type="password" id="pin" inputmode="numeric" autocomplete="off" placeholder="PIN admin">
    <div class="err" id="pin-err"></div>
    <button class="btn" id="pin-go">${buttonLabel}</button>
    <button class="ghost" id="pin-close">Tutup</button>`;
  $('#pin-close').addEventListener('click', () => overlay.classList.remove('open'));
  const go = async () => {
    const pin = $('#pin').value;
    try {
      await onSubmit(pin);
    } catch (e) {
      $('#pin-err').textContent = e.message;
    }
  };
  $('#pin-go').addEventListener('click', go);
  $('#pin').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  $('#pin').focus();
}

function renderSetup() {
  pinForm(
    'Buat PIN Admin',
    'Ini pertama kali panel admin dibuka. Buat PIN yang hanya kamu tahu, lalu jangan sebarkan link halaman ini sebelum PIN selesai dibuat.',
    'Buat PIN & Masuk',
    async (pin) => {
      if (pin.length < 6) throw new Error('PIN minimal 6 karakter');
      await adminApi({ action: 'setup', pin });
      renderPanel();
    },
  );
}

function renderLogin() {
  pinForm('Masuk Admin', 'Masukkan PIN admin.', 'Masuk', async (pin) => {
    await adminApi({ action: 'login', pin });
    renderPanel();
  });
}

async function renderPanel(msg) {
  sheet.innerHTML = '<p>Memuat panel…</p>';
  let list;
  let editContent;
  try {
    const d = await adminApi({ action: 'list' });
    list = d.codes;
    editContent = d.content || content;
  } catch {
    return renderLogin();
  }
  sheet.innerHTML = `
    <h3>Panel Admin</h3>
    <p>Tempel banyak kode sekaligus (satu per baris, koma, atau spasi). Duplikat otomatis dilewati, kode baru langsung Aktif.</p>
    <textarea id="bulk" placeholder="KODE1&#10;KODE2&#10;KODE3"></textarea>
    <div class="ok-msg" id="panel-msg">${esc(msg || '')}</div>
    <div class="err" id="panel-err"></div>
    <button class="btn" id="add-all">Tambah Semua</button>
    <div id="admin-list"></div>
    <div class="divider"></div>
    <h4>Edit Tampilan Halaman</h4>
    <p>Ubah judul, teks pembuka, dan langkah-langkah tutorial yang dilihat pengunjung. Pengunjung hanya bisa membaca dan menyalin kode.</p>
    <label for="edit-title">Judul halaman</label>
    <input type="text" id="edit-title" maxlength="80">
    <label for="edit-intro">Teks pembuka</label>
    <textarea id="edit-intro" maxlength="300" style="min-height:64px"></textarea>
    <h4>Tombol Shortcut Muse</h4>
    <p>Label dan URL tombol Masuk/Daftar serta unduh aplikasi. URL harus https.</p>
    <div id="edit-shortcuts"></div>
    <div id="edit-sections"></div>
    <button class="ghost" id="add-section">+ Tambah Bagian Tutorial</button>
    <div class="ok-msg" id="content-msg"></div>
    <div class="err" id="content-err"></div>
    <button class="btn" id="save-content">Simpan Tampilan</button>
    <button class="ghost" id="logout">Keluar Admin</button>
    <button class="ghost" id="close-panel">Tutup</button>`;
  const listEl = $('#admin-list');
  listEl.innerHTML = list.map((c) => `
    <div class="admin-item">
      <div class="top"><span class="code">${esc(c.code)}</span>
      <span class="badge ${c.active ? 'on' : 'off'}">${c.active ? 'Aktif' : 'Habis'}</span></div>
      <input type="text" data-note="${c.id}" value="${esc(c.note || '')}" placeholder="Catatan singkat (opsional)">
      <div class="admin-actions">
        <button data-toggle="${c.id}" data-active="${c.active}">${c.active ? 'Tandai Habis' : 'Tandai Aktif'}</button>
        <button data-save-note="${c.id}">Simpan Catatan</button>
        <button class="danger" data-del="${c.id}">Hapus</button>
      </div>
    </div>`).join('') || '<p>Belum ada kode.</p>';

  const fail = (e) => { $('#panel-err').textContent = e.message; };
  $('#add-all').addEventListener('click', async () => {
    try {
      const d = await adminApi({ action: 'add', text: $('#bulk').value });
      await loadCodes();
      renderPanel(`${d.added} kode ditambahkan, ${d.skipped} dilewati.`);
    } catch (e) { fail(e); }
  });
  listEl.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', async () => {
    try {
      await adminApi({ action: 'update', id: b.dataset.toggle, active: b.dataset.active !== 'true' });
      await loadCodes();
      renderPanel('Status diubah.');
    } catch (e) { fail(e); }
  }));
  listEl.querySelectorAll('[data-save-note]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const input = listEl.querySelector(`[data-note="${b.dataset.saveNote}"]`);
      await adminApi({ action: 'update', id: b.dataset.saveNote, note: input.value });
      await loadCodes();
      renderPanel('Catatan disimpan.');
    } catch (e) { fail(e); }
  }));
  listEl.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Hapus kode ini?')) return;
    try {
      await adminApi({ action: 'delete', id: b.dataset.del });
      await loadCodes();
      renderPanel('Kode dihapus.');
    } catch (e) { fail(e); }
  }));
  // --- Editor tampilan ---
  let sections = JSON.parse(JSON.stringify((editContent && editContent.sections) || []));
  $('#edit-title').value = (editContent && editContent.title) || '';
  $('#edit-intro').value = (editContent && editContent.intro) || '';
  const shortcutDefaults = [
    { id: 'web', label: 'Masuk / Daftar di Muse', url: 'https://muse.ai' },
    { id: 'android', label: 'Unduh Aplikasi Android', url: 'https://play.google.com/store/apps/details?id=com.facebook.aura' },
    { id: 'ios', label: 'Unduh Aplikasi iPhone', url: 'https://apps.apple.com/app/id6760173601' },
  ];
  const shortcutNames = { web: 'Website muse.ai', android: 'Android (Google Play)', ios: 'iPhone (App Store)' };
  const currentShortcuts = (editContent && Array.isArray(editContent.shortcuts) && editContent.shortcuts.length)
    ? editContent.shortcuts : shortcutDefaults;
  $('#edit-shortcuts').innerHTML = shortcutDefaults.map((def) => {
    const cur = currentShortcuts.find((s) => s.id === def.id) || def;
    return `
      <div class="edit-section">
        <label>${shortcutNames[def.id]} — label tombol</label>
        <input type="text" data-sc-label="${def.id}" maxlength="60" value="${esc(cur.label || def.label)}">
        <label>URL</label>
        <input type="text" data-sc-url="${def.id}" maxlength="300" value="${esc(cur.url || def.url)}">
      </div>`;
  }).join('');
  const secEl = $('#edit-sections');
  function syncSectionsFromDom() {
    secEl.querySelectorAll('.edit-section').forEach((el, i) => {
      sections[i].title = el.querySelector('[data-sec-title]').value;
      sections[i].hint = el.querySelector('[data-sec-hint]').value;
      sections[i].steps = el.querySelector('[data-sec-steps]').value.split('\n').map((x) => x.trim()).filter(Boolean);
    });
  }
  function renderSections() {
    secEl.innerHTML = sections.map((sec, i) => `
      <div class="edit-section">
        <label>Judul bagian ${i + 1}</label>
        <input type="text" data-sec-title maxlength="90" value="${esc(sec.title || '')}">
        <label>Keterangan singkat</label>
        <input type="text" data-sec-hint maxlength="200" value="${esc(sec.hint || '')}">
        <label>Langkah-langkah (satu langkah per baris)</label>
        <textarea data-sec-steps>${esc((sec.steps || []).join('\n'))}</textarea>
        <div class="row">
          <button type="button" data-move="${i}:-1" ${i === 0 ? 'disabled' : ''}>↑ Naik</button>
          <button type="button" data-move="${i}:1" ${i === sections.length - 1 ? 'disabled' : ''}>↓ Turun</button>
          <button type="button" class="danger" data-del-sec="${i}">Hapus Bagian</button>
        </div>
      </div>`).join('');
    secEl.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => {
      syncSectionsFromDom();
      const [i, dir] = b.dataset.move.split(':').map(Number);
      const j = i + dir;
      if (j < 0 || j >= sections.length) return;
      [sections[i], sections[j]] = [sections[j], sections[i]];
      renderSections();
    }));
    secEl.querySelectorAll('[data-del-sec]').forEach((b) => b.addEventListener('click', () => {
      syncSectionsFromDom();
      if (sections.length <= 1) { $('#content-err').textContent = 'Minimal harus ada 1 bagian tutorial.'; return; }
      if (!confirm('Hapus bagian tutorial ini?')) return;
      sections.splice(Number(b.dataset.delSec), 1);
      renderSections();
    }));
  }
  renderSections();
  $('#add-section').addEventListener('click', () => {
    syncSectionsFromDom();
    if (sections.length >= 8) { $('#content-err').textContent = 'Maksimal 8 bagian tutorial.'; return; }
    sections.push({ id: '', title: 'Bagian baru', hint: '', steps: ['Langkah pertama'] });
    renderSections();
  });
  $('#save-content').addEventListener('click', async () => {
    $('#content-err').textContent = '';
    $('#content-msg').textContent = '';
    syncSectionsFromDom();
    try {
      const shortcuts = shortcutDefaults.map((def) => ({
        id: def.id,
        label: document.querySelector(`[data-sc-label="${def.id}"]`).value,
        url: document.querySelector(`[data-sc-url="${def.id}"]`).value,
      }));
      const d = await adminApi({
        action: 'saveContent',
        content: { title: $('#edit-title').value, intro: $('#edit-intro').value, sections, shortcuts },
      });
      content = d.content;
      renderContent();
      $('#content-msg').textContent = 'Tampilan disimpan dan langsung tampil ke pengunjung.';
    } catch (e) {
      $('#content-err').textContent = e.message;
    }
  });

  $('#logout').addEventListener('click', async () => {
    await adminApi({ action: 'logout' }).catch(() => {});
    overlay.classList.remove('open');
  });
  $('#close-panel').addEventListener('click', () => overlay.classList.remove('open'));
}
