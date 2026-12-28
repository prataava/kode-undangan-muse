const $ = (s) => document.querySelector(s);
$('#logo').src = window.MUSE_LOGO || '';

let codes = [];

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
    main.innerHTML = '<div class="card">Belum ada kode. Cek lagi nanti ya.</div>';
    return;
  }
  main.innerHTML = codes.map((c) => `
    <div class="card">
      <div class="code-row">
        <div class="code">${esc(c.code)}</div>
        <span class="badge ${c.active ? 'on' : 'off'}">● ${c.active ? 'Aktif' : 'Habis'}</span>
      </div>
      ${c.note ? `<div class="note">${esc(c.note)}</div>` : ''}
      <button class="btn" data-copy="${esc(c.code)}" ${c.active ? '' : 'disabled'}>${c.active ? 'Salin Kode' : 'Sudah Habis'}</button>
    </div>`).join('');
  main.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.copy, btn, 'Salin Kode'));
  });
  renderShare();
}

async function loadCodes() {
  try {
    const r = await fetch('/api/codes');
    const d = await r.json();
    codes = d.codes || [];
  } catch {
    codes = [];
  }
  renderCodes();
}

$('#copy-promo').addEventListener('click', (e) => copyText(promoText(), e.currentTarget, 'Salin Teks'));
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
  try {
    list = (await adminApi({ action: 'list' })).codes;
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
    <button class="ghost" id="logout">Keluar Admin</button>
    <button class="ghost" id="close-panel">Tutup</button>`;
  const listEl = $('#admin-list');
  listEl.innerHTML = list.map((c) => `
    <div class="admin-item">
      <div class="top"><span class="code">${esc(c.code)}</span>
      <span class="badge ${c.active ? 'on' : 'off'}">● ${c.active ? 'Aktif' : 'Habis'}</span></div>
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
  $('#logout').addEventListener('click', async () => {
    await adminApi({ action: 'logout' }).catch(() => {});
    overlay.classList.remove('open');
  });
  $('#close-panel').addEventListener('click', () => overlay.classList.remove('open'));
}
