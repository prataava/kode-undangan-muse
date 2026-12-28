import crypto from 'node:crypto';
import fs from 'node:fs';

const PATHNAME = 'kode-undangan-muse/state.json';

function seed() {
  return {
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
      return JSON.parse(fs.readFileSync(localFile, 'utf8'));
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
  return JSON.parse(text);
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
