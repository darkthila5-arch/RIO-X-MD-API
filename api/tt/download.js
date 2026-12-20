const { guard, ok, fail } = require('../_lib');

// TikTok's oEmbed (used by tt/details.js) never returns a video file URL.
// There is no official download API, so this scrapes the JSON TikTok embeds
// in its own video page (the same data the web player reads from) and pulls
// the playAddr out of it.
//
// Two honest limitations, not worked around here:
//  - playAddr is the URL TikTok serves its own web player, which carries the
//    TikTok watermark. Getting the no-watermark file requires a second,
//    signed request to TikTok's internal API (the X-Gnarly/X-Bogus signing
//    TikTok's JS does client-side) — that's a separate, larger reverse-
//    engineering job and isn't implemented here.
//  - TikTok frequently serves a captcha/interstitial page instead of real
//    video data to requests from datacenter IPs, which is exactly what Vercel
//    serverless functions run on. This can work locally and fail in
//    production for that reason alone; it's not a bug in this file.
// Not verified against a live TikTok response in this environment (no network
// access to tiktok.com here) — if the regex below stops matching, TikTok has
// changed the shape of __UNIVERSAL_DATA_FOR_REHYDRATION__ and the path
// data.__DEFAULT_SCOPE__['webapp.video-detail'] needs re-checking against a
// fresh page source.
const HOST = /^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/i;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

async function resolveLink(link, u) {
  if (!/^(vm|vt)\./i.test(u.hostname)) return link;
  try {
    const r = await fetch(link, {
      redirect: 'follow',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(6000),
    });
    const f = new URL(r.url);
    if (HOST.test(f.hostname)) return f.origin + f.pathname;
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
    const r = await fetch(full, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(8000),
    });
    const html = await r.text();

    const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.+?)<\/script>/s);
    if (!m) return fail(res, 502, 'Could not find video data in the page (TikTok may be serving a captcha to this server, or changed its page format)');

    let data;
    try { data = JSON.parse(m[1]); } catch (e) { return fail(res, 502, 'Could not parse the video data TikTok returned'); }

    const item = data?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
    if (!item) return fail(res, 404, 'Video not found, private, or removed');

    const video = item.video || {};
    const playAddr = Array.isArray(video.playAddr) ? video.playAddr[0] : video.playAddr;
    if (!playAddr) return fail(res, 502, 'TikTok returned the post but no playable video URL');

    ok(res, [{
      videoId: item.id || null,
      videoUrl: full,
      title: item.desc || null,
      author: item.author?.uniqueId || null,
      authorUrl: item.author?.uniqueId ? `https://www.tiktok.com/@${item.author.uniqueId}` : null,
      cover: video.cover || video.originCover || null,
      durationSeconds: video.duration ?? null,
      watermarked: true, // this is TikTok's own playAddr — it carries the TikTok watermark
      downloadUrl: playAddr,
      stats: {
        plays: item.stats?.playCount ?? null,
        likes: item.stats?.diggCount ?? null,
        comments: item.stats?.commentCount ?? null,
        shares: item.stats?.shareCount ?? null,
      },
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
