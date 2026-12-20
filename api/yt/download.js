const { guard, ok, fail, extractVideoId } = require('../_lib');
const ytdl = require('@distube/ytdl-core');

// Unlike the other yt/* endpoints, there is no official API for downloading a
// YouTube video — the YouTube Data API never exposes stream URLs. This uses
// ytdl-core, which reads YouTube's own player response and deciphers the
// signature the same way the web player does. Two consequences of that:
//   1. The returned URLs are signed by YouTube per-request and expire
//      (observed ~6h); don't cache them, fetch right away.
//   2. YouTube changes the player internals periodically, which breaks every
//      tool in this category (yt-dlp included) until it's updated. If this
//      endpoint starts throwing, `npm update @distube/ytdl-core` first.
// Pinned to the 4.x line (getInfo/filterFormats API) rather than 5.x, which
// rewrote everything around a PO-token flow. 4.x is simpler but more likely to
// hit YouTube's "Sign in to confirm you're not a bot" wall on some videos —
// a real, current limitation of this whole approach, not something this code
// can route around.
module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const id = extractVideoId(req.query.id || '');
  if (!id) return fail(res, 400, 'Send a video ID or a YouTube link: ?id=');

  const url = `https://www.youtube.com/watch?v=${id}`;
  let info;
  try {
    info = await ytdl.getInfo(url);
  } catch (e) {
    return fail(res, 502, 'Could not read this video (private, age-restricted, region-locked, or YouTube changed something on their end): ' + e.message);
  }

  const { videoDetails, formats } = info;
  if (videoDetails.isLiveContent) return fail(res, 400, 'Live streams are not supported');

  // Progressive formats carry both video and audio in one file (no client-side
  // muxing needed) but YouTube caps these around 720p. Adaptive video-only
  // formats go higher but need pairing with an audio-only track yourself.
  const progressive = ytdl.filterFormats(formats, 'videoandaudio')
    .sort((a, b) => (parseInt(b.qualityLabel) || 0) - (parseInt(a.qualityLabel) || 0));
  const audioOnly = ytdl.filterFormats(formats, 'audioonly')
    .sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));

  if (!progressive.length && !audioOnly.length) return fail(res, 502, 'No downloadable formats found for this video');

  ok(res, [{
    videoId: id,
    title: videoDetails.title,
    lengthSeconds: Number(videoDetails.lengthSeconds || 0),
    thumbnail: videoDetails.thumbnails?.at(-1)?.url || null,
    video: progressive.map(f => ({
      quality: f.qualityLabel,
      container: f.container,
      mimeType: f.mimeType,
      filesizeBytes: f.contentLength ? Number(f.contentLength) : null,
      url: f.url,
    })),
    audio: audioOnly.map(f => ({
      bitrateKbps: f.audioBitrate,
      container: f.container,
      mimeType: f.mimeType,
      filesizeBytes: f.contentLength ? Number(f.contentLength) : null,
      url: f.url,
    })),
  }]);
};
