const { guard, ok, fail, extractVideoId } = require('../_lib');

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const q = (req.query.q || '').trim();
  if (!q) return fail(res, 400, 'Missing query: ?q=');
  const key = process.env.YT_API_KEY;
  if (!key) return fail(res, 500, 'YT_API_KEY is not set on the server');
  try {
    // If the query is a YouTube link, return that exact video
    const vid = /^https?:\/\//i.test(q) ? extractVideoId(q) : null;
    if (vid) {
      const r0 = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${vid}&key=${key}`);
      const d0 = await r0.json();
      if (!r0.ok) return fail(res, r0.status, d0.error?.message || 'YouTube API error');
      if (!d0.items?.length) return fail(res, 404, 'Video not found (private, deleted or unavailable)');
      return ok(res, (d0.items || []).map(i => ({
        title: i.snippet.title,
        channel: i.snippet.channelTitle,
        thumbnail: i.snippet.thumbnails?.high?.url || i.snippet.thumbnails?.default?.url,
        videoId: i.id,
        videoUrl: `https://www.youtube.com/watch?v=${i.id}`,
        publishedAt: i.snippet.publishedAt,
      })));
    }
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=10&q=${encodeURIComponent(q)}&key=${key}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) return fail(res, r.status, d.error?.message || 'YouTube API error');
    ok(res, (d.items || []).map(i => ({
      title: i.snippet.title,
      channel: i.snippet.channelTitle,
      thumbnail: i.snippet.thumbnails?.high?.url || i.snippet.thumbnails?.default?.url,
      videoId: i.id.videoId,
      videoUrl: `https://www.youtube.com/watch?v=${i.id.videoId}`,
      publishedAt: i.snippet.publishedAt,
    })));
  } catch (e) { fail(res, 500, 'Request failed'); }
};
