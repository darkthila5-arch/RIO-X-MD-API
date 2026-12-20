const { guard, ok, fail } = require('../_lib');

// Uses TikTok's official oEmbed endpoint. No key needed. Works for public videos.
// Short links (vt.tiktok.com / vm.tiktok.com) are resolved to the full link first.
const HOST = /^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/i;

async function resolveLink(link, u) {
  if (!/^(vm|vt)\./i.test(u.hostname)) return link;
  try {
    const r = await fetch(link, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
    });
    const f = new URL(r.url);
    if (HOST.test(f.hostname)) return f.origin + f.pathname; // drops tracking params
  } catch (e) {}
  return link;
}

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const link = (req.query.url || '').trim();
  let u = null;
  try { u = new URL(link); } catch (e) {}
  if (!u || !HOST.test(u.hostname)) return fail(res, 400, 'Send a public TikTok video link: ?url=');
  try {
    const full = await resolveLink(link, u);
    const r = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(full));
    const d = await r.json();
    if (!r.ok || d.code) return fail(res, 404, d.message || 'Video not found or not public');
    // The full link looks like /@username/video/1234567890
    const m = full.match(/\/@([\w.]+)\/video\/(\d+)/);
    ok(res, [{
      videoId: d.embed_product_id || (m && m[2]) || null,
      videoUrl: m ? `https://www.tiktok.com/@${m[1]}/video/${m[2]}` : full,
      title: d.title || null,
      author: d.author_name || (m && m[1]) || null,
      authorUrl: d.author_url || (m && `https://www.tiktok.com/@${m[1]}`) || null,
      thumbnail: d.thumbnail_url || null,
      thumbnailWidth: d.thumbnail_width || null,
      thumbnailHeight: d.thumbnail_height || null,
      embedHtml: d.html || null,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
