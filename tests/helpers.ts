// Shared helpers for API integration tests. Runs the real Worker API handler on an in-memory D1 shim.
import { createEnv } from '../scripts/dev-api.mjs';
import { handleApi } from '../src/server/api.mjs';

export function makeTestEnv() {
  return createEnv(':memory:');
}

export interface ApiResult {
  status: number;
  data: any;
  headers: Headers;
  raw?: string;
}

export function makeClient(env: any) {
  let cookie = '';
  const client = {
    get cookie() { return cookie; },
    set cookie(v: string) { cookie = v; },
    async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult> {
      const h: Record<string, string> = { ...headers };
      if (body !== undefined) h['content-type'] = 'application/json';
      if (cookie) h['cookie'] = cookie;
      const res = await handleApi(new Request(`http://127.0.0.1:8787${path}`, {
        method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined,
      }), env);
      if (!res) return { status: 0, data: null, headers: new Headers() };
      const sc = res.headers.get('set-cookie');
      if (sc) {
        const m = /strive_session=([^;]*)/.exec(sc);
        if (m) cookie = m[1] ? `strive_session=${m[1]}` : '';
      }
      const text = await res.text();
      let data: any = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* not json */ }
      return { status: res.status, data, headers: res.headers, raw: text };
    },
    get(path: string) { return client.req('GET', path); },
    post(path: string, body: unknown = {}) { return client.req('POST', path, body); },
    put(path: string, body: unknown) { return client.req('PUT', path, body); },
    del(path: string, body?: unknown) { return client.req('DELETE', path, body); },
  };
  return client;
}

let userSeq = 0;
export async function registerUser(env: any) {
  userSeq += 1;
  const n = userSeq;
  const client = makeClient(env);
  const password = `password-${n}-long`;
  const res = await client.post('/api/auth/register', {
    email: `user${n}@example.com`, password, name: `User ${n}`, username: `tester${n}`,
  });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.data)}`);
  return { client, user: res.data.user, password, recoveryCode: res.data.recoveryCode as string, id: res.data.user.id as string };
}
