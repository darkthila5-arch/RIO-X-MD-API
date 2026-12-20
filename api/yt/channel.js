const { guard, ok, fail } = require('../_lib');

// Accepts a channel ID (UC...), an @handle, or a channel link
function parseChannel(input = '') {
  const s = input.trim();
  if (/^UC[\w-]{22}$/.test(s)) return { id: s };
  if (/^@?[\w.-]{3,}$/.test(s) && !/^https?:/i.test(s)) return { forHandle: s.startsWith('@') ? s : '@' + s };
  try {
    const u = new URL(s);
    if (/(^|\.)youtube\.com$/.test(u.hostname)) {
      const c = u.pathname.match(/^\/channel\/(UC[\w-]{22})/);
      if (c) return { id: c[1] };
      const h = u.pathname.match(/^\/(@[\w.-]+)/);
      if (h) return { forHandle: h[1] };
    }
  } catch (e) {}
  return null;
}

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const target = parseChannel(req.query.id || '');
  if (!target) return fail(res, 400, 'Send a channel ID, an @handle or a channel link: ?id=');
  const key = process.env.YT_API_KEY;
  if (!key) return fail(res, 500, 'YT_API_KEY is not set on the server');
  try {
    const param = target.id ? `id=${target.id}` : `forHandle=${encodeURIComponent(target.forHandle)}`;
    const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&${param}&key=${key}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) return fail(res, r.status, d.error?.message || 'YouTube API error');
    const c = d.items?.[0];
    if (!c) return fail(res, 404, 'Channel not found');
    ok(res, [{
      channelId: c.id,
      title: c.snippet.title,
      handle: c.snippet.customUrl || null,
      description: c.snippet.description,
      country: c.snippet.country || null,
      thumbnail: c.snippet.thumbnails?.high?.url || c.snippet.thumbnails?.default?.url,
      subscribers: c.statistics.hiddenSubscriberCount ? null : Number(c.statistics.subscriberCount || 0),
      videos: Number(c.statistics.videoCount || 0),
      views: Number(c.statistics.viewCount || 0),
      createdAt: c.snippet.publishedAt,
      channelUrl: `https://www.youtube.com/channel/${c.id}`,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
