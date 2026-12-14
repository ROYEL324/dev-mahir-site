import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), '.data');
export const PRIVATE_FILES_DIR = path.resolve(DATA_DIR, 'private_files');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PRIVATE_FILES_DIR)) {
  fs.mkdirSync(PRIVATE_FILES_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'mahir.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function safeAddColumn(table: string, columnDef: string): void {
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  } catch {
    // Column already exists
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      uid TEXT PRIMARY KEY,
      account_id TEXT UNIQUE NOT NULL,
      email TEXT NOT NULL,
      display_name TEXT NOT NULL,
      photo_url TEXT DEFAULT '',
      referral_code TEXT UNIQUE NOT NULL,
      referred_by TEXT DEFAULT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_banned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      uid TEXT PRIMARY KEY,
      balance REAL NOT NULL DEFAULT 0 CHECK(balance >= 0),
      total_deposited REAL NOT NULL DEFAULT 0,
      total_spent REAL NOT NULL DEFAULT 0,
      total_referral_earned REAL NOT NULL DEFAULT 0,
      total_ad_earned REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wallet_transactions (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_before REAL NOT NULL,
      balance_after REAL NOT NULL,
      reference_id TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS deposits (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      method_id TEXT NOT NULL,
      method_name TEXT NOT NULL,
      provider TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      transaction_id TEXT UNIQUE NOT NULL,
      sender_number TEXT DEFAULT '',
      note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT DEFAULT NULL,
      review_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS gateway_configs (
      id TEXT PRIMARY KEY,
      gateway_name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      mode TEXT NOT NULL DEFAULT 'live',
      min_deposit REAL NOT NULL DEFAULT 10,
      max_deposit REAL NOT NULL DEFAULT 50000,
      client_id_enc TEXT DEFAULT '',
      secret_key_enc TEXT DEFAULT '',
      brand_key_enc TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gateway_transactions (
      id TEXT PRIMARY KEY,
      reference_id TEXT UNIQUE NOT NULL,
      transaction_id TEXT DEFAULT '',
      uid TEXT NOT NULL,
      user_email TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      paid_amount REAL DEFAULT 0,
      gateway TEXT NOT NULL DEFAULT 'Auto Payment',
      status TEXT NOT NULL DEFAULT 'pending',
      verification_status TEXT NOT NULL DEFAULT 'unverified',
      checkout_url TEXT DEFAULT '',
      raw_verify_json TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      verified_at TEXT DEFAULT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      method_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS product_catalog_sync (
      product_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      project_name TEXT DEFAULT 'DEVELOPER MAHIR',
      product_type TEXT NOT NULL,
      thumbnail_url TEXT DEFAULT '',
      regular_price REAL NOT NULL DEFAULT 0,
      discount_price REAL NOT NULL DEFAULT 0,
      is_free INTEGER NOT NULL DEFAULT 0,
      ad_unlock_enabled INTEGER NOT NULL DEFAULT 0,
      required_ad_views INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      repeat_purchase_allowed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS product_secrets (
      product_id TEXT PRIMARY KEY,
      prompt_content TEXT DEFAULT '',
      license_key_template TEXT DEFAULT '',
      private_file_name TEXT DEFAULT '',
      private_file_path TEXT DEFAULT '',
      private_file_size TEXT DEFAULT '',
      private_mime_type TEXT DEFAULT 'application/octet-stream',
      instructions TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      uid TEXT NOT NULL,
      product_id TEXT NOT NULL,
      product_title TEXT NOT NULL,
      project_name TEXT DEFAULT 'DEVELOPER MAHIR',
      product_type TEXT NOT NULL,
      thumbnail_url TEXT DEFAULT '',
      amount_paid REAL NOT NULL DEFAULT 0,
      unlock_method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      created_at TEXT NOT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referrer_uid TEXT NOT NULL,
      referred_uid TEXT UNIQUE NOT NULL,
      referral_code TEXT NOT NULL,
      reward_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      qualifying_event TEXT DEFAULT 'awaiting_first_purchase',
      created_at TEXT NOT NULL,
      approved_at TEXT DEFAULT NULL,
      FOREIGN KEY (referrer_uid) REFERENCES users(uid) ON DELETE CASCADE,
      FOREIGN KEY (referred_uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS referral_settings (
      id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      reward_amount REAL NOT NULL DEFAULT 5,
      min_qualifying_purchase REAL NOT NULL DEFAULT 10,
      max_rewards_per_user INTEGER NOT NULL DEFAULT 100,
      auto_approve INTEGER NOT NULL DEFAULT 1,
      withdrawal_enabled INTEGER NOT NULL DEFAULT 0,
      campaign_start TEXT DEFAULT '',
      campaign_end TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ad_sessions (
      nonce TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      product_id TEXT DEFAULT '',
      provider_name TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      min_duration_sec INTEGER NOT NULL DEFAULT 10,
      completed_at INTEGER DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'issued',
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_progress (
      uid TEXT NOT NULL,
      product_id TEXT NOT NULL,
      views_completed INTEGER NOT NULL DEFAULT 0,
      last_view_at TEXT NOT NULL,
      unlocked INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (uid, product_id),
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ad_daily_stats (
      uid TEXT NOT NULL,
      day_key TEXT NOT NULL,
      views_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (uid, day_key),
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_uid TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_reply TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_notifications (
      id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deposit_bonus_rules (
      id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL DEFAULT 'Special Deposit Bonus',
      description TEXT DEFAULT '',
      bonus_percent REAL NOT NULL DEFAULT 0,
      min_deposit REAL NOT NULL DEFAULT 100,
      max_bonus REAL NOT NULL DEFAULT 5000,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_releases (
      id TEXT PRIMARY KEY,
      app_name TEXT NOT NULL DEFAULT 'DEVELOPER MAHIR App',
      version TEXT NOT NULL DEFAULT 'v1.0.0',
      changelog TEXT DEFAULT '',
      file_name TEXT DEFAULT '',
      file_path TEXT DEFAULT '',
      file_size TEXT DEFAULT '',
      mime_type TEXT DEFAULT 'application/vnd.android.package-archive',
      external_url TEXT DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      download_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  safeAddColumn('product_catalog_sync', "project_name TEXT DEFAULT 'DEVELOPER MAHIR'");
  safeAddColumn('product_catalog_sync', "thumbnail_url TEXT DEFAULT ''");
  safeAddColumn('purchases', "project_name TEXT DEFAULT 'DEVELOPER MAHIR'");
  safeAddColumn('purchases', "thumbnail_url TEXT DEFAULT ''");
  safeAddColumn('users', "custom_title TEXT DEFAULT ''");
  safeAddColumn('users', "permissions_json TEXT DEFAULT '{}'");
  safeAddColumn('gateway_configs', "provider_type TEXT NOT NULL DEFAULT 'urontopay'");
  safeAddColumn('gateway_configs', "create_url TEXT DEFAULT ''");
  safeAddColumn('gateway_configs', "verify_url TEXT DEFAULT ''");
  safeAddColumn('gateway_configs', "instructions TEXT DEFAULT ''");
  safeAddColumn('gateway_configs', "extra_config_json TEXT DEFAULT ''");
  safeAddColumn('gateway_configs', "is_default INTEGER NOT NULL DEFAULT 0");
}
