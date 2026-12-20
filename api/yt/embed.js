const { guard, ok, fail, extractVideoId } = require('../_lib');

// No YouTube API call needed: builds embed and thumbnail links from the video ID
module.exports = async (req, res) => {
  if (!guard(req, res)) return;
  const id = extractVideoId(req.query.id || '');
  if (!id) return fail(res, 400, 'Send a video ID or a YouTube link: ?id=');
  const embedUrl = `https://www.youtube.com/embed/${id}`;
  ok(res, [{
    videoId: id,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
    shortUrl: `https://youtu.be/${id}`,
    embedUrl,
    iframe: `<iframe width="560" height="315" src="${embedUrl}" title="YouTube video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`,
    thumbnails: {
      default: `https://i.ytimg.com/vi/${id}/default.jpg`,
      medium: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      high: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      maxres: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
    },
  }]);
};
