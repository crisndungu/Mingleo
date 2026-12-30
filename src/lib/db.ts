import "server-only";
import Database from "better-sqlite3";
import { Pool, type PoolClient } from "pg";
import { mkdirSync } from "node:fs";
import path from "node:path";

export type User = {
  id: number;
  email: string;
  display_name: string;
  country: string;
  role: "member" | "companion";
  membership_active: number;
  membership_expires_at: string | Date | null;
  bio: string;
  interests: string;
  age_confirmed: number;
  is_admin?: number;
  banned_at?: string | Date | null;
  banned_reason?: string | null;
  gender?: string | null;
};

export interface DbExecutor {
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(
    sql: string,
    params?: unknown[],
  ): Promise<{ changes: number; lastInsertRowid?: number }>;
}

function sanitizePgUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    parsed.searchParams.delete("sslmode");
    return parsed.toString();
  } catch {
    return raw;
  }
}

const rawPostgresUrl =
  process.env.POSTGRES_URL ??
  process.env.POSTGRES_PRISMA_URL ??
  (process.env.DATABASE_URL?.startsWith("postgres") ? process.env.DATABASE_URL : undefined);

const postgresUrl = sanitizePgUrl(rawPostgresUrl);

export const isPostgres = Boolean(postgresUrl);

function toPgPlaceholders(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = "";
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== "\\") {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === "?" && !inSingleQuote) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

// ---------- Postgres (Supabase) ----------
let pgPool: Pool | null = null;
let pgInitPromise: Promise<void> | null = null;

function getPgPool(): Pool {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: postgresUrl,
      ssl: postgresUrl?.includes("localhost") || postgresUrl?.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
      max: 3,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      statement_timeout: 15_000,
    });
  }
  return pgPool;
}

