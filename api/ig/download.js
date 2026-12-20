const { guard, ok, fail } = require('../_lib');

// business_discovery (ig/profile.js) only ever returns profile stats for your
// own linked Business/Creator account's followers — Meta has no official API
// that returns media files for an arbitrary public post. This scrapes
// Instagram's own public embed page instead, which is the lightest surface
// that still renders a <video> tag for some public posts/reels.
//
// This is the least reliable of the three download endpoints:
//  - Instagram increasingly requires a logged-in session to serve video at
//    all, even on the embed page, and will often return a page with no
//    video_url instead of an error.
//  - The field name matched below (video_url) has stayed stable longer than
//    the surrounding JSON structure, which is why this matches on the field
//    itself rather than a named container — but Instagram has moved this
//    before and can again.
// Not verified against a live Instagram response in this environment (no
// network access to instagram.com here). Treat a 502 from this endpoint as
// "likely needs a logged-in session now", not "code bug", until checked
// against a fresh embed page.
const POST_RE = /^https?:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/([\w-]+)/i;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const link = (req.query.url || '').trim();
  const m = link.match(POST_RE);
  if (!m) return fail(res, 400, 'Send a public Instagram post/reel link: ?url=');
  const [, , kind, shortcode] = m;

  const embedUrl = `https://www.instagram.com/${kind}/${shortcode}/embed/captioned/`;
  try {
    const r = await fetch(embedUrl, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    const html = await r.text();

    const videoMatch = html.match(/"video_url":"([^"]+)"/);
    const captionMatch = html.match(/"caption":"([^"]*)"/);
    const ownerMatch = html.match(/"owner_username":"([^"]+)"/) || html.match(/"username":"([^"]+)"/);

    if (!videoMatch) {
      return fail(res, 502, 'No video found at this link — it may be a photo post, a private account, or Instagram is requiring a login to serve this one');
    }

    const downloadUrl = videoMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');

    ok(res, [{
      shortcode,
      postUrl: `https://www.instagram.com/${kind}/${shortcode}/`,
      author: ownerMatch ? ownerMatch[1] : null,
      caption: captionMatch ? captionMatch[1] : null,
      downloadUrl,
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
