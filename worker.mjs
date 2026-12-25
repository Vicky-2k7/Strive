// STRIVE Cloudflare Worker: JSON API (D1 backed) plus static site assets.
import { handleApi } from './src/server/api.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        const api = await handleApi(request, env);
        if (api) return api;
      } catch (err) {
        return new Response(JSON.stringify({ error: 'Server error.', detail: String(err?.message ?? err).slice(0, 200) }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        });
      }
    }
    const res = await env.ASSETS.fetch(request);
    const looksLikeFile = /\.[a-z0-9]+$/i.test(url.pathname);
    if (res.status === 404 && request.method === 'GET' && !looksLikeFile) {
      return env.ASSETS.fetch(new Request(new URL('/', url), request));
    }
    return res;
  },
};
