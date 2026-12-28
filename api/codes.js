import { loadState } from '../lib/store.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method tidak diizinkan' });
  try {
    const state = await loadState();
    res.status(200).json({
      codes: state.codes.map((c) => ({
        id: c.id,
        code: c.code,
        active: c.active,
        note: c.note || '',
      })),
    });
  } catch {
    res.status(500).json({ error: 'Gagal memuat kode' });
  }
}
