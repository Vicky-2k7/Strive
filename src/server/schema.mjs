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
  {
    version: 2,
    statements: [
      // Owner role for the owner-only administrative dashboard. Existing rows default to a normal user.
      `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`,
      // Feature usage counters for the owner dashboard.
      `CREATE TABLE IF NOT EXISTS usage_events (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        feature TEXT NOT NULL,
        meta TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_usage_feature_date ON usage_events(feature, created_at)`,
      // Estimated AI/assistant operating cost per request.
      `CREATE TABLE IF NOT EXISTS ai_usage (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        feature TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 1,
        cost_inr REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX IF NOT EXISTS idx_ai_usage_date ON ai_usage(created_at)`,
      // User feedback and public contact messages.
      `CREATE TABLE IF NOT EXISTS feedback (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT,
        contact TEXT,
        category TEXT NOT NULL,
        message TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new',
        created_at TEXT NOT NULL
      )`,
      // Promotional access codes managed by the owner.
      `CREATE TABLE IF NOT EXISTS promo_codes (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        plan TEXT NOT NULL DEFAULT 'pro',
        days INTEGER NOT NULL DEFAULT 30,
        max_uses INTEGER NOT NULL DEFAULT 100,
        uses INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      )`,
    ],
  },
  {
    version: 3,
    statements: [
      // Food composition database (USDA FoodData Central + curated Indian/supplement estimates).
      `CREATE TABLE IF NOT EXISTS food_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        brand TEXT,
        veg INTEGER NOT NULL DEFAULT 1,
        vegan INTEGER NOT NULL DEFAULT 0,
        egg INTEGER NOT NULL DEFAULT 0,
        servings TEXT NOT NULL DEFAULT '[]',
        kcal REAL NOT NULL DEFAULT 0,
        protein_g REAL NOT NULL DEFAULT 0,
        carbs_g REAL NOT NULL DEFAULT 0,
        fat_g REAL NOT NULL DEFAULT 0,
        fiber_g REAL,
        sugar_g REAL,
        sat_fat_g REAL,
        sodium_mg REAL,
        price_per_100g REAL NOT NULL DEFAULT 0,
        tags TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT ''
      )`,
      `CREATE INDEX IF NOT EXISTS idx_food_items_name ON food_items(name)`,
      `CREATE INDEX IF NOT EXISTS idx_food_items_category ON food_items(category)`,
      // Richer food diary entries. Each logged row freezes its nutrient snapshot so later database updates
      // never change historical nutrition records.
      `ALTER TABLE nutrition_logs ADD COLUMN serving_label TEXT`,
      `ALTER TABLE nutrition_logs ADD COLUMN serving_qty REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN grams REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN fiber_g REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN sugar_g REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN sat_fat_g REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN sodium_mg REAL`,
      `ALTER TABLE nutrition_logs ADD COLUMN entry_source TEXT`,
      `ALTER TABLE nutrition_logs ADD COLUMN manual INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE nutrition_logs ADD COLUMN macros_known INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE nutrition_logs ADD COLUMN meal_time TEXT`,
      `ALTER TABLE nutrition_logs ADD COLUMN note TEXT`,
      `CREATE TABLE IF NOT EXISTS custom_foods (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        brand TEXT,
        category TEXT NOT NULL DEFAULT 'custom',
        serving_label TEXT NOT NULL DEFAULT 'serving',
        serving_grams REAL NOT NULL DEFAULT 100,
        kcal REAL NOT NULL DEFAULT 0,
        protein_g REAL NOT NULL DEFAULT 0,
        carbs_g REAL NOT NULL DEFAULT 0,
        fat_g REAL NOT NULL DEFAULT 0,
        fiber_g REAL,
        sugar_g REAL,
        sat_fat_g REAL,
        sodium_mg REAL,
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS recipes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        servings REAL NOT NULL DEFAULT 1,
        ingredients TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS saved_meals (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        meal TEXT NOT NULL DEFAULT 'breakfast',
        items TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS nutrition_targets (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE IF NOT EXISTS food_favorites (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        food_key TEXT NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, food_key)
      )`,
      `CREATE TABLE IF NOT EXISTS meal_plans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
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
  // D1 charges one network round trip per prepared statement. Sending statements one by one
  // (hundreds of seed rows) can exceed the request time limit, so use one batch per migration
  // and chunked batches for seed data.
  const runBatch = async (statements) => {
    if (typeof db.batch === 'function') {
      await db.batch(statements);
      return true;
    }
    for (const stmt of statements) await stmt.run();
    return false;
  };
  for (const migration of MIGRATIONS) {
    if (have.has(migration.version)) continue;
    const marker = () => db.prepare('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)').bind(migration.version, new Date().toISOString());
    const stmts = [...migration.statements.map((sql) => db.prepare(sql)), marker()];
    try {
      await runBatch(stmts);
    } catch {
      // A prior partial run may have added an additive column already; apply what is missing and record the version.
      for (const sql of migration.statements) {
        try { await db.prepare(sql).run(); } catch (err) { if (!/duplicate column name/i.test(String(err?.message ?? err))) throw err; }
      }
      await marker().run();
    }
  }
  // Seed reference data (idempotent: INSERT OR REPLACE keeps reference rows current).
  const seeded = await db.prepare("SELECT value FROM app_config WHERE key = 'seed_version'").first();
  const { SEED_VERSION, MUSCLES, EXERCISES, EXERCISE_MUSCLES, FOODS } = await import('./seed.mjs');
  if (!seeded || Number(seeded.value) < SEED_VERSION) {
    const seedStmts = [];
    if (seeded) seedStmts.push(db.prepare('DELETE FROM exercise_muscles'));
    for (const m of MUSCLES) {
      seedStmts.push(db.prepare('INSERT OR REPLACE INTO muscles (id, name, common, region) VALUES (?, ?, ?, ?)').bind(m.id, m.name, m.common, m.region));
    }
    for (const e of EXERCISES) {
      seedStmts.push(db.prepare('INSERT OR REPLACE INTO exercises (id, name, category, pattern, difficulty, equipment, location, primary_muscles, secondary_muscles, stabilizers, sets_reps, rest) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(e.id, e.name, e.category, e.pattern, e.difficulty, JSON.stringify(e.equipment), JSON.stringify(e.location), JSON.stringify(e.primary), JSON.stringify(e.secondary), JSON.stringify(e.stabilizers ?? []), e.setsReps ?? '', e.rest ?? ''));
    }
    for (const row of EXERCISE_MUSCLES) {
      seedStmts.push(db.prepare('INSERT OR IGNORE INTO exercise_muscles (exercise_id, muscle_id, role) VALUES (?, ?, ?)').bind(row.e, row.m, row.r));
    }
    for (const f of FOODS) {
      seedStmts.push(db.prepare('INSERT OR REPLACE INTO foods (id, name, category, unit, protein_g, carbs_g, fat_g, calories, price_inr, veg, tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(f.id, f.name, f.category, f.unit, f.proteinG, f.carbsG, f.fatG, f.calories, f.priceInr, f.veg ? 1 : 0, JSON.stringify(f.tags ?? [])));
    }
    seedStmts.push(db.prepare("INSERT INTO app_config (key, value) VALUES ('seed_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(SEED_VERSION)));
    const CHUNK = 150;
    for (let i = 0; i < seedStmts.length; i += CHUNK) await runBatch(seedStmts.slice(i, i + CHUNK));
  }
  // Seed the food composition database. Versioned separately so a food data update does not re-seed workouts.
  const FOOD_DB_VERSION = '2';
  const foodSeeded = await db.prepare("SELECT value FROM app_config WHERE key = 'food_db_version'").first();
  if (!foodSeeded || Number(foodSeeded.value) < Number(FOOD_DB_VERSION)) {
    const { FOOD_DB } = await import('./foods.mjs');
    const stmts = [db.prepare('DELETE FROM food_items')];
    for (const f of FOOD_DB) {
      stmts.push(db.prepare('INSERT OR REPLACE INTO food_items (id, name, category, brand, veg, vegan, egg, servings, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g, sodium_mg, price_per_100g, tags, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(f.id, f.name, f.category, f.brand ?? null, f.veg ? 1 : 0, f.vegan ? 1 : 0, f.egg ? 1 : 0, JSON.stringify(f.servings ?? []), f.per100.kcal, f.per100.proteinG, f.per100.carbsG, f.per100.fatG, f.per100.fiberG ?? null, f.per100.sugarG ?? null, f.per100.satFatG ?? null, f.per100.sodiumMg ?? null, f.pricePer100g ?? 0, JSON.stringify(f.tags ?? []), f.source ?? ''));
    }
    stmts.push(db.prepare("INSERT INTO app_config (key, value) VALUES ('food_db_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(FOOD_DB_VERSION));
    const CHUNK = 120;
    for (let i = 0; i < stmts.length; i += CHUNK) await runBatch(stmts.slice(i, i + CHUNK));
  }
  // Default launch configuration: Open Access Mode, no monetization, no ads.
  // INSERT OR IGNORE keeps every change made from the owner dashboard.
  const defaults = [
    ['access_mode', 'open'],
    ['monetization_enabled', '0'],
    ['ads_enabled', '0'],
    ['trial_days', '0'],
    ['feature_tiers', '{}'],
    ['announcement', ''],
    ['testing_simulation', '{}'],
  ];
  for (const [key, value] of defaults) {
    await db.prepare('INSERT OR IGNORE INTO app_config (key, value) VALUES (?, ?)').bind(key, value).run();
  }
}

export async function ensureSchema(env) {
  // Cache a boolean per DB binding, never an in-flight promise: Cloudflare Workers forbids
  // awaiting a promise that was created by a different request. Each isolate runs the
  // idempotent migrations once; concurrent cold-start requests are safe because every
  // statement is IF NOT EXISTS or tolerates an existing column.
  const key = env?.DB ?? env;
  if (schemaReady.get(key) === true) return;
  try {
    await run(env);
    schemaReady.set(key, true);
  } catch (err) {
    schemaReady.delete(key);
    throw err;
  }
}
