// Static asset worker for the STRIVE single-page app.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const res = await env.ASSETS.fetch(request);
    const looksLikeFile = /\.[a-z0-9]+$/i.test(url.pathname);
    if (res.status === 404 && request.method === 'GET' && !looksLikeFile) {
      return env.ASSETS.fetch(new Request(new URL('/', url), request));
    }
    return res;
  },
};