async function ensurePgSchema(): Promise<void> {
  if (!pgInitPromise) {
    pgInitPromise = (async () => {
      const pool = getPgPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          display_name TEXT NOT NULL,
          country TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('member', 'companion')),
          bio TEXT NOT NULL DEFAULT '',
          interests TEXT NOT NULL DEFAULT '',
          age_confirmed INTEGER NOT NULL DEFAULT 0,
          membership_active INTEGER NOT NULL DEFAULT 0,
          membership_expires_at TIMESTAMPTZ,
          avatar_key TEXT,
          is_admin INTEGER NOT NULL DEFAULT 0,
          banned_at TIMESTAMPTZ,
          banned_reason TEXT,
          gender TEXT NOT NULL DEFAULT 'unspecified',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS conversations (
          id SERIAL PRIMARY KEY,
          member_id INTEGER NOT NULL REFERENCES users(id),
          companion_id INTEGER NOT NULL REFERENCES users(id),
          status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('pending_payment', 'active', 'completed')),
          member_completed INTEGER NOT NULL DEFAULT 0,
          companion_completed INTEGER NOT NULL DEFAULT 0,
          payment_reference TEXT,
          kind TEXT NOT NULL DEFAULT 'companion',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS creator_content (
          id SERIAL PRIMARY KEY,
          creator_id INTEGER NOT NULL REFERENCES users(id),
          title TEXT NOT NULL,
          preview TEXT NOT NULL DEFAULT '',
          price_kes INTEGER NOT NULL,
          storage_key TEXT NOT NULL,
          media_type TEXT NOT NULL DEFAULT 'application/octet-stream',
          is_view_once INTEGER NOT NULL DEFAULT 1,
          published INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS payments (
          reference TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL,
          purpose TEXT NOT NULL DEFAULT 'membership',
          conversation_id INTEGER REFERENCES conversations(id),
          target_user_id INTEGER REFERENCES users(id),
          content_id INTEGER REFERENCES creator_content(id),
          authorization_url TEXT,
          provider TEXT NOT NULL DEFAULT 'intasend',
          invoice_id TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS messages (
          id SERIAL PRIMARY KEY,
          conversation_id INTEGER NOT NULL REFERENCES conversations(id),
          sender_id INTEGER NOT NULL REFERENCES users(id),
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS waitlist (
          id SERIAL PRIMARY KEY,
          email TEXT NOT NULL,
          country TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(email, country)
        );

        CREATE TABLE IF NOT EXISTS onboarding_responses (
          user_id INTEGER PRIMARY KEY REFERENCES users(id),
          goal TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS creator_profiles (
          user_id INTEGER PRIMARY KEY REFERENCES users(id),
          creator_enabled INTEGER NOT NULL DEFAULT 0,
          escort_enabled INTEGER NOT NULL DEFAULT 0,
          city TEXT NOT NULL DEFAULT '',
          creator_price_kes INTEGER,
          escort_contact_ciphertext TEXT,
          verification_status TEXT NOT NULL DEFAULT 'not_started'
            CHECK(verification_status IN ('not_started', 'pending', 'verified', 'rejected')),
          verification_reference TEXT,
          verification_job_id TEXT,
          escort_payment_reference TEXT,
          profile_photo_key TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS content_unlocks (
          id SERIAL PRIMARY KEY,
          content_id INTEGER NOT NULL REFERENCES creator_content(id),
          viewer_id INTEGER NOT NULL REFERENCES users(id),
          payment_reference TEXT NOT NULL UNIQUE REFERENCES payments(reference),
          viewed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(content_id, viewer_id)
        );

        CREATE TABLE IF NOT EXISTS escort_unlocks (
          id SERIAL PRIMARY KEY,
          escort_id INTEGER NOT NULL REFERENCES users(id),
          viewer_id INTEGER NOT NULL REFERENCES users(id),
          payment_reference TEXT NOT NULL UNIQUE REFERENCES payments(reference),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(escort_id, viewer_id)
        );

        CREATE TABLE IF NOT EXISTS verification_attempts (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          reference TEXT NOT NULL UNIQUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS verification_attempts_user_time
          ON verification_attempts(user_id, created_at);

        CREATE TABLE IF NOT EXISTS reports (
          id SERIAL PRIMARY KEY,
          reporter_id INTEGER NOT NULL REFERENCES users(id),
          reported_user_id INTEGER NOT NULL REFERENCES users(id),
          conversation_id INTEGER REFERENCES conversations(id),
          reason TEXT NOT NULL,
          details TEXT NOT NULL DEFAULT '',
          evidence_key TEXT,
          status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'reviewed', 'dismissed', 'action_taken')),
          admin_note TEXT NOT NULL DEFAULT '',
          reviewed_by INTEGER REFERENCES users(id),
          reviewed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS reports_status_created ON reports(status, created_at DESC);

        CREATE TABLE IF NOT EXISTS rate_limits (
          bucket TEXT NOT NULL,
          created_at BIGINT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS rate_limits_bucket_time ON rate_limits(bucket, created_at);

        CREATE TABLE IF NOT EXISTS earnings (
          id SERIAL PRIMARY KEY,
          conversation_id INTEGER NOT NULL UNIQUE REFERENCES conversations(id),
          companion_id INTEGER NOT NULL REFERENCES users(id),
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USD',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS payout_recipients (
          user_id INTEGER PRIMARY KEY REFERENCES users(id),
          recipient_code TEXT NOT NULL,
          method TEXT NOT NULL CHECK(method IN ('mobile_money', 'nuban')),
          currency TEXT NOT NULL CHECK(currency IN ('KES', 'NGN')),
          account_ciphertext TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS payout_batches (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          reference TEXT NOT NULL UNIQUE,
          recipient_code TEXT NOT NULL,
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL CHECK(currency IN ('KES', 'NGN')),
          usd_cents INTEGER NOT NULL,
          fx_rate DOUBLE PRECISION NOT NULL,
          transfer_code TEXT,
          status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN ('processing', 'pending', 'success', 'failed', 'reversed')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS payout_items (
          payout_batch_id INTEGER NOT NULL REFERENCES payout_batches(id),
          earning_id INTEGER NOT NULL REFERENCES earnings(id),
          PRIMARY KEY (payout_batch_id, earning_id)
        );

        CREATE TABLE IF NOT EXISTS creator_earnings (
          id SERIAL PRIMARY KEY,
          content_unlock_id INTEGER NOT NULL UNIQUE REFERENCES content_unlocks(id),
          creator_id INTEGER NOT NULL REFERENCES users(id),
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL DEFAULT 'KES',
          status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS creator_payout_items (
          payout_batch_id INTEGER NOT NULL REFERENCES payout_batches(id),
          creator_earning_id INTEGER NOT NULL REFERENCES creator_earnings(id),
          PRIMARY KEY (payout_batch_id, creator_earning_id)
        );

        CREATE TABLE IF NOT EXISTS media_blobs (
          blob_key TEXT PRIMARY KEY,
          data BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS guest_payments (
          reference TEXT PRIMARY KEY,
          guest_token TEXT NOT NULL,
          email TEXT NOT NULL,
          content_id INTEGER NOT NULL REFERENCES creator_content(id),
          amount INTEGER NOT NULL,
          currency TEXT NOT NULL,
          authorization_url TEXT,
          invoice_id TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS guest_content_unlocks (
          id SERIAL PRIMARY KEY,
          content_id INTEGER NOT NULL REFERENCES creator_content(id),
          guest_token TEXT NOT NULL,
          payment_reference TEXT NOT NULL UNIQUE REFERENCES guest_payments(reference),
          viewed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(content_id, guest_token)
        );

        CREATE TABLE IF NOT EXISTS bot_messages (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          persona TEXT NOT NULL DEFAULT 'aria',
          sender_role TEXT NOT NULL CHECK(sender_role IN ('user', 'bot')),
          body TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS bot_messages_user_persona ON bot_messages(user_id, persona, id);

        CREATE TABLE IF NOT EXISTS support_messages (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id),
          category TEXT NOT NULL DEFAULT 'General Help',
          sender_role TEXT NOT NULL CHECK(sender_role IN ('user', 'admin')),
          body TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'replied', 'resolved')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS support_messages_user_idx ON support_messages(user_id, id);
      `);
      await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT 'unspecified';
        ALTER TABLE conversations ADD COLUMN IF NOT EXISTS admin_warning TEXT;
        ALTER TABLE conversations ADD COLUMN IF NOT EXISTS admin_warned_at TIMESTAMPTZ;
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id INTEGER;
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_snippet TEXT;
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS image_key TEXT;
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS image_mime TEXT;
        ALTER TABLE bot_messages ADD COLUMN IF NOT EXISTS reply_to_id INTEGER;
        ALTER TABLE bot_messages ADD COLUMN IF NOT EXISTS reply_to_snippet TEXT;
        ALTER TABLE bot_messages ADD COLUMN IF NOT EXISTS image_key TEXT;
        ALTER TABLE bot_messages ADD COLUMN IF NOT EXISTS image_mime TEXT;

        CREATE INDEX IF NOT EXISTS messages_conv_id_idx ON messages(conversation_id, id);
        CREATE INDEX IF NOT EXISTS conversations_member_idx ON conversations(member_id, status);
        CREATE INDEX IF NOT EXISTS conversations_companion_idx ON conversations(companion_id, status);
        CREATE INDEX IF NOT EXISTS creator_content_creator_idx ON creator_content(creator_id, published, id);
        CREATE INDEX IF NOT EXISTS creator_content_pub_idx ON creator_content(published, created_at DESC);
        CREATE INDEX IF NOT EXISTS payments_status_idx ON payments(status, created_at);
        CREATE INDEX IF NOT EXISTS guest_payments_status_idx ON guest_payments(status, created_at);
        CREATE INDEX IF NOT EXISTS creator_earnings_creator_idx ON creator_earnings(creator_id, status);
        CREATE INDEX IF NOT EXISTS earnings_companion_idx ON earnings(companion_id, status);
        CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status, created_at DESC);
        CREATE INDEX IF NOT EXISTS rate_limits_bucket_idx ON rate_limits(bucket, created_at);
      `);
    })().catch((err) => {
      pgInitPromise = null;
      throw err;
    });
  }
  return pgInitPromise;
}

function makePgExecutor(client: Pool | PoolClient): DbExecutor {
  return {
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows[0] as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows as T[];
    },
    async execute(sql: string, params: unknown[] = []) {
      const res = await client.query(toPgPlaceholders(sql), params);
      const firstId = (res.rows[0] as { id?: number } | undefined)?.id;
      return {
        changes: res.rowCount ?? 0,
        lastInsertRowid: firstId !== undefined ? Number(firstId) : undefined,
      };
    },
  };
}

// ---------- Local SQLite fallback ----------
let sqliteInstance: Database.Database | null = null;

function getSqlite(): Database.Database {
  if (sqliteInstance) return sqliteInstance;
  const databasePath =
    process.env.DATABASE_PATH ??
    (process.env.VERCEL ? "/tmp/mingleo.db" : path.join(process.cwd(), "data", "mingleo.db"));
  mkdirSync(path.dirname(databasePath), { recursive: true });

  const sqlite = new Database(databasePath);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      country TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('member', 'companion')),
      bio TEXT NOT NULL DEFAULT '',
      interests TEXT NOT NULL DEFAULT '',
      age_confirmed INTEGER NOT NULL DEFAULT 0,
      membership_active INTEGER NOT NULL DEFAULT 0,
      membership_expires_at TEXT,
      avatar_key TEXT,
      is_admin INTEGER NOT NULL DEFAULT 0,
      banned_at TEXT,
      banned_reason TEXT,
      gender TEXT NOT NULL DEFAULT 'unspecified',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES users(id),
      companion_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('pending_payment', 'active', 'completed')),
      member_completed INTEGER NOT NULL DEFAULT 0,
      companion_completed INTEGER NOT NULL DEFAULT 0,
      payment_reference TEXT,
      kind TEXT NOT NULL DEFAULT 'companion',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS creator_content (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      creator_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      preview TEXT NOT NULL DEFAULT '',
      price_kes INTEGER NOT NULL,
      storage_key TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      is_view_once INTEGER NOT NULL DEFAULT 1,
      published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS payments (
      reference TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT 'membership',
      conversation_id INTEGER REFERENCES conversations(id),
      target_user_id INTEGER REFERENCES users(id),
      content_id INTEGER REFERENCES creator_content(id),
      authorization_url TEXT,
      provider TEXT NOT NULL DEFAULT 'paystack',
      invoice_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      sender_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS waitlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL COLLATE NOCASE,
      country TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(email, country)
    );
    CREATE TABLE IF NOT EXISTS onboarding_responses (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      goal TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS creator_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      creator_enabled INTEGER NOT NULL DEFAULT 0,
      escort_enabled INTEGER NOT NULL DEFAULT 0,
      city TEXT NOT NULL DEFAULT '',
      creator_price_kes INTEGER,
      escort_contact_ciphertext TEXT,
      verification_status TEXT NOT NULL DEFAULT 'not_started'
        CHECK(verification_status IN ('not_started', 'pending', 'verified', 'rejected')),
      verification_reference TEXT,
      verification_job_id TEXT,
      escort_payment_reference TEXT,
      profile_photo_key TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS content_unlocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_id INTEGER NOT NULL REFERENCES creator_content(id),
      viewer_id INTEGER NOT NULL REFERENCES users(id),
      payment_reference TEXT NOT NULL UNIQUE REFERENCES payments(reference),
      viewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(content_id, viewer_id)
    );
    CREATE TABLE IF NOT EXISTS escort_unlocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      escort_id INTEGER NOT NULL REFERENCES users(id),
      viewer_id INTEGER NOT NULL REFERENCES users(id),
      payment_reference TEXT NOT NULL UNIQUE REFERENCES payments(reference),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(escort_id, viewer_id)
    );
    CREATE TABLE IF NOT EXISTS verification_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      reference TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS verification_attempts_user_time ON verification_attempts(user_id, created_at);
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      reported_user_id INTEGER NOT NULL REFERENCES users(id),
      conversation_id INTEGER REFERENCES conversations(id),
      reason TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      evidence_key TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'reviewed', 'dismissed', 'action_taken')),
      admin_note TEXT NOT NULL DEFAULT '',
      reviewed_by INTEGER REFERENCES users(id),
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS reports_status_created ON reports(status, created_at DESC);
    CREATE TABLE IF NOT EXISTS rate_limits (
      bucket TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS rate_limits_bucket_time ON rate_limits(bucket, created_at);
    CREATE TABLE IF NOT EXISTS earnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL UNIQUE REFERENCES conversations(id),
      companion_id INTEGER NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS payout_recipients (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      recipient_code TEXT NOT NULL,
      method TEXT NOT NULL CHECK(method IN ('mobile_money', 'nuban')),
      currency TEXT NOT NULL CHECK(currency IN ('KES', 'NGN')),
      account_ciphertext TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS payout_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      reference TEXT NOT NULL UNIQUE,
      recipient_code TEXT NOT NULL,
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL CHECK(currency IN ('KES', 'NGN')),
      usd_cents INTEGER NOT NULL,
      fx_rate REAL NOT NULL,
      transfer_code TEXT,
      status TEXT NOT NULL DEFAULT 'processing' CHECK(status IN ('processing', 'pending', 'success', 'failed', 'reversed')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS payout_items (
      payout_batch_id INTEGER NOT NULL REFERENCES payout_batches(id),
      earning_id INTEGER NOT NULL REFERENCES earnings(id),
      PRIMARY KEY (payout_batch_id, earning_id)
    );
    CREATE TABLE IF NOT EXISTS creator_earnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_unlock_id INTEGER NOT NULL UNIQUE REFERENCES content_unlocks(id),
      creator_id INTEGER NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'KES',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS creator_payout_items (
      payout_batch_id INTEGER NOT NULL REFERENCES payout_batches(id),
      creator_earning_id INTEGER NOT NULL REFERENCES creator_earnings(id),
      PRIMARY KEY (payout_batch_id, creator_earning_id)
    );
    CREATE TABLE IF NOT EXISTS media_blobs (
      blob_key TEXT PRIMARY KEY,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS guest_payments (
      reference TEXT PRIMARY KEY,
      guest_token TEXT NOT NULL,
      email TEXT NOT NULL,
      content_id INTEGER NOT NULL REFERENCES creator_content(id),
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL,
      authorization_url TEXT,
      invoice_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS guest_content_unlocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content_id INTEGER NOT NULL REFERENCES creator_content(id),
      guest_token TEXT NOT NULL,
      payment_reference TEXT NOT NULL UNIQUE REFERENCES guest_payments(reference),
      viewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(content_id, guest_token)
    );
    CREATE TABLE IF NOT EXISTS bot_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      persona TEXT NOT NULL DEFAULT 'aria',
      sender_role TEXT NOT NULL CHECK(sender_role IN ('user', 'bot')),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS bot_messages_user_persona ON bot_messages(user_id, persona, id);
    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      category TEXT NOT NULL DEFAULT 'General Help',
      sender_role TEXT NOT NULL CHECK(sender_role IN ('user', 'admin')),
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'replied', 'resolved')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS support_messages_user_idx ON support_messages(user_id, id);
  `);

  const userColumns = sqlite.prepare("PRAGMA table_info(users)").all() as { name: string }[];
  for (const [name, declaration] of [
    ["bio", "TEXT NOT NULL DEFAULT ''"],
    ["interests", "TEXT NOT NULL DEFAULT ''"],
    ["age_confirmed", "INTEGER NOT NULL DEFAULT 0"],
    ["membership_expires_at", "TEXT"],
    ["avatar_key", "TEXT"],
    ["is_admin", "INTEGER NOT NULL DEFAULT 0"],
    ["banned_at", "TEXT"],
    ["banned_reason", "TEXT"],
    ["gender", "TEXT NOT NULL DEFAULT 'unspecified'"],
  ] as const) {
    if (!userColumns.some((column) => column.name === name)) {
      sqlite.exec(`ALTER TABLE users ADD COLUMN ${name} ${declaration}`);
    }
  }
  const convColumns = sqlite.prepare("PRAGMA table_info(conversations)").all() as { name: string }[];
  if (!convColumns.some((column) => column.name === "kind")) {
    sqlite.exec("ALTER TABLE conversations ADD COLUMN kind TEXT NOT NULL DEFAULT 'companion'");
  }
  if (!convColumns.some((column) => column.name === "admin_warning")) {
    sqlite.exec("ALTER TABLE conversations ADD COLUMN admin_warning TEXT");
  }
  if (!convColumns.some((column) => column.name === "admin_warned_at")) {
    sqlite.exec("ALTER TABLE conversations ADD COLUMN admin_warned_at TEXT");
  }
  for (const table of ["messages", "bot_messages"] as const) {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((column) => column.name === "reply_to_id")) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN reply_to_id INTEGER`);
    }
    if (!cols.some((column) => column.name === "reply_to_snippet")) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN reply_to_snippet TEXT`);
    }
    if (table === "messages" || table === "bot_messages") {
      if (!cols.some((column) => column.name === "image_key")) {
        sqlite.exec(`ALTER TABLE ${table} ADD COLUMN image_key TEXT`);
      }
      if (!cols.some((column) => column.name === "image_mime")) {
        sqlite.exec(`ALTER TABLE ${table} ADD COLUMN image_mime TEXT`);
      }
    }
  }

  sqliteInstance = sqlite;
  return sqlite;
}

function makeSqliteExecutor(sqlite: Database.Database): DbExecutor {
  return {
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return sqlite.prepare(sql).get(...params) as T | undefined;
    },
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      return sqlite.prepare(sql).all(...params) as T[];
    },
    async execute(sql: string, params: unknown[] = []) {
      if (/\bRETURNING\s+id\b/i.test(sql)) {
        const row = sqlite.prepare(sql).get(...params) as { id?: number } | undefined;
        return { changes: row ? 1 : 0, lastInsertRowid: row?.id !== undefined ? Number(row.id) : undefined };
      }
      const res = sqlite.prepare(sql).run(...params);
      return {
        changes: res.changes,
        lastInsertRowid: Number(res.lastInsertRowid),
      };
    },
  };
}

const db = {
  isPostgres,
  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    if (isPostgres) {
      await ensurePgSchema();
      return makePgExecutor(getPgPool()).queryOne<T>(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).queryOne<T>(sql, params);
  },
  async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    if (isPostgres) {
      await ensurePgSchema();
      return makePgExecutor(getPgPool()).queryAll<T>(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).queryAll<T>(sql, params);
  },
  async execute(
    sql: string,
    params: unknown[] = [],
  ): Promise<{ changes: number; lastInsertRowid?: number }> {
    if (isPostgres) {
      await ensurePgSchema();
      return makePgExecutor(getPgPool()).execute(sql, params);
    }
    return makeSqliteExecutor(getSqlite()).execute(sql, params);
  },
  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    if (isPostgres) {
      await ensurePgSchema();
      const client = await getPgPool().connect();
      try {
        await client.query("BEGIN");
        const result = await fn(makePgExecutor(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    const sqlite = getSqlite();
    const txExec = makeSqliteExecutor(sqlite);
    sqlite.exec("BEGIN");
    try {
      const result = await fn(txExec);
      sqlite.exec("COMMIT");
      return result;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
};

export default db;
