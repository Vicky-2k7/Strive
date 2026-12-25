// STRIVE database schema and migration runner (Cloudflare D1 / SQLite).
// Every statement is idempotent (CREATE TABLE IF NOT EXISTS), so the schema can be
// applied on the first request of a new deployment without manual migration tooling.
// schema_migrations records each applied version for future ALTER-based migrations.

export const MIGRATIONS = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE,
        username TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        pass_hash TEXT,
        pass_salt TEXT,
        recovery_hash TEXT,
        is_guest INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS settings (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS muscles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        common TEXT NOT NULL,
        region TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS exercises (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        pattern TEXT NOT NULL,
        difficulty INTEGER NOT NULL,
        equipment TEXT NOT NULL,
        location TEXT NOT NULL,
        primary_muscles TEXT NOT NULL,
        secondary_muscles TEXT NOT NULL,
        stabilizers TEXT NOT NULL,
        sets_reps TEXT,
        rest TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS exercise_muscles (
        exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
        muscle_id TEXT NOT NULL,
        role TEXT NOT NULL,
        PRIMARY KEY (exercise_id, muscle_id, role)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_exercise_muscles_muscle ON exercise_muscles(muscle_id)`,
      `CREATE TABLE IF NOT EXISTS programs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS workout_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        program_day_id TEXT,
        name TEXT NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        duration_min REAL,
        notes TEXT,
        session_rpe REAL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_user_date ON workout_sessions(user_id, started_at)`,
      `CREATE TABLE IF NOT EXISTS session_exercises (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
        exercise_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        status TEXT NOT NULL,
        skip_reason TEXT,
        replaced_from TEXT,
        note TEXT
      )`,
      `CREATE INDEX IF NOT EXISTS idx_session_exercises_session ON session_exercises(session_id)`,
      `CREATE TABLE IF NOT EXISTS exercise_sets (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
        session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        exercise_id TEXT NOT NULL,
        set_index INTEGER NOT NULL,
        weight_kg REAL NOT NULL DEFAULT 0,
        reps INTEGER NOT NULL DEFAULT 0,
        rpe REAL,
        done INTEGER NOT NULL DEFAULT 0,
        performed_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sets_user_exercise ON exercise_sets(user_id, exercise_id)` ,
      `CREATE INDEX IF NOT EXISTS idx_sets_session ON exercise_sets(session_id)`,
      `CREATE TABLE IF NOT EXISTS personal_records (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        exercise_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        value REAL NOT NULL,
        weight_kg REAL,
        reps INTEGER,
        session_id TEXT,
        achieved_at TEXT NOT NULL,
        PRIMARY KEY (user_id, exercise_id, kind)
      )`,
      `CREATE TABLE IF NOT EXISTS body_weight_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        weight_kg REAL NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, date)
      )`,
      `CREATE TABLE IF NOT EXISTS body_measurements (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, date)
      )`,
      `CREATE TABLE IF NOT EXISTS progress_photos (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        label TEXT,
        mime TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS nutrition_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        meal TEXT NOT NULL,
        food_id TEXT,
        name TEXT NOT NULL,
        qty REAL NOT NULL DEFAULT 1,
        calories REAL NOT NULL,
        protein_g REAL NOT NULL,
        carbs_g REAL NOT NULL,
        fat_g REAL NOT NULL,
        cost_inr REAL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_nutrition_user_date ON nutrition_logs(user_id, date)`,
      `CREATE TABLE IF NOT EXISTS recovery_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        sleep_hours REAL,
        sleep_quality INTEGER,
        soreness INTEGER,
        fatigue INTEGER,
        notes TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, date)
      )`,
      `CREATE TABLE IF NOT EXISTS foods (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        unit TEXT NOT NULL,
        protein_g REAL NOT NULL,
        carbs_g REAL NOT NULL,
        fat_g REAL NOT NULL,
        calories REAL NOT NULL,
        price_inr REAL NOT NULL,
        veg INTEGER NOT NULL DEFAULT 1,
        tags TEXT NOT NULL DEFAULT '[]'
      )`,
      `CREATE TABLE IF NOT EXISTS friendships (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        other_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, other_id)
      )`,
      `CREATE TABLE IF NOT EXISTS invite_links (
        code TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS user_reports (
        id TEXT PRIMARY KEY,
        reporter_id TEXT NOT NULL,
        reported_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS social_activity (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        text TEXT NOT NULL,
        ref_id TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_activity_user ON social_activity(user_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS challenges (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        description TEXT,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        rules TEXT NOT NULL DEFAULT '{}',
        is_private INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS challenge_participants (
        challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        joined_at TEXT NOT NULL,
        PRIMARY KEY (challenge_id, user_id)
      )`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        read_at TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at)`,
      `CREATE TABLE IF NOT EXISTS entitlements (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        plan TEXT NOT NULL DEFAULT 'free',
        source TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        current_period_end TEXT,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS subscription_events (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        provider TEXT,
        provider_ref TEXT,
        event TEXT NOT NULL,
        amount_inr REAL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL,
        count INTEGER NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS app_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`,
    ],
  },
];

const schemaReady = new WeakMap();

async function run(env) {
  const db = env.DB;
  if (!db) throw new Error('Database binding DB is not configured.');
  await db.prepare('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)').run();
  const applied = await db.prepare('SELECT version FROM schema_migrations').all();
  const have = new Set((applied.results ?? []).map((r) => Number(r.version)));
  for (const migration of MIGRATIONS) {
    if (have.has(migration.version)) continue;
    for (const sql of migration.statements) await db.prepare(sql).run();
    await db.prepare('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)').bind(migration.version, new Date().toISOString()).run();
  }
  // Seed reference data (idempotent: INSERT OR REPLACE keeps reference rows current).
  const seeded = await db.prepare("SELECT value FROM app_config WHERE key = 'seed_version'").first();
  const { SEED_VERSION, MUSCLES, EXERCISES, EXERCISE_MUSCLES, FOODS } = await import('./seed.mjs');
  if (!seeded || Number(seeded.value) < SEED_VERSION) {
    for (const m of MUSCLES) {
      await db.prepare('INSERT OR REPLACE INTO muscles (id, name, common, region) VALUES (?, ?, ?, ?)').bind(m.id, m.name, m.common, m.region).run();
    }
    for (const e of EXERCISES) {
      await db.prepare('INSERT OR REPLACE INTO exercises (id, name, category, pattern, difficulty, equipment, location, primary_muscles, secondary_muscles, stabilizers, sets_reps, rest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(e.id, e.name, e.category, e.pattern, e.difficulty, JSON.stringify(e.equipment), JSON.stringify(e.location), JSON.stringify(e.primary), JSON.stringify(e.secondary), JSON.stringify(e.stabilizers ?? []), e.setsReps ?? '', e.rest ?? '').run();
    }
    if (seeded) await db.prepare('DELETE FROM exercise_muscles').run();
    for (const row of EXERCISE_MUSCLES) {
      await db.prepare('INSERT OR IGNORE INTO exercise_muscles (exercise_id, muscle_id, role) VALUES (?, ?, ?)').bind(row.e, row.m, row.r).run();
    }
    for (const f of FOODS) {
      await db.prepare('INSERT OR REPLACE INTO foods (id, name, category, unit, protein_g, carbs_g, fat_g, calories, price_inr, veg, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(f.id, f.name, f.category, f.unit, f.proteinG, f.carbsG, f.fatG, f.calories, f.priceInr, f.veg ? 1 : 0, JSON.stringify(f.tags ?? [])).run();
    }
    await db.prepare("INSERT INTO app_config (key, value) VALUES ('seed_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(SEED_VERSION)).run();
  }
}

export async function ensureSchema(env) {
  // Cache per DB binding so several databases in one process (for example tests) each get their own schema.
  const key = env?.DB ?? env;
  let ready = schemaReady.get(key);
  if (!ready) {
    ready = run(env).catch((err) => {
      schemaReady.delete(key);
      throw err;
    });
    schemaReady.set(key, ready);
  }
  return ready;
}
