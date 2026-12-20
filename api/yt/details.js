const { guard, ok, fail, isoToDuration, extractVideoId } = require('../_lib');

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const id = extractVideoId(req.query.id || '');
  if (!id) return fail(res, 400, 'Send a video ID or a YouTube link: ?id=');
  const key = process.env.YT_API_KEY;
  if (!key) return fail(res, 500, 'YT_API_KEY is not set on the server');
  try {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${encodeURIComponent(id)}&key=${key}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) return fail(res, r.status, d.error?.message || 'YouTube API error');
    const v = d.items?.[0];
    if (!v) return fail(res, 404, 'Video not found');
    ok(res, [{
      title: v.snippet.title,
      views: Number(v.statistics.viewCount || 0),
      likes: Number(v.statistics.likeCount || 0),
      duration: isoToDuration(v.contentDetails.duration),
      description: v.snippet.description,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
