import crypto from 'node:crypto';
import {
  loadState,
  saveState,
  hashPin,
  verifyPin,
  makeSession,
  checkSession,
  sessionCookie,
  clearCookie,
  cookieToken,
} from '../lib/store.js';

const CODE_RE = /^[A-Za-z0-9-]{3,32}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method tidak diizinkan' });
  let state;
  try {
    state = await loadState();
  } catch {
    return res.status(500).json({ error: 'Penyimpanan tidak tersedia' });
  }
  const body = req.body || {};
  const action = body.action;
  const authed = checkSession(cookieToken(req), state);

  if (action === 'status') {
    return res.status(200).json({ pinSet: Boolean(state.pinHash), authenticated: authed });
  }

  if (action === 'setup') {
    if (state.pinHash) return res.status(409).json({ error: 'PIN admin sudah dibuat' });
    const pin = String(body.pin || '');
    if (pin.length < 6 || pin.length > 64) {
      return res.status(400).json({ error: 'PIN minimal 6 karakter' });
    }
    state.pinSalt = crypto.randomBytes(16).toString('hex');
    state.pinHash = hashPin(pin, state.pinSalt);
    state.fails = { count: 0, lockedUntil: 0 };
    await saveState(state);
    res.setHeader('Set-Cookie', sessionCookie(makeSession(state)));
    return res.status(200).json({ ok: true });
  }

  if (action === 'login') {
    if (!state.pinHash) return res.status(409).json({ error: 'PIN admin belum dibuat' });
    const now = Date.now();
    if (state.fails.lockedUntil > now) {
      const menit = Math.ceil((state.fails.lockedUntil - now) / 60000);
      return res.status(429).json({ error: `Terlalu banyak percobaan. Coba lagi dalam ${menit} menit.` });
    }
    await sleep(600);
    const pin = String(body.pin || '');
    if (!verifyPin(pin, state)) {
      state.fails.count += 1;
      if (state.fails.count >= 5) {
        state.fails.lockedUntil = now + 15 * 60 * 1000;
        state.fails.count = 0;
      }
      await saveState(state);
      return res.status(401).json({ error: 'PIN salah, coba lagi.' });
    }
    state.fails = { count: 0, lockedUntil: 0 };
    await saveState(state);
    res.setHeader('Set-Cookie', sessionCookie(makeSession(state)));
    return res.status(200).json({ ok: true });
  }

  if (action === 'logout') {
    res.setHeader('Set-Cookie', clearCookie());
    return res.status(200).json({ ok: true });
  }

  if (!authed) return res.status(401).json({ error: 'Belum masuk sebagai admin' });

  if (action === 'list') {
    return res.status(200).json({ codes: state.codes, content: state.content });
  }

  if (action === 'saveContent') {
    const c = body.content || {};
    const clean = (v, max) => String(v || '').trim().slice(0, max);
    const title = clean(c.title, 80);
    const intro = clean(c.intro, 300);
    if (!title) return res.status(400).json({ error: 'Judul tidak boleh kosong' });
    if (!Array.isArray(c.sections) || c.sections.length < 1 || c.sections.length > 8) {
      return res.status(400).json({ error: 'Bagian tutorial harus 1–8 bagian' });
    }
    const sections = [];
    for (const s of c.sections) {
      const stitle = clean(s && s.title, 90);
      const hint = clean(s && s.hint, 200);
      const steps = (Array.isArray(s && s.steps) ? s.steps : [])
        .map((x) => clean(x, 300))
        .filter(Boolean)
        .slice(0, 12);
      if (!stitle || !steps.length) {
        return res.status(400).json({ error: 'Setiap bagian wajib punya judul dan minimal 1 langkah' });
      }
      sections.push({ id: clean(s.id, 40) || crypto.randomUUID(), title: stitle, hint, steps });
    }
    let shortcuts = state.content && Array.isArray(state.content.shortcuts)
      ? state.content.shortcuts
      : undefined;
    if (Array.isArray(c.shortcuts)) {
      if (c.shortcuts.length < 1 || c.shortcuts.length > 3) {
        return res.status(400).json({ error: 'Tombol shortcut harus 1–3 tombol' });
      }
      shortcuts = [];
      for (const s of c.shortcuts) {
        const id = ['web', 'android', 'ios'].includes(s && s.id) ? s.id : 'web';
        const label = clean(s && s.label, 60);
        const url = clean(s && s.url, 300);
        let ok = false;
        try { ok = new URL(url).protocol === 'https:'; } catch { ok = false; }
        if (!label || !ok) {
          return res.status(400).json({ error: 'Setiap shortcut wajib punya label dan URL https yang valid' });
        }
        if (!shortcuts.some((x) => x.id === id)) shortcuts.push({ id, label, url });
      }
    }
    state.content = { title, intro, sections, ...(shortcuts ? { shortcuts } : {}) };
    await saveState(state);
    return res.status(200).json({ ok: true, content: state.content });
  }

  if (action === 'add') {
    const raw = String(body.text || '');
    if (raw.length > 10000) return res.status(400).json({ error: 'Terlalu panjang' });
    const parts = raw.split(/[\s,;]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
    const existing = new Set(state.codes.map((c) => c.code.toUpperCase()));
    let added = 0;
    let skipped = 0;
    for (const code of parts) {
      if (!CODE_RE.test(code) || existing.has(code)) {
        skipped += 1;
        continue;
      }
      existing.add(code);
      state.codes.push({ id: crypto.randomUUID(), code, active: true, note: '', createdAt: Date.now() });
      added += 1;
    }
    await saveState(state);
    return res.status(200).json({ ok: true, added, skipped, codes: state.codes });
  }

  if (action === 'update') {
    const item = state.codes.find((c) => c.id === body.id);
    if (!item) return res.status(404).json({ error: 'Kode tidak ditemukan' });
    if (typeof body.active === 'boolean') item.active = body.active;
    if (typeof body.note === 'string') item.note = body.note.slice(0, 120);
    if (typeof body.code === 'string') {
      const code = body.code.trim().toUpperCase();
      if (!CODE_RE.test(code)) return res.status(400).json({ error: 'Format kode tidak valid' });
      if (state.codes.some((c) => c.id !== item.id && c.code.toUpperCase() === code)) {
        return res.status(409).json({ error: 'Kode sudah ada' });
      }
      item.code = code;
    }
    await saveState(state);
    return res.status(200).json({ ok: true, codes: state.codes });
  }

  if (action === 'delete') {
    const before = state.codes.length;
    state.codes = state.codes.filter((c) => c.id !== body.id);
    if (state.codes.length === before) return res.status(404).json({ error: 'Kode tidak ditemukan' });
    await saveState(state);
    return res.status(200).json({ ok: true, codes: state.codes });
  }

  return res.status(400).json({ error: 'Aksi tidak dikenal' });
}
