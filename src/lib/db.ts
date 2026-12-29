import "server-only";
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import path from "node:path";

const databasePath =
  process.env.DATABASE_PATH ??
  (process.env.VERCEL ? "/tmp/mingleo.db" : path.join(process.cwd(), "data", "mingleo.db"));
mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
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
  CREATE INDEX IF NOT EXISTS verification_attempts_user_time
    ON verification_attempts(user_id, created_at);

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

`);

const conversationDefinition = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'conversations'")
  .get() as { sql: string } | undefined;
if (conversationDefinition?.sql.toLowerCase().includes("unique(member_id")) {
  db.pragma("foreign_keys = OFF");
  db.exec(`
    BEGIN;
    ALTER TABLE messages RENAME TO messages_before_conversation_ledger;
    ALTER TABLE conversations RENAME TO conversations_before_conversation_ledger;
    CREATE TABLE conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES users(id),
      companion_id INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('pending_payment', 'active', 'completed')),
      member_completed INTEGER NOT NULL DEFAULT 0,
      companion_completed INTEGER NOT NULL DEFAULT 0,
      payment_reference TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO conversations (id, member_id, companion_id, status, created_at)
      SELECT id, member_id, companion_id, 'active', created_at FROM conversations_before_conversation_ledger;
    CREATE TABLE messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id),
      sender_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO messages (id, conversation_id, sender_id, body, created_at)
      SELECT id, conversation_id, sender_id, body, created_at FROM messages_before_conversation_ledger;
    DROP TABLE messages_before_conversation_ledger;
    DROP TABLE conversations_before_conversation_ledger;
    COMMIT;
  `);
  db.pragma("foreign_keys = ON");
}

db.exec(`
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
`);

const userColumns = db.prepare("PRAGMA table_info(users)").all() as { name: string }[];
for (const [name, declaration] of [
  ["bio", "TEXT NOT NULL DEFAULT ''"],
  ["interests", "TEXT NOT NULL DEFAULT ''"],
  ["age_confirmed", "INTEGER NOT NULL DEFAULT 0"],
  ["membership_expires_at", "TEXT"],
  ["avatar_key", "TEXT"],
  ["is_admin", "INTEGER NOT NULL DEFAULT 0"],
  ["banned_at", "TEXT"],
  ["banned_reason", "TEXT"],
] as const) {
  if (!userColumns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE users ADD COLUMN ${name} ${declaration}`);
  }
}
const paymentColumns = db.prepare("PRAGMA table_info(payments)").all() as { name: string }[];
for (const [name, declaration] of [
  ["purpose", "TEXT NOT NULL DEFAULT 'membership'"],
  ["conversation_id", "INTEGER REFERENCES conversations(id)"],
  ["target_user_id", "INTEGER REFERENCES users(id)"],
  ["content_id", "INTEGER REFERENCES creator_content(id)"],
  ["authorization_url", "TEXT"],
  ["provider", "TEXT NOT NULL DEFAULT 'paystack'"],
  ["invoice_id", "TEXT"],
] as const) {
  if (!paymentColumns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE payments ADD COLUMN ${name} ${declaration}`);
  }
}
const conversationColumns = db.prepare("PRAGMA table_info(conversations)").all() as { name: string }[];
for (const [name, declaration] of [
  ["status", "TEXT NOT NULL DEFAULT 'active'"],
  ["member_completed", "INTEGER NOT NULL DEFAULT 0"],
  ["companion_completed", "INTEGER NOT NULL DEFAULT 0"],
  ["payment_reference", "TEXT"],
  ["kind", "TEXT NOT NULL DEFAULT 'companion'"],
] as const) {
  if (!conversationColumns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE conversations ADD COLUMN ${name} ${declaration}`);
  }
}
const payoutRecipientColumns = db.prepare("PRAGMA table_info(payout_recipients)").all() as { name: string }[];
if (!payoutRecipientColumns.some((column) => column.name === "account_ciphertext")) {
  db.exec("ALTER TABLE payout_recipients ADD COLUMN account_ciphertext TEXT");
}
const creatorProfileColumns = db.prepare("PRAGMA table_info(creator_profiles)").all() as { name: string }[];
for (const [name, declaration] of [
  ["escort_contact_ciphertext", "TEXT"],
  ["verification_job_id", "TEXT"],
  ["profile_photo_key", "TEXT"],
] as const) {
  if (!creatorProfileColumns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE creator_profiles ADD COLUMN ${name} ${declaration}`);
  }
}
const creatorContentColumns = db.prepare("PRAGMA table_info(creator_content)").all() as { name: string }[];
if (!creatorContentColumns.some((column) => column.name === "media_type")) {
  db.exec("ALTER TABLE creator_content ADD COLUMN media_type TEXT NOT NULL DEFAULT 'application/octet-stream'");
}

export type User = {
  id: number;
  email: string;
  display_name: string;
  country: string;
  role: "member" | "companion";
  membership_active: number;
  membership_expires_at: string | null;
  bio: string;
  interests: string;
  age_confirmed: number;
  is_admin?: number;
  banned_at?: string | null;
  banned_reason?: string | null;
};

export default db;
