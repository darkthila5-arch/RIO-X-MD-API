const { guard, ok, fail } = require('../_lib');

// Uses the official Instagram Graph API "business_discovery".
// Works only for public Business / Creator accounts.
// Needs META_TOKEN and IG_USER_ID (your own IG Business account ID) in env.
module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const username = (req.query.username || '').trim().replace(/^@/, '');
  if (!username) return fail(res, 400, 'Missing query: ?username=');
  const { META_TOKEN, IG_USER_ID } = process.env;
  if (!META_TOKEN || !IG_USER_ID) return fail(res, 500, 'META_TOKEN / IG_USER_ID is not set on the server');
  try {
    const fields = `business_discovery.username(${username}){username,name,biography,followers_count,follows_count,profile_picture_url}`;
    const url = `https://graph.facebook.com/v19.0/${IG_USER_ID}?fields=${encodeURIComponent(fields)}&access_token=${META_TOKEN}`;
    const r = await fetch(url);
    const d = await r.json();
    if (!r.ok) return fail(res, 404, 'Profile not found, or not a public Business/Creator account');
    const p = d.business_discovery;
    ok(res, [{
      username: p.username,
      fullName: p.name || null,
      bio: p.biography || '',
      followers: p.followers_count,
      following: p.follows_count,
      profilePic: p.profile_picture_url || null,
      isVerified: null, // not exposed by the official API
    }]);
  } catch (e) { fail(res, 500, 'Request failed'); }
};
