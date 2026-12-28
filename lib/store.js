import crypto from 'node:crypto';
import fs from 'node:fs';

const PATHNAME = 'kode-undangan-muse/state.json';

export function defaultShortcuts() {
  return [
    { id: 'web', label: 'Masuk / Daftar di Muse', url: 'https://muse.ai' },
    { id: 'android', label: 'Unduh Aplikasi Android', url: 'https://play.google.com/store/apps/details?id=com.facebook.aura' },
    { id: 'ios', label: 'Unduh Aplikasi iPhone', url: 'https://apps.apple.com/app/id6760173601' },
  ];
}

export function defaultContent() {
  return {
    title: 'Kode Undangan Muse',
    intro: 'Salin kodenya, lalu ikuti langkah di bawah: buat akun Muse, terus masukkan kodenya.',
    shortcuts: defaultShortcuts(),
    sections: [
      {
        id: 'buat-akun',
        title: '1 · Buat akun Muse dulu',
        hint: 'Belum punya akun Muse? Buat dulu, gratis dan sebentar.',
        steps: [
          'Buka muse.ai di browser, atau unduh aplikasi Muse di HP kamu.',
          'Ketuk tombol Daftar / Sign up.',
          'Daftar pakai akun Google atau email kamu.',
          'Ikuti verifikasinya kalau diminta (kode ke email atau nomor HP).',
          'Akun jadi. Langsung lanjut masukkan kode undangan di bawah, jangan ditunda.',
        ],
      },
      {
        id: 'masukkan-kode-app',
        title: '2 · Masukkan kode di aplikasi Muse',
        hint: 'Di aplikasi Muse (HP) — hanya tersedia 48 jam pertama setelah bergabung.',
        steps: [
          'Ketuk Salin Kode pada kode yang berstatus Aktif di atas.',
          'Buka aplikasi Muse, lalu masuk dengan akun yang baru dibuat.',
          'Buka Setelan → Redeem referral code.',
          'Tempel kodenya, lalu konfirmasi.',
          'Selesai. Syarat dan reward mengikuti layar undangan resmi Muse.',
        ],
      },
      {
        id: 'masukkan-kode-web',
        title: '3 · Atau lewat website muse.ai',
        hint: 'Kalau kamu pakai Muse lewat browser.',
        steps: [
          'Salin kode dari halaman ini.',
          'Buka muse.ai dan masuk dengan akunmu.',
          'Buka Settings → General → Usage → Redeem invite code.',
          'Tempel kodenya, lalu konfirmasi.',
        ],
      },
    ],
  };
}

export function ensureContent(state) {
  if (!state.content || !Array.isArray(state.content.sections)) {
    state.content = defaultContent();
  }
  if (!Array.isArray(state.content.shortcuts) || !state.content.shortcuts.length) {
    state.content.shortcuts = defaultShortcuts();
  }
  return state;
}

function seed() {
  return {
    content: defaultContent(),
    pinHash: null,
    pinSalt: null,
    secret: crypto.randomBytes(32).toString('hex'),
    codes: [
      {
        id: crypto.randomUUID(),
        code: 'AWKHT4',
        active: true,
        note: '',
        createdAt: Date.now(),
      },
    ],
    fails: { count: 0, lockedUntil: 0 },
  };
}

const localFile = process.env.LOCAL_STATE_FILE;

export async function loadState() {
  if (localFile) {
    try {
      return ensureContent(JSON.parse(fs.readFileSync(localFile, 'utf8')));
    } catch {
      const s = seed();
      fs.writeFileSync(localFile, JSON.stringify(s));
      return s;
    }
  }
  const { get } = await import('@vercel/blob');
  const result = await get(PATHNAME, { access: 'private' }).catch(() => null);
  if (!result || !result.stream) {
    const s = seed();
    await saveState(s);
    return s;
  }
  const text = await new Response(result.stream).text();
  return ensureContent(JSON.parse(text));
}

export async function saveState(state) {
  if (localFile) {
    fs.writeFileSync(localFile, JSON.stringify(state));
    return;
  }
  const { put } = await import('@vercel/blob');
  await put(PATHNAME, JSON.stringify(state), {
    access: 'private',
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });
}

export function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

export function verifyPin(pin, state) {
  if (!state.pinHash || !state.pinSalt) return false;
  const candidate = Buffer.from(hashPin(pin, state.pinSalt), 'hex');
  const stored = Buffer.from(state.pinHash, 'hex');
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

export function makeSession(state) {
  const exp = Date.now() + 1000 * 60 * 60 * 12;
  const payload = String(exp);
  const sig = crypto.createHmac('sha256', state.secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function checkSession(token, state) {
  if (!token || typeof token !== 'string') return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  if (Number(payload) < Date.now()) return false;
  const expected = crypto.createHmac('sha256', state.secret).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function sessionCookie(token) {
  return `admin_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${60 * 60 * 12}`;
}

export function clearCookie() {
  return 'admin_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0';
}

export function cookieToken(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === 'admin_session') return v.join('=');
  }
  return null;
}
