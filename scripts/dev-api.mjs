// Local API server for development and tests. Runs the real Worker API handler on Bun
// with a D1-compatible adapter over bun:sqlite, so the same SQL and routes are exercised.
// Run: bun scripts/dev-api.mjs [port] [dbFile]
import { Database } from 'bun:sqlite';
import { handleApi } from '../src/server/api.mjs';

export function makeD1(sqlite) {
  return {
    async batch(statements) {
      const out = [];
      for (const stmt of statements) out.push(typeof stmt?.run === 'function' ? await stmt.run() : stmt);
      return out;
    },
    prepare(sql) {
      // Prepare lazily at execution time, like D1. This lets a batch create a table and then
      // insert into or index it in the same batch.
      const make = (args) => ({
        bind(...params) {
          return make(params);
        },
        async all() {
          const results = sqlite.query(sql).all(...args.map(norm));
          return { results, success: true, meta: {} };
        },
        async first(col) {
          const row = sqlite.query(sql).get(...args.map(norm));
          if (row === undefined || row === null) return null;
          return col ? row[col] : row;
        },
        async run() {
          const info = sqlite.query(sql).run(...args.map(norm));
          return { success: true, meta: { changes: info?.changes ?? 0 } };
        },
      });
      return make([]);
    },
  };
}
function norm(v) {
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === undefined) return null;
  return v;
}

export function createEnv(dbFile = ':memory:') {
  const sqlite = new Database(dbFile);
  sqlite.exec('PRAGMA foreign_keys = ON;');
  return {
    DB: makeD1(sqlite), sqlite, PRO_MONTHLY_INR: undefined, PRO_YEARLY_INR: undefined,
    // Local owner dashboard testing: start the dev API with OWNER_EMAIL=you@example.com.
    OWNER_EMAIL: process.env.OWNER_EMAIL, OWNER_EMAILS: process.env.OWNER_EMAILS,
  };
}

if (import.meta.main) {
  const port = Number(process.argv[2] ?? 8787);
  const dbFile = process.argv[3] ?? './.dev-strive.db';
  const env = createEnv(dbFile);
  const server = Bun.serve({
    port,
    hostname: '127.0.0.1',
    async fetch(request) {
      const res = await handleApi(request, env);
      if (res) return res;
      return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'content-type': 'application/json' } });
    },
  });
  console.log(`STRIVE API listening on http://127.0.0.1:${server.port} (db: ${dbFile})`);
}
