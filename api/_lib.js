// Shared helpers: CORS, rate limit (20 req/min per IP), uniform response format
const hits = new Map();
const LIMIT = 20, WINDOW = 60_000;

function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < WINDOW);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > LIMIT;
}

function guard(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).end(); return false; }
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) {
    res.status(429).json({ success: false, creator: 'RIO X API', error: 'Rate limit: 20 requests per minute per IP' });
    return false;
  }
  return true;
}

const ok = (res, results) => res.status(200).json({ success: true, creator: 'RIO X API', results });
const fail = (res, code, error) => res.status(code).json({ success: false, creator: 'RIO X API', error });

function isoToDuration(iso = '') {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || [];
  const [h, mi, s] = [m[1] || 0, m[2] || 0, m[3] || 0].map(Number);
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(mi)}:${p(s)}` : `${mi}:${p(s)}`;
}

// Accepts a raw video ID or any YouTube link (watch, youtu.be, live, shorts, embed)
function extractVideoId(input = '') {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.hostname === 'youtu.be') return u.pathname.slice(1, 12) || null;
    if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      if (u.searchParams.get('v')) return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(?:live|shorts|embed|v)\/([\w-]{11})/);
      if (m) return m[1];
    }
  } catch (e) {}
  return null;
}

module.exports = { guard, ok, fail, isoToDuration, extractVideoId };
