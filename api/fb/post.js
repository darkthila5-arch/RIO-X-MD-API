const { guard, ok, fail } = require('../_lib');

// Uses the official Facebook oEmbed Post endpoint.
// META_TOKEN must be an app token (APP_ID|APP_SECRET) or a token with oEmbed Read access.
// oEmbed does not expose likes or the caption text.
module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const postUrl = (req.query.url || '').trim();
  if (!/^https?:\/\/(www\.|m\.|web\.)?(facebook\.com|fb\.watch)\//i.test(postUrl))
    return fail(res, 400, 'Provide a public Facebook post URL: ?url=');
  const token = process.env.META_TOKEN;
  if (!token) return fail(res, 500, 'META_TOKEN is not set on the server');
  try {
    const url = `https://graph.facebook.com/v19.0/oembed_post?url=${encodeURIComponent(postUrl)}&access_token=${token}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) return fail(res, 404, d.error?.message || 'Post not found or not public');
    ok(res, [{
      author: d.author_name,
      authorUrl: d.author_url,
      caption: null,
      likes: null,
      image: null,
      embedHtml: d.html,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
