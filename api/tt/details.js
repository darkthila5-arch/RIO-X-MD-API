const { guard, ok, fail } = require('../_lib');

// Uses TikTok's official oEmbed endpoint. No key needed.
// Works for public videos. Returns title, author, thumbnail and embed code.
const HOST = /^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/i;

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const link = (req.query.url || '').trim();
  let u = null;
  try { u = new URL(link); } catch (e) {}
  if (!u || !HOST.test(u.hostname)) return fail(res, 400, 'Send a public TikTok video link: ?url=');
  try {
    const r = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(link));
    const d = await r.json();
    if (!r.ok || d.code) return fail(res, 404, d.message || 'Video not found or not public');
    ok(res, [{
      videoId: d.embed_product_id || null,
      title: d.title,
      author: d.author_name,
      authorUrl: d.author_url,
      thumbnail: d.thumbnail_url,
      thumbnailWidth: d.thumbnail_width,
      thumbnailHeight: d.thumbnail_height,
      embedHtml: d.html,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
