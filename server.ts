import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase, PRIVATE_FILES_DIR } from './server/db.ts';
import {
  ensureServerSeedData,
  INITIAL_AD_CAMPAIGNS,
  INITIAL_CATEGORIES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PRODUCTS,
  INITIAL_SITE_SETTINGS,
} from './server/seed.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'md01890816744@gmail.com';
const WALLET_HMAC_SECRET = process.env.WALLET_HMAC_SECRET || crypto.randomBytes(32).toString('hex');
const URONTOPAY_BASE_URL = 'https://pay1.urontopay.com';

const firebaseConfigRaw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
const firebaseConfig = JSON.parse(firebaseConfigRaw) as { projectId: string };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

initDatabase();
ensureServerSeedData();

function getServerMasterKey(): Buffer {
  const keyFile = path.resolve(process.cwd(), '.data', '.gw_master_key');
  if (fs.existsSync(keyFile)) {
    const hex = fs.readFileSync(keyFile, 'utf8').trim();
    if (/^[a-f0-9]{64}$/i.test(hex)) {
      return Buffer.from(hex, 'hex');
    }
  }
  const fresh = crypto.randomBytes(32);
  fs.writeFileSync(keyFile, fresh.toString('hex'), { mode: 0o600 });
  return fresh;
}

const MASTER_KEY = getServerMasterKey();

function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', MASTER_KEY, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSecret(encoded: string): string {
  if (!encoded || !encoded.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = encoded.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', MASTER_KEY, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function maskSecret(val: string): string {
  if (!val) return '';
  if (val.length <= 6) return '••••••';
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

interface UrontopayResolvedConfig {
  gatewayName: string;
  enabled: boolean;
  mode: 'live' | 'test';
  minDeposit: number;
  maxDeposit: number;
  clientId: string;
  secretKey: string;
  brandKey: string;
  configured: boolean;
  credentialSource: 'env' | 'encrypted_store' | 'unconfigured';
}

function getUrontopayConfig(): UrontopayResolvedConfig {
  const row = db.prepare('SELECT * FROM gateway_configs WHERE id = ?').get('urontopay') as
    | {
        gateway_name: string;
        enabled: number;
        mode: string;
        min_deposit: number;
        max_deposit: number;
        client_id_enc: string;
        secret_key_enc: string;
        brand_key_enc: string;
      }
    | undefined;

  const envClient = (process.env.URONTOPAY_CLIENT_ID || '').trim();
  const envSecret = (process.env.URONTOPAY_SECRET_KEY || '').trim();
  const envBrand = (process.env.URONTOPAY_BRAND_KEY || '').trim();

  const dbClient = decryptSecret(row?.client_id_enc || '');
  const dbSecret = decryptSecret(row?.secret_key_enc || '');
  const dbBrand = decryptSecret(row?.brand_key_enc || '');

  const usingEnv = Boolean(envClient && envSecret && envBrand);
  const clientId = usingEnv ? envClient : dbClient;
  const secretKey = usingEnv ? envSecret : dbSecret;
  const brandKey = usingEnv ? envBrand : dbBrand;
  const configured = Boolean(clientId && secretKey && brandKey);
  const cleanDisplayName =
    row?.gateway_name && row.gateway_name !== 'Urontopay' ? row.gateway_name : 'Instant Auto Pay';

  return {
    gatewayName: cleanDisplayName,
    enabled: row ? row.enabled === 1 : false,
    mode: row?.mode === 'test' ? 'test' : 'live',
    minDeposit: Number(row?.min_deposit || 10),
    maxDeposit: Number(row?.max_deposit || 50000),
    clientId,
    secretKey,
    brandKey,
    configured,
    credentialSource: usingEnv ? 'env' : configured ? 'encrypted_store' : 'unconfigured',
  };
}

function getPublicUrontopayStatus() {
  const cfg = getUrontopayConfig();
  return {
    gatewayName: cfg.gatewayName,
    enabled: cfg.enabled,
    configured: cfg.configured,
    mode: cfg.mode,
    minDeposit: cfg.minDeposit,
    maxDeposit: cfg.maxDeposit,
    clientIdMasked: maskSecret(cfg.clientId),
    secretKeyMasked: maskSecret(cfg.secretKey),
    brandKeyMasked: maskSecret(cfg.brandKey),
    credentialSource: cfg.credentialSource,
  };
}

interface DepositBonusRule {
  enabled: boolean;
  title: string;
  description: string;
  bonusPercent: number;
  minDeposit: number;
  maxBonus: number;
  updatedAt: string;
}

function getDepositBonusRule(): DepositBonusRule {
  const row = db.prepare('SELECT * FROM deposit_bonus_rules WHERE id = ?').get('default') as
    | {
        enabled: number;
        title: string;
        description: string;
        bonus_percent: number;
        min_deposit: number;
        max_bonus: number;
        updated_at: string;
      }
    | undefined;
  if (!row) {
    return {
      enabled: false,
      title: 'Special Deposit Bonus',
      description: 'Get extra wallet balance automatically on qualifying deposits.',
      bonusPercent: 10,
      minDeposit: 100,
      maxBonus: 5000,
      updatedAt: nowIso(),
    };
  }
  return {
    enabled: row.enabled === 1,
    title: row.title || 'Special Deposit Bonus',
    description: row.description || '',
    bonusPercent: Number(row.bonus_percent || 0),
    minDeposit: Number(row.min_deposit || 0),
    maxBonus: Number(row.max_bonus || 0),
    updatedAt: row.updated_at,
  };
}

function calculateDepositBonus(amount: number): {
  eligible: boolean;
  bonusAmount: number;
  bonusPercent: number;
  title: string;
} {
  const rule = getDepositBonusRule();
  if (!rule.enabled || rule.bonusPercent <= 0 || amount < rule.minDeposit) {
    return { eligible: false, bonusAmount: 0, bonusPercent: 0, title: rule.title };
  }
  let bonus = Number(((amount * rule.bonusPercent) / 100).toFixed(2));
  if (rule.maxBonus > 0 && bonus > rule.maxBonus) {
    bonus = Number(rule.maxBonus.toFixed(2));
  }
  return {
    eligible: bonus > 0,
    bonusAmount: bonus,
    bonusPercent: rule.bonusPercent,
    title: rule.title,
  };
}

function getPublicAppRelease() {
  const row = db.prepare('SELECT * FROM app_releases WHERE id = ?').get('official_app') as
    | {
        app_name: string;
        version: string;
        changelog: string;
        file_name: string;
        file_path: string;
        file_size: string;
        external_url: string;
        enabled: number;
        download_count: number;
        updated_at: string;
      }
    | undefined;

  const hasFile = Boolean(row?.file_path && fs.existsSync(row.file_path));
  return {
    appName: row?.app_name || 'DEVELOPER MAHIR App',
    version: row?.version || 'v1.0.0',
    changelog: row?.changelog || '',
    fileName: row?.file_name || '',
    fileSize: row?.file_size || '',
    hasFile,
    externalUrl: row?.external_url || '',
    enabled: row ? row.enabled === 1 : true,
    downloadCount: Number(row?.download_count || 0),
    updatedAt: row?.updated_at || nowIso(),
  };
}

interface GatewayRecord {
  id: string;
  gateway_name: string;
  provider_type: string;
  enabled: number;
  mode: string;
  min_deposit: number;
  max_deposit: number;
  client_id_enc: string;
  secret_key_enc: string;
  brand_key_enc: string;
  create_url: string;
  verify_url: string;
  instructions: string;
  extra_config_json: string;
  is_default: number;
  updated_at: string;
}

function mapGatewayPublic(row: GatewayRecord, includeMasked = false) {
  const isUronto = row.id === 'urontopay' || row.provider_type === 'urontopay';
  if (isUronto) {
    const uCfg = getUrontopayConfig();
    const displayName =
      row.gateway_name && row.gateway_name !== 'Urontopay' ? row.gateway_name : uCfg.gatewayName;
    return {
      id: row.id,
      gatewayName: displayName,
      providerType: row.provider_type || 'urontopay',
      enabled: row.enabled === 1,
      configured: uCfg.configured,
      mode: uCfg.mode,
      minDeposit: Number(row.min_deposit || uCfg.minDeposit),
      maxDeposit: Number(row.max_deposit || uCfg.maxDeposit),
      createUrl: row.create_url || URONTOPAY_BASE_URL,
      verifyUrl: row.verify_url || `${URONTOPAY_BASE_URL}/api/payment/verify`,
      instructions: row.instructions || 'Instant bKash, Nagad, Rocket & Card checkout.',
      isDefault: row.is_default === 1,
      ...(includeMasked
        ? {
            clientIdMasked: maskSecret(uCfg.clientId),
            secretKeyMasked: maskSecret(uCfg.secretKey),
            brandKeyMasked: maskSecret(uCfg.brandKey),
            credentialSource: uCfg.credentialSource,
          }
        : {}),
      updatedAt: row.updated_at,
    };
  }

  const decClient = decryptSecret(row.client_id_enc || '');
  const decSecret = decryptSecret(row.secret_key_enc || '');
  const decBrand = decryptSecret(row.brand_key_enc || '');
  const configured = Boolean(
    row.create_url &&
      row.create_url.startsWith('https://') &&
      (decSecret || decClient || decBrand || row.provider_type === 'custom_api')
  );

  return {
    id: row.id,
    gatewayName: row.gateway_name,
    providerType: row.provider_type || 'custom_api',
    enabled: row.enabled === 1,
    configured,
    mode: row.mode === 'test' ? 'test' : 'live',
    minDeposit: Number(row.min_deposit || 10),
    maxDeposit: Number(row.max_deposit || 50000),
    createUrl: row.create_url || '',
    verifyUrl: row.verify_url || '',
    instructions: row.instructions || '',
    isDefault: row.is_default === 1,
    ...(includeMasked
      ? {
          clientIdMasked: maskSecret(decClient),
          secretKeyMasked: maskSecret(decSecret),
          brandKeyMasked: maskSecret(decBrand),
          credentialSource: configured ? 'encrypted_store' : 'unconfigured',
        }
      : {}),
    updatedAt: row.updated_at,
  };
}

interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

function nowIso(): string {
  return new Date().toISOString();
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function generateAccountId(uid: string): string {
  const hash = crypto.createHash('sha256').update(uid).digest('hex').slice(0, 6).toUpperCase();
  return `DM-${hash}`;
}

function generateReferralCode(uid: string): string {
  const hash = crypto.createHash('sha256').update(`ref_${uid}`).digest('hex').slice(0, 6).toUpperCase();
  return `MAHIR${hash}`;
}

function writeAuditLog(
  actorUid: string,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown>
): void {
  db.prepare(`
    INSERT INTO audit_logs (id, actor_uid, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(genId('aud'), actorUid, actorEmail, action, targetType, targetId, JSON.stringify(details), nowIso());
}

function addNotification(
  uid: string,
  title: string,
  message: string,
  type: 'purchase' | 'deposit' | 'referral' | 'product' | 'announcement'
): void {
  db.prepare(`
    INSERT INTO user_notifications (id, uid, title, message, type, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(genId('ntf'), uid, title, message, type, nowIso());
}

function ensureUserRecord(authUser: AuthUser, refCodeInput?: string) {
  const existing = db.prepare('SELECT * FROM users WHERE uid = ?').get(authUser.uid) as
    | {
        uid: string;
        account_id: string;
        email: string;
        display_name: string;
        photo_url: string;
        referral_code: string;
        referred_by: string | null;
        role: string;
        is_banned: number;
      }
    | undefined;

  const isBootstrapAdmin = authUser.emailVerified && authUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const now = nowIso();

  if (!existing) {
    const accountId = generateAccountId(authUser.uid);
    const referralCode = generateReferralCode(authUser.uid);
    const role = isBootstrapAdmin ? 'admin' : 'user';

    let validReferrerUid: string | null = null;
    if (refCodeInput && typeof refCodeInput === 'string') {
      const cleanCode = refCodeInput.trim().toUpperCase();
      if (/^[A-Z0-9_-]{4,32}$/.test(cleanCode) && cleanCode !== referralCode) {
        const referrer = db
          .prepare('SELECT uid FROM users WHERE referral_code = ? AND is_banned = 0')
          .get(cleanCode) as { uid: string } | undefined;
        if (referrer && referrer.uid !== authUser.uid) {
          validReferrerUid = referrer.uid;
        }
      }
    }

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO users (uid, account_id, email, display_name, photo_url, referral_code, referred_by, role, is_banned, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(
        authUser.uid,
        accountId,
        authUser.email,
        authUser.displayName || authUser.email.split('@')[0] || 'Member',
        authUser.photoURL || '',
        referralCode,
        validReferrerUid,
        role,
        now,
        now
      );

      db.prepare(`
        INSERT INTO wallets (uid, balance, total_deposited, total_spent, total_referral_earned, total_ad_earned, updated_at)
        VALUES (?, 0, 0, 0, 0, 0, ?)
      `).run(authUser.uid, now);

      if (validReferrerUid) {
        const settings = db.prepare('SELECT * FROM referral_settings WHERE id = ?').get('default') as
          | { enabled: number; reward_amount: number }
          | undefined;
        const rewardAmt = settings?.enabled ? Number(settings.reward_amount) : 0;
        db.prepare(`
          INSERT INTO referrals (id, referrer_uid, referred_uid, referral_code, reward_amount, status, qualifying_event, created_at)
          VALUES (?, ?, ?, ?, ?, 'pending', 'awaiting_qualifying_purchase', ?)
        `).run(genId('ref'), validReferrerUid, authUser.uid, refCodeInput!.trim().toUpperCase(), rewardAmt, now);
      }
    });
    tx();

    return db.prepare('SELECT * FROM users WHERE uid = ?').get(authUser.uid) as {
      uid: string;
      account_id: string;
      email: string;
      display_name: string;
      photo_url: string;
      referral_code: string;
      referred_by: string | null;
      role: string;
      is_banned: number;
    };
  }

  if (isBootstrapAdmin && existing.role !== 'admin') {
    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE uid = ?').run('admin', now, authUser.uid);
    existing.role = 'admin';
  }

  const nextName = authUser.displayName || existing.display_name;
  const nextPhoto = authUser.photoURL || existing.photo_url;
  if (nextName !== existing.display_name || nextPhoto !== existing.photo_url) {
    db.prepare('UPDATE users SET display_name = ?, photo_url = ?, updated_at = ? WHERE uid = ?').run(
      nextName,
      nextPhoto,
      now,
      authUser.uid
    );
    existing.display_name = nextName;
    existing.photo_url = nextPhoto;
  }

  return existing;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const authUser: AuthUser = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: decoded.email_verified === true,
      displayName: typeof decoded.name === 'string' ? decoded.name : '',
      photoURL: typeof decoded.picture === 'string' ? decoded.picture : '',
    };
    const record = ensureUserRecord(authUser);
    if (record.is_banned === 1) {
      res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
      return;
    }
    req.authUser = authUser;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

function requireVerifiedAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.authUser.emailVerified) {
    res.status(403).json({
      error: 'Please verify your email address before performing wallet or purchase actions.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.authUser.emailVerified) {
    res.status(403).json({ error: 'Verified email required for administrator access.' });
    return;
  }
  const user = db.prepare('SELECT role FROM users WHERE uid = ?').get(req.authUser.uid) as
    | { role: string }
    | undefined;
  const isAdmin =
    req.authUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL || user?.role === 'admin';
  if (!isAdmin) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

function signRewardNonce(payload: { nonce: string; uid: string; campaignId: string; productId: string; issuedAt: number }): string {
  const data = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', WALLET_HMAC_SECRET).update(data).digest('hex');
  return Buffer.from(JSON.stringify({ payload, sig })).toString('base64url');
}

function verifyRewardToken(token: string): { nonce: string; uid: string; campaignId: string; productId: string; issuedAt: number } | null {
  try {
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as {
      payload: { nonce: string; uid: string; campaignId: string; productId: string; issuedAt: number };
      sig: string;
    };
    const expectedSig = crypto
      .createHmac('sha256', WALLET_HMAC_SECRET)
      .update(JSON.stringify(parsed.payload))
      .digest('hex');
    if (
      parsed.sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(parsed.sig, 'hex'), Buffer.from(expectedSig, 'hex'))
    ) {
      return null;
    }
    return parsed.payload;
  } catch {
    return null;
  }
}

function processReferralQualification(buyerUid: string, purchaseAmount: number, now: string): void {
  const settings = db.prepare('SELECT * FROM referral_settings WHERE id = ?').get('default') as
    | {
        enabled: number;
        reward_amount: number;
        min_qualifying_purchase: number;
        max_rewards_per_user: number;
        auto_approve: number;
        campaign_start: string;
        campaign_end: string;
      }
    | undefined;

  if (!settings || settings.enabled !== 1) return;
  if (purchaseAmount < settings.min_qualifying_purchase) return;

  const today = now.slice(0, 10);
  if (settings.campaign_start && today < settings.campaign_start) return;
  if (settings.campaign_end && today > settings.campaign_end) return;

  const ref = db
    .prepare("SELECT * FROM referrals WHERE referred_uid = ? AND status = 'pending'")
    .get(buyerUid) as
    | {
        id: string;
        referrer_uid: string;
        referred_uid: string;
        reward_amount: number;
      }
    | undefined;

  if (!ref || ref.referrer_uid === buyerUid) return;

  const approvedCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM referrals WHERE referrer_uid = ? AND status = 'approved'")
    .get(ref.referrer_uid) as { cnt: number };
  if (approvedCountRow.cnt >= settings.max_rewards_per_user) return;

  const rewardAmt = Number(settings.reward_amount || ref.reward_amount || 0);
  if (rewardAmt <= 0) return;

  if (settings.auto_approve === 1) {
    const referrerWallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(ref.referrer_uid) as
      | { balance: number }
      | undefined;
    if (!referrerWallet) return;

    const newBalance = Number((referrerWallet.balance + rewardAmt).toFixed(2));
    db.prepare(`
      UPDATE wallets
      SET balance = ?, total_referral_earned = total_referral_earned + ?, updated_at = ?
      WHERE uid = ?
    `).run(newBalance, rewardAmt, now, ref.referrer_uid);

    db.prepare(`
      INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
      VALUES (?, ?, 'referral', ?, ?, ?, ?, ?, ?)
    `).run(
      genId('tx'),
      ref.referrer_uid,
      rewardAmt,
      referrerWallet.balance,
      newBalance,
      ref.id,
      'Referral reward credited after qualified purchase',
      now
    );

    db.prepare(`
      UPDATE referrals
      SET status = 'approved', reward_amount = ?, qualifying_event = 'qualified_purchase', approved_at = ?
      WHERE id = ?
    `).run(rewardAmt, now, ref.id);

    addNotification(
      ref.referrer_uid,
      'Referral Reward Credited',
      `You earned ৳${rewardAmt.toFixed(2)} from a qualified referral purchase.`,
      'referral'
    );
  } else {
    db.prepare(`
      UPDATE referrals
      SET reward_amount = ?, qualifying_event = 'qualified_purchase_pending_admin'
      WHERE id = ?
    `).run(rewardAmt, ref.id);
  }
}

async function verifyUrontopayServerSide(
  referenceId: string,
  transactionId: string
): Promise<{
  status: 'successful' | 'pending' | 'failed' | 'cancelled';
  verificationStatus: 'verified' | 'unverified' | 'mismatch' | 'rejected';
  amount: number;
  message: string;
  alreadyVerified?: boolean;
}> {
  const cfg = getUrontopayConfig();
  if (!cfg.configured) {
    throw new Error('Automated payment gateway credentials are not configured on the server.');
  }

  const txRow = db
    .prepare('SELECT * FROM gateway_transactions WHERE reference_id = ?')
    .get(referenceId) as
    | {
        id: string;
        reference_id: string;
        transaction_id: string;
        uid: string;
        user_email: string;
        amount: number;
        status: string;
        verification_status: string;
      }
    | undefined;

  if (!txRow) {
    throw new Error('Matching pending payment reference was not found.');
  }

  if (txRow.status === 'successful' && txRow.verification_status === 'verified') {
    return {
      status: 'successful',
      verificationStatus: 'verified',
      amount: txRow.amount,
      message: 'Payment already verified and credited.',
      alreadyVerified: true,
    };
  }

  const effectiveTxId = (transactionId || txRow.transaction_id || '').trim();
  if (!effectiveTxId) {
    return {
      status: 'pending',
      verificationStatus: 'unverified',
      amount: txRow.amount,
      message: 'Awaiting transaction confirmation from payment gateway.',
    };
  }

  const verifyResp = await fetch(`${URONTOPAY_BASE_URL}/api/payment/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CLIENT-ID': cfg.clientId,
      'SECRET-KEY': cfg.secretKey,
      'BRAND-KEY': cfg.brandKey,
    },
    body: JSON.stringify({ transactionId: effectiveTxId }),
    signal: AbortSignal.timeout(15000),
  });

  const rawText = await verifyResp.text();
  let verifyJson: Record<string, unknown> = {};
  try {
    verifyJson = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid verification response received from payment gateway.');
  }

  if (!verifyResp.ok) {
    throw new Error(
      typeof verifyJson.message === 'string'
        ? verifyJson.message
        : `Payment verification failed (HTTP ${verifyResp.status}).`
    );
  }

  const payloadObj =
    verifyJson.data && typeof verifyJson.data === 'object'
      ? (verifyJson.data as Record<string, unknown>)
      : verifyJson;

  const remoteStatus = String(payloadObj.status || verifyJson.status || '').toUpperCase();
  const paidAmount = Number(payloadObj.amount ?? verifyJson.amount ?? 0);
  const metadata =
    payloadObj.metadata && typeof payloadObj.metadata === 'object'
      ? (payloadObj.metadata as Record<string, unknown>)
      : verifyJson.metadata && typeof verifyJson.metadata === 'object'
        ? (verifyJson.metadata as Record<string, unknown>)
        : null;

  if (metadata && typeof metadata.order_id === 'string' && metadata.order_id !== txRow.reference_id) {
    db.prepare(`
      UPDATE gateway_transactions
      SET status = 'failed', verification_status = 'mismatch', transaction_id = ?, raw_verify_json = ?
      WHERE reference_id = ?
    `).run(effectiveTxId, rawText.slice(0, 4000), txRow.reference_id);
    return {
      status: 'failed',
      verificationStatus: 'mismatch',
      amount: txRow.amount,
      message: 'Payment reference mismatch detected. Wallet was not credited.',
    };
  }

  if (remoteStatus === 'CANCELLED' || remoteStatus === 'CANCELED') {
    db.prepare(`
      UPDATE gateway_transactions
      SET status = 'cancelled', verification_status = 'rejected', transaction_id = ?, raw_verify_json = ?
      WHERE reference_id = ? AND status != 'successful'
    `).run(effectiveTxId, rawText.slice(0, 4000), txRow.reference_id);
    return {
      status: 'cancelled',
      verificationStatus: 'rejected',
      amount: txRow.amount,
      message: 'Payment was cancelled at checkout.',
    };
  }

  if (remoteStatus === 'FAILED' || remoteStatus === 'ERROR' || remoteStatus === 'DECLINED') {
    db.prepare(`
      UPDATE gateway_transactions
      SET status = 'failed', verification_status = 'rejected', transaction_id = ?, raw_verify_json = ?
      WHERE reference_id = ? AND status != 'successful'
    `).run(effectiveTxId, rawText.slice(0, 4000), txRow.reference_id);
    return {
      status: 'failed',
      verificationStatus: 'rejected',
      amount: txRow.amount,
      message: 'Payment failed at gateway.',
    };
  }

  if (remoteStatus !== 'COMPLETED') {
    db.prepare(`
      UPDATE gateway_transactions
      SET transaction_id = ?, raw_verify_json = ?
      WHERE reference_id = ? AND status = 'pending'
    `).run(effectiveTxId, rawText.slice(0, 4000), txRow.reference_id);
    return {
      status: 'pending',
      verificationStatus: 'unverified',
      amount: txRow.amount,
      message: `Payment status is currently ${remoteStatus || 'PENDING'}.`,
    };
  }

  if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - txRow.amount) > 0.01) {
    db.prepare(`
      UPDATE gateway_transactions
      SET status = 'failed', verification_status = 'mismatch', transaction_id = ?, paid_amount = ?, raw_verify_json = ?
      WHERE reference_id = ? AND status != 'successful'
    `).run(effectiveTxId, paidAmount || 0, rawText.slice(0, 4000), txRow.reference_id);
    return {
      status: 'failed',
      verificationStatus: 'mismatch',
      amount: txRow.amount,
      message: `Paid amount (৳${paidAmount}) does not match expected deposit amount (৳${txRow.amount}).`,
    };
  }

  // Atomic idempotent wallet credit + optional active deposit bonus
  const now = nowIso();
  const bonusCalc = calculateDepositBonus(txRow.amount);
  const creditResult = db.transaction(() => {
    const locked = db
      .prepare('SELECT status, verification_status, amount, uid FROM gateway_transactions WHERE reference_id = ?')
      .get(txRow.reference_id) as {
      status: string;
      verification_status: string;
      amount: number;
      uid: string;
    };

    if (locked.status === 'successful' && locked.verification_status === 'verified') {
      return { alreadyCredited: true, bonusAmount: 0 };
    }

    const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(locked.uid) as {
      balance: number;
    };
    const afterDepositBal = Number((wallet.balance + locked.amount).toFixed(2));
    const bonusAmt = bonusCalc.eligible ? bonusCalc.bonusAmount : 0;
    const finalBal = Number((afterDepositBal + bonusAmt).toFixed(2));
    const totalCredited = Number((locked.amount + bonusAmt).toFixed(2));

    db.prepare(`
      UPDATE wallets
      SET balance = ?, total_deposited = total_deposited + ?, updated_at = ?
      WHERE uid = ?
    `).run(finalBal, totalCredited, now, locked.uid);

    db.prepare(`
      INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
      VALUES (?, ?, 'deposit', ?, ?, ?, ?, ?, ?)
    `).run(
      genId('tx'),
      locked.uid,
      locked.amount,
      wallet.balance,
      afterDepositBal,
      effectiveTxId,
      `${cfg.gatewayName} verified deposit (${txRow.reference_id})`,
      now
    );

    if (bonusAmt > 0) {
      db.prepare(`
        INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
        VALUES (?, ?, 'deposit_bonus', ?, ?, ?, ?, ?, ?)
      `).run(
        genId('tx'),
        locked.uid,
        bonusAmt,
        afterDepositBal,
        finalBal,
        effectiveTxId,
        `${bonusCalc.title} (+${bonusCalc.bonusPercent}%)`,
        now
      );
    }

    db.prepare(`
      UPDATE gateway_transactions
      SET status = 'successful', verification_status = 'verified', transaction_id = ?, paid_amount = ?, raw_verify_json = ?, verified_at = ?
      WHERE reference_id = ?
    `).run(effectiveTxId, paidAmount, rawText.slice(0, 4000), now, txRow.reference_id);

    addNotification(
      locked.uid,
      `${cfg.gatewayName} Deposit Successful`,
      bonusAmt > 0
        ? `৳${locked.amount.toFixed(2)} + ৳${bonusAmt.toFixed(2)} bonus (${bonusCalc.bonusPercent}%) credited to your wallet.`
        : `৳${locked.amount.toFixed(2)} has been verified and credited to your wallet.`,
      'deposit'
    );

    return { alreadyCredited: false, bonusAmount: bonusAmt };
  })();

  return {
    status: 'successful',
    verificationStatus: 'verified',
    amount: txRow.amount,
    message: creditResult.alreadyCredited
      ? 'Payment already verified and credited.'
      : creditResult.bonusAmount > 0
        ? `৳${txRow.amount.toFixed(2)} + ৳${creditResult.bonusAmount.toFixed(2)} bonus verified and credited to your wallet!`
        : `৳${txRow.amount.toFixed(2)} verified and credited to your wallet.`,
    alreadyVerified: creditResult.alreadyCredited,
  };
}

const ALLOWED_EXTENSIONS = new Set([
  '.apk',
  '.zip',
  '.html',
  '.css',
  '.js',
  '.ts',
  '.json',
  '.pdf',
  '.txt',
  '.rar',
  '.7z',
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, PRIVATE_FILES_DIR);
    },
    filename: (req, file, cb) => {
      const productId = String(req.params.id || 'product').replace(/[^a-zA-Z0-9_-]/g, '');
      const ext = path.extname(file.originalname).toLowerCase();
      const safeBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      cb(null, `${productId}_${Date.now()}_${safeBase}${ext}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error(`File extension ${ext} is not permitted.`));
      return;
    }
    cb(null, true);
  },
});

const PUBLIC_MEDIA_DIR = path.resolve(process.cwd(), '.data', 'public_media');
fs.mkdirSync(PUBLIC_MEDIA_DIR, { recursive: true });

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.avif',
]);

const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(PUBLIC_MEDIA_DIR, { recursive: true });
      cb(null, PUBLIC_MEDIA_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeBase =
        path
          .basename(file.originalname, ext)
          .replace(/[^a-zA-Z0-9_-]/g, '_')
          .slice(0, 48) || 'media';
      cb(null, `img_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${safeBase}${ext}`);
    },
  }),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext) && !file.mimetype.startsWith('image/')) {
      cb(new Error('Only image files (.png, .jpg, .webp, .gif, .svg, .avif) are permitted.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use('/uploads/media', express.static(PUBLIC_MEDIA_DIR, { maxAge: '7d' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'DEVELOPER MAHIR', timestamp: nowIso() });
  });

  app.get('/api/bootstrap-defaults', (_req, res) => {
    res.json({
      siteSettings: INITIAL_SITE_SETTINGS,
      categories: INITIAL_CATEGORIES,
      products: INITIAL_PRODUCTS,
      paymentMethods: INITIAL_PAYMENT_METHODS,
      adCampaigns: INITIAL_AD_CAMPAIGNS,
    });
  });

  app.get('/api/payments/urontopay/status', (_req, res) => {
    res.json(getPublicUrontopayStatus());
  });

  app.get('/api/payments/bonus-active', (_req, res) => {
    res.json(getDepositBonusRule());
  });

  app.get('/api/payments/gateways', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM gateway_configs ORDER BY is_default DESC, gateway_name ASC')
      .all() as GatewayRecord[];
    const publicGateways = rows
      .map((r) => mapGatewayPublic(r, false))
      .filter((g) => g.enabled && g.configured);
    res.json({
      gateways: publicGateways,
    });
  });

  app.get('/api/app/latest', (_req, res) => {
    res.json(getPublicAppRelease());
  });

  app.get('/api/app/download', (_req, res) => {
    const row = db.prepare('SELECT * FROM app_releases WHERE id = ?').get('official_app') as
      | {
          enabled: number;
          file_name: string;
          file_path: string;
          mime_type: string;
        }
      | undefined;
    if (!row || row.enabled !== 1 || !row.file_path) {
      res.status(404).json({ error: 'Official app package is not uploaded yet.' });
      return;
    }
    const resolved = path.resolve(row.file_path);
    if (!resolved.startsWith(PRIVATE_FILES_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'App package file missing on server.' });
      return;
    }
    db.prepare('UPDATE app_releases SET download_count = download_count + 1 WHERE id = ?').run('official_app');
    res.setHeader('Content-Disposition', `attachment; filename="${(row.file_name || 'DeveloperMahir.apk').replace(/"/g, '')}"`);
    res.setHeader('Content-Type', row.mime_type || 'application/vnd.android.package-archive');
    fs.createReadStream(resolved).pipe(res);
  });

  app.post('/api/auth/sync', requireAuth, (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    const refCode = typeof req.body?.referralCode === 'string' ? req.body.referralCode : undefined;
    const record = ensureUserRecord(authUser, refCode);
    const isAdmin =
      (authUser.emailVerified && authUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) ||
      record.role === 'admin';
    res.json({
      uid: record.uid,
      accountId: record.account_id,
      email: record.email,
      displayName: record.display_name,
      photoURL: record.photo_url,
      referralCode: record.referral_code,
      referredBy: record.referred_by,
      role: isAdmin ? 'admin' : record.role,
      isAdmin,
      emailVerified: authUser.emailVerified,
    });
  });

  app.get('/api/me/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const userRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as Record<string, unknown>;
    const walletRow = db.prepare('SELECT * FROM wallets WHERE uid = ?').get(uid) as {
      balance: number;
      total_deposited: number;
      total_spent: number;
      total_referral_earned: number;
      total_ad_earned: number;
    };
    const transactions = db
      .prepare('SELECT * FROM wallet_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 100')
      .all(uid);
    const deposits = db
      .prepare('SELECT * FROM deposits WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid);
    const gatewayTransactions = db
      .prepare(`
        SELECT id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at, verified_at
        FROM gateway_transactions WHERE uid = ? ORDER BY created_at DESC LIMIT 50
      `)
      .all(uid);
    const withdrawals = db
      .prepare('SELECT * FROM withdrawals WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid);
    const purchases = db
      .prepare('SELECT * FROM purchases WHERE uid = ? ORDER BY created_at DESC LIMIT 100')
      .all(uid);
    const referrals = db
      .prepare(`
        SELECT r.*, u.email as referred_email, u.display_name as referred_name
        FROM referrals r
        LEFT JOIN users u ON u.uid = r.referred_uid
        WHERE r.referrer_uid = ?
        ORDER BY r.created_at DESC
        LIMIT 100
      `)
      .all(uid);
    const adProgress = db.prepare('SELECT * FROM ad_progress WHERE uid = ?').all(uid);
    const notifications = db
      .prepare('SELECT * FROM user_notifications WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid);
    const tickets = db
      .prepare('SELECT * FROM support_tickets WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid);
    const refSettingsRow = db.prepare('SELECT * FROM referral_settings WHERE id = ?').get('default') as Record<string, unknown>;

    res.json({
      user: userRow,
      wallet: {
        balance: walletRow?.balance ?? 0,
        totalDeposited: walletRow?.total_deposited ?? 0,
        totalSpent: walletRow?.total_spent ?? 0,
        totalReferralEarned: walletRow?.total_referral_earned ?? 0,
        totalAdEarned: walletRow?.total_ad_earned ?? 0,
      },
      transactions,
      deposits,
      gatewayTransactions,
      withdrawals,
      purchases,
      referrals,
      adProgress,
      notifications,
      tickets,
      referralSettings: refSettingsRow
        ? {
            enabled: refSettingsRow.enabled === 1,
            rewardAmount: refSettingsRow.reward_amount,
            minQualifyingPurchase: refSettingsRow.min_qualifying_purchase,
            maxRewardsPerUser: refSettingsRow.max_rewards_per_user,
            autoApprove: refSettingsRow.auto_approve === 1,
            withdrawalEnabled: refSettingsRow.withdrawal_enabled === 1,
            campaignStart: refSettingsRow.campaign_start,
            campaignEnd: refSettingsRow.campaign_end,
          }
        : null,
    });
  });

  app.post('/api/me/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    db.prepare('UPDATE user_notifications SET is_read = 1 WHERE id = ? AND uid = ?').run(
      req.params.id,
      req.authUser!.uid
    );
    res.json({ ok: true });
  });

  // ===========================================================================
  // OFFICIAL URONTOPAY GATEWAY ENDPOINTS
  // ===========================================================================
  app.post('/api/payments/urontopay/create', requireAuth, requireVerifiedAuth, async (req: AuthedRequest, res: Response) => {
    const cfg = getUrontopayConfig();
    if (!cfg.enabled) {
      res.status(503).json({ error: 'Online payment gateway is currently disabled by the administrator.' });
      return;
    }
    if (!cfg.configured) {
      res.status(503).json({
        error: 'Payment gateway credentials are not configured yet.',
        code: 'GATEWAY_UNCONFIGURED',
      });
      return;
    }

    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < cfg.minDeposit || amount > cfg.maxDeposit) {
      res.status(400).json({
        error: `Deposit amount must be between ৳${cfg.minDeposit} and ৳${cfg.maxDeposit}.`,
      });
      return;
    }

    const referenceId = `DM-UPAY-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const envBase = process.env.APP_URL && process.env.APP_URL.startsWith('http') ? process.env.APP_URL.replace(/\/$/, '') : '';
    const reqOrigin = `${req.protocol}://${req.get('host')}`;
    const baseUrl = envBase || reqOrigin;

    const successUrl = `${baseUrl}/?urontopay_status=return&ref=${encodeURIComponent(referenceId)}`;
    const cancelUrl = `${baseUrl}/?urontopay_status=cancelled&ref=${encodeURIComponent(referenceId)}`;
    const webhookUrl = `${baseUrl}/api/webhooks/urontopay`;

    try {
      const apiResp = await fetch(`${URONTOPAY_BASE_URL}/api/payment/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CLIENT-ID': cfg.clientId,
          'SECRET-KEY': cfg.secretKey,
          'BRAND-KEY': cfg.brandKey,
        },
        body: JSON.stringify({
          amount: Number(amount.toFixed(2)),
          success_url: successUrl,
          cancel_url: cancelUrl,
          customer_name: req.authUser!.displayName || 'Developer Mahir Member',
          customer_email: req.authUser!.email,
          webhook_url: webhookUrl,
          metadata: {
            order_id: referenceId,
            uid: req.authUser!.uid,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      const data = (await apiResp.json().catch(() => ({}))) as Record<string, unknown>;
      const paymentUrl =
        typeof data.payment_url === 'string'
          ? data.payment_url
          : data.data && typeof (data.data as Record<string, unknown>).payment_url === 'string'
            ? String((data.data as Record<string, unknown>).payment_url)
            : '';

      if (!apiResp.ok || !paymentUrl || !paymentUrl.startsWith('https://')) {
        const errMsg =
          typeof data.message === 'string'
            ? data.message
            : 'Payment gateway returned an invalid checkout response. Please try again later.';
        res.status(502).json({ error: errMsg });
        return;
      }

      const txId = typeof data.transactionId === 'string' ? data.transactionId : '';
      db.prepare(`
        INSERT INTO gateway_transactions (
          id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'pending', 'unverified', ?, ?)
      `).run(
        genId('gw'),
        referenceId,
        txId,
        req.authUser!.uid,
        req.authUser!.email,
        Number(amount.toFixed(2)),
        cfg.gatewayName,
        paymentUrl,
        nowIso()
      );

      res.json({
        referenceId,
        paymentUrl,
        amount: Number(amount.toFixed(2)),
        status: 'pending',
      });
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      res.status(504).json({
        error: isTimeout
          ? 'Payment gateway timed out while creating checkout session.'
          : 'Unable to reach payment gateway right now.',
      });
    }
  });

  // Generic configurable gateway checkout create (supports Urontopay + UddoktaPay + Custom REST gateways)
  app.post('/api/payments/gateway/create', requireAuth, requireVerifiedAuth, async (req: AuthedRequest, res: Response) => {
    const gatewayId = typeof req.body?.gatewayId === 'string' ? req.body.gatewayId.trim() : '';
    const amount = Number(req.body?.amount);
    if (!gatewayId) {
      res.status(400).json({ error: 'Payment gateway ID is required.' });
      return;
    }

    const gw = db.prepare('SELECT * FROM gateway_configs WHERE id = ?').get(gatewayId) as GatewayRecord | undefined;
    if (!gw || gw.enabled !== 1) {
      res.status(404).json({ error: 'Selected payment gateway is not enabled.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < gw.min_deposit || amount > gw.max_deposit) {
      res.status(400).json({ error: `Deposit amount must be between ৳${gw.min_deposit} and ৳${gw.max_deposit}.` });
      return;
    }

    if (gw.id === 'urontopay' || gw.provider_type === 'urontopay') {
      const cfg = getUrontopayConfig();
      if (!cfg.configured) {
        res.status(503).json({ error: 'Payment gateway credentials are not configured yet.', code: 'GATEWAY_UNCONFIGURED' });
        return;
      }
      const referenceId = `DM-UPAY-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const envBase = process.env.APP_URL && process.env.APP_URL.startsWith('http') ? process.env.APP_URL.replace(/\/$/, '') : '';
      const baseUrl = envBase || `${req.protocol}://${req.get('host')}`;
      try {
        const apiResp = await fetch(`${URONTOPAY_BASE_URL}/api/payment/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CLIENT-ID': cfg.clientId,
            'SECRET-KEY': cfg.secretKey,
            'BRAND-KEY': cfg.brandKey,
          },
          body: JSON.stringify({
            amount: Number(amount.toFixed(2)),
            success_url: `${baseUrl}/?urontopay_status=return&ref=${encodeURIComponent(referenceId)}`,
            cancel_url: `${baseUrl}/?urontopay_status=cancelled&ref=${encodeURIComponent(referenceId)}`,
            customer_name: req.authUser!.displayName || 'Developer Mahir Member',
            customer_email: req.authUser!.email,
            webhook_url: `${baseUrl}/api/webhooks/urontopay`,
            metadata: { order_id: referenceId, uid: req.authUser!.uid },
          }),
          signal: AbortSignal.timeout(15000),
        });
        const data = (await apiResp.json().catch(() => ({}))) as Record<string, unknown>;
        const paymentUrl =
          typeof data.payment_url === 'string'
            ? data.payment_url
            : data.data && typeof (data.data as Record<string, unknown>).payment_url === 'string'
              ? String((data.data as Record<string, unknown>).payment_url)
              : '';
        if (!apiResp.ok || !paymentUrl || !paymentUrl.startsWith('https://')) {
          res.status(502).json({ error: typeof data.message === 'string' ? data.message : 'Payment gateway returned an invalid checkout URL.' });
          return;
        }
        const safeGatewayName = gw.gateway_name && gw.gateway_name !== 'Urontopay' ? gw.gateway_name : cfg.gatewayName;
        db.prepare(`
          INSERT INTO gateway_transactions (
            id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'pending', 'unverified', ?, ?)
        `).run(genId('gw'), referenceId, typeof data.transactionId === 'string' ? data.transactionId : '', req.authUser!.uid, req.authUser!.email, Number(amount.toFixed(2)), safeGatewayName, paymentUrl, nowIso());
        res.json({ referenceId, paymentUrl, amount: Number(amount.toFixed(2)), status: 'pending' });
        return;
      } catch {
        res.status(504).json({ error: 'Unable to reach payment gateway right now.' });
        return;
      }
    }

    const secretKey = decryptSecret(gw.secret_key_enc || '');
    const clientId = decryptSecret(gw.client_id_enc || '');
    const brandKey = decryptSecret(gw.brand_key_enc || '');
    if (!gw.create_url || !gw.create_url.startsWith('https://')) {
      res.status(503).json({
        error: `${gw.gateway_name} checkout endpoint URL is not configured. Please update it in Admin Panel -> Payment Gateways.`,
      });
      return;
    }

    const referenceId = `DM-GW-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const envBase = process.env.APP_URL && process.env.APP_URL.startsWith('http') ? process.env.APP_URL.replace(/\/$/, '') : '';
    const baseUrl = envBase || `${req.protocol}://${req.get('host')}`;
    const successUrl = `${baseUrl}/?urontopay_status=return&gateway=${encodeURIComponent(gw.id)}&ref=${encodeURIComponent(referenceId)}`;
    const cancelUrl = `${baseUrl}/?urontopay_status=cancelled&gateway=${encodeURIComponent(gw.id)}&ref=${encodeURIComponent(referenceId)}`;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (gw.provider_type === 'uddoktapay') {
        headers['RT-UDDOKTAPAY-API-KEY'] = secretKey;
      } else {
        if (secretKey) headers['Authorization'] = `Bearer ${secretKey}`;
        if (clientId) headers['CLIENT-ID'] = clientId;
        if (brandKey) headers['BRAND-KEY'] = brandKey;
      }

      const apiResp = await fetch(gw.create_url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          full_name: req.authUser!.displayName || 'Developer Mahir Member',
          customer_name: req.authUser!.displayName || 'Developer Mahir Member',
          email: req.authUser!.email,
          customer_email: req.authUser!.email,
          amount: Number(amount.toFixed(2)),
          redirect_url: successUrl,
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: { order_id: referenceId, uid: req.authUser!.uid, gateway_id: gw.id },
        }),
        signal: AbortSignal.timeout(15000),
      });

      const data = (await apiResp.json().catch(() => ({}))) as Record<string, unknown>;
      const paymentUrl =
        typeof data.payment_url === 'string'
          ? data.payment_url
          : typeof data.checkout_url === 'string'
            ? data.checkout_url
            : typeof data.url === 'string'
              ? data.url
              : '';

      if (!apiResp.ok || !paymentUrl || !paymentUrl.startsWith('https://')) {
        res.status(502).json({
          error: typeof data.message === 'string' ? data.message : `${gw.gateway_name} returned an invalid checkout response.`,
        });
        return;
      }

      db.prepare(`
        INSERT INTO gateway_transactions (
          id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at
        ) VALUES (?, ?, '', ?, ?, ?, 0, ?, 'pending', 'unverified', ?, ?)
      `).run(genId('gw'), referenceId, req.authUser!.uid, req.authUser!.email, Number(amount.toFixed(2)), gw.gateway_name, paymentUrl, nowIso());

      res.json({ referenceId, paymentUrl, amount: Number(amount.toFixed(2)), status: 'pending' });
    } catch {
      res.status(504).json({ error: `Unable to reach ${gw.gateway_name} checkout API.` });
    }
  });

  app.post('/api/payments/urontopay/verify', requireAuth, requireVerifiedAuth, async (req: AuthedRequest, res: Response) => {
    const referenceId = typeof req.body?.referenceId === 'string' ? req.body.referenceId.trim() : '';
    const transactionId = typeof req.body?.transactionId === 'string' ? req.body.transactionId.trim() : '';
    const outcomeHint = typeof req.body?.outcomeHint === 'string' ? req.body.outcomeHint : '';

    if (!referenceId) {
      res.status(400).json({ error: 'Payment reference ID is required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM gateway_transactions WHERE reference_id = ?')
      .get(referenceId) as
      | { uid: string; status: string; verification_status: string; amount: number; transaction_id: string }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Payment transaction record not found.' });
      return;
    }

    const userRow = db.prepare('SELECT role FROM users WHERE uid = ?').get(req.authUser!.uid) as { role: string } | undefined;
    const isAdmin = req.authUser!.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL || userRow?.role === 'admin';
    if (row.uid !== req.authUser!.uid && !isAdmin) {
      res.status(403).json({ error: 'You are not authorized to verify this transaction.' });
      return;
    }

    if (outcomeHint === 'cancelled' && row.status === 'pending' && !transactionId) {
      db.prepare(`
        UPDATE gateway_transactions
        SET status = 'cancelled', verification_status = 'rejected'
        WHERE reference_id = ? AND status = 'pending'
      `).run(referenceId);
      res.json({
        status: 'cancelled',
        verificationStatus: 'rejected',
        amount: row.amount,
        message: 'Payment was cancelled. Wallet balance unchanged.',
      });
      return;
    }

    try {
      const result = await verifyUrontopayServerSide(referenceId, transactionId);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Server-side payment verification failed.',
      });
    }
  });

  app.post('/api/webhooks/urontopay', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const transactionId =
        typeof body.transactionId === 'string'
          ? body.transactionId
          : typeof body.transaction_id === 'string'
            ? body.transaction_id
            : '';
      const metadata =
        body.metadata && typeof body.metadata === 'object'
          ? (body.metadata as Record<string, unknown>)
          : null;
      const referenceId = metadata && typeof metadata.order_id === 'string' ? metadata.order_id : '';

      if (!transactionId && !referenceId) {
        res.status(400).json({ error: 'Invalid payment webhook payload.' });
        return;
      }

      let matchedRef = referenceId;
      if (!matchedRef && transactionId) {
        const byTx = db
          .prepare('SELECT reference_id FROM gateway_transactions WHERE transaction_id = ?')
          .get(transactionId) as { reference_id: string } | undefined;
        matchedRef = byTx?.reference_id || '';
      }

      if (!matchedRef) {
        res.status(404).json({ error: 'Unknown transaction reference.' });
        return;
      }

      const result = await verifyUrontopayServerSide(matchedRef, transactionId);
      res.json({ ok: true, status: result.status, verificationStatus: result.verificationStatus });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook verification failed.' });
    }
  });

  // ===========================================================================
  // MANUAL DEPOSIT FALLBACK & WITHDRAWALS
  // ===========================================================================
  app.post('/api/deposits', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const { methodId, methodName, provider, amount, transactionId, senderNumber, note } = req.body || {};

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 1000000) {
      res.status(400).json({ error: 'Please enter a valid deposit amount in BDT.' });
      return;
    }
    const cleanTxId = typeof transactionId === 'string' ? transactionId.trim().toUpperCase() : '';
    if (!cleanTxId || cleanTxId.length < 4 || cleanTxId.length > 64 || !/^[A-Z0-9_-]+$/.test(cleanTxId)) {
      res.status(400).json({ error: 'Please enter a valid payment Transaction ID (4-64 alphanumeric characters).' });
      return;
    }
    const cleanMethodId = typeof methodId === 'string' ? methodId.trim() : 'manual';
    const cleanMethodName = typeof methodName === 'string' ? methodName.trim().slice(0, 80) : 'Manual Transfer';
    const cleanProvider = typeof provider === 'string' ? provider.trim().slice(0, 40) : 'bkash';
    const cleanSender = typeof senderNumber === 'string' ? senderNumber.trim().slice(0, 32) : '';
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';

    const duplicate = db.prepare('SELECT id FROM deposits WHERE transaction_id = ?').get(cleanTxId);
    if (duplicate) {
      res.status(409).json({ error: 'This Transaction ID has already been submitted. Duplicate deposits are blocked.' });
      return;
    }

    const id = genId('dep');
    const now = nowIso();
    db.prepare(`
      INSERT INTO deposits (id, uid, method_id, method_name, provider, amount, transaction_id, sender_number, note, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(id, uid, cleanMethodId, cleanMethodName, cleanProvider, parsedAmount, cleanTxId, cleanSender, cleanNote, now);

    addNotification(
      uid,
      'Deposit Submitted for Verification',
      `Your ৳${parsedAmount.toFixed(2)} ${cleanMethodName} deposit (TrxID: ${cleanTxId}) is pending verification.`,
      'deposit'
    );

    res.status(201).json({
      id,
      status: 'pending',
      message: 'Deposit submitted and queued for payment verification. Your wallet will be credited once verified.',
    });
  });

  app.post('/api/withdrawals', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const settings = db.prepare('SELECT withdrawal_enabled FROM referral_settings WHERE id = ?').get('default') as
      | { withdrawal_enabled: number }
      | undefined;
    if (!settings || settings.withdrawal_enabled !== 1) {
      res.status(403).json({ error: 'Wallet withdrawals are currently disabled by the administrator.' });
      return;
    }

    const uid = req.authUser!.uid;
    const { methodName, accountNumber, amount } = req.body || {};
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 50) {
      res.status(400).json({ error: 'Minimum withdrawal amount is ৳50.' });
      return;
    }
    const cleanMethod = typeof methodName === 'string' ? methodName.trim().slice(0, 60) : '';
    const cleanAccount = typeof accountNumber === 'string' ? accountNumber.trim().slice(0, 40) : '';
    if (!cleanMethod || !cleanAccount) {
      res.status(400).json({ error: 'Method and account number are required.' });
      return;
    }

    const now = nowIso();
    const id = genId('wd');
    try {
      const tx = db.transaction(() => {
        const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(uid) as { balance: number };
        if (!wallet || wallet.balance < parsedAmount) {
          throw new Error('INSUFFICIENT_BALANCE');
        }
        const newBal = Number((wallet.balance - parsedAmount).toFixed(2));
        db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE uid = ?').run(newBal, now, uid);
        db.prepare(`
          INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
          VALUES (?, ?, 'withdrawal', ?, ?, ?, ?, ?, ?)
        `).run(genId('tx'), uid, -parsedAmount, wallet.balance, newBal, id, `Withdrawal request via ${cleanMethod}`, now);
        db.prepare(`
          INSERT INTO withdrawals (id, uid, method_name, account_number, amount, status, created_at)
          VALUES (?, ?, ?, ?, ?, 'pending', ?)
        `).run(id, uid, cleanMethod, cleanAccount, parsedAmount, now);
      });
      tx();
      res.status(201).json({ id, status: 'pending' });
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
        res.status(400).json({ error: 'Insufficient wallet balance for withdrawal.' });
        return;
      }
      res.status(500).json({ error: 'Failed to submit withdrawal request.' });
    }
  });

  app.post('/api/purchases/buy', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const now = nowIso();
    try {
      const result = db.transaction(() => {
        const product = db
          .prepare('SELECT * FROM product_catalog_sync WHERE product_id = ?')
          .get(productId) as
          | {
              product_id: string;
              title: string;
              project_name: string;
              product_type: string;
              thumbnail_url: string;
              regular_price: number;
              discount_price: number;
              is_free: number;
              status: string;
              repeat_purchase_allowed: number;
            }
          | undefined;

        if (!product || product.status !== 'active') {
          return { ok: false as const, statusCode: 404, error: 'Product is not available for purchase.' };
        }

        const existingPurchase = db
          .prepare("SELECT id, order_code FROM purchases WHERE uid = ? AND product_id = ? AND status = 'completed'")
          .get(uid, productId) as { id: string; order_code: string } | undefined;

        if (existingPurchase && product.repeat_purchase_allowed !== 1) {
          return {
            ok: true as const,
            alreadyOwned: true,
            orderCode: existingPurchase.order_code,
            amountPaid: 0,
            newBalance: (db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(uid) as { balance: number }).balance,
          };
        }

        const price = product.is_free === 1
          ? 0
          : Math.max(0, Number(product.discount_price > 0 && product.discount_price < product.regular_price ? product.discount_price : product.regular_price));

        const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(uid) as { balance: number };
        if (!wallet || wallet.balance < price) {
          const currentBalance = wallet?.balance ?? 0;
          return {
            ok: false as const,
            statusCode: 402,
            code: 'INSUFFICIENT_BALANCE',
            error: `Insufficient wallet balance. Required ৳${price.toFixed(2)}, available ৳${currentBalance.toFixed(2)}.`,
            requiredAmount: price,
            currentBalance,
            shortfall: Number((price - currentBalance).toFixed(2)),
          };
        }

        const newBalance = Number((wallet.balance - price).toFixed(2));
        const purchaseId = genId('pur');
        const orderCode = `DM-ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        if (price > 0) {
          db.prepare(`
            UPDATE wallets
            SET balance = ?, total_spent = total_spent + ?, updated_at = ?
            WHERE uid = ?
          `).run(newBalance, price, now, uid);

          db.prepare(`
            INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
            VALUES (?, ?, 'purchase', ?, ?, ?, ?, ?, ?)
          `).run(genId('tx'), uid, -price, wallet.balance, newBalance, orderCode, `Purchased ${product.title}`, now);
        }

        db.prepare(`
          INSERT INTO purchases (id, order_code, uid, product_id, product_title, project_name, product_type, thumbnail_url, amount_paid, unlock_method, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)
        `).run(
          purchaseId,
          orderCode,
          uid,
          productId,
          product.title,
          product.project_name || 'DEVELOPER MAHIR',
          product.product_type,
          product.thumbnail_url || '',
          price,
          price === 0 ? 'free' : 'wallet',
          now
        );

        addNotification(
          uid,
          'Purchase Confirmed',
          `${product.title} (${orderCode}) is now unlocked in My Purchases.`,
          'purchase'
        );

        if (price > 0) {
          processReferralQualification(uid, price, now);
        }

        return {
          ok: true as const,
          alreadyOwned: false,
          orderCode,
          amountPaid: price,
          newBalance,
        };
      })();

      if (!result.ok) {
        res.status(result.statusCode).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Purchase error:', err);
      res.status(500).json({ error: 'Purchase transaction failed safely without charging your wallet.' });
    }
  });

  app.post('/api/purchases/claim-free', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    const product = db.prepare('SELECT * FROM product_catalog_sync WHERE product_id = ?').get(productId) as
      | { product_id: string; title: string; project_name: string; product_type: string; thumbnail_url: string; is_free: number; status: string }
      | undefined;
    if (!product || product.status !== 'active' || product.is_free !== 1) {
      res.status(400).json({ error: 'This product is not eligible for free claiming.' });
      return;
    }
    const existing = db
      .prepare("SELECT order_code FROM purchases WHERE uid = ? AND product_id = ? AND status = 'completed'")
      .get(uid, productId) as { order_code: string } | undefined;
    if (existing) {
      res.json({ ok: true, orderCode: existing.order_code, alreadyOwned: true });
      return;
    }
    const orderCode = `DM-FREE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO purchases (id, order_code, uid, product_id, product_title, project_name, product_type, thumbnail_url, amount_paid, unlock_method, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'free', 'completed', ?)
    `).run(
      genId('pur'),
      orderCode,
      uid,
      productId,
      product.title,
      product.project_name || 'DEVELOPER MAHIR',
      product.product_type,
      product.thumbnail_url || '',
      nowIso()
    );
    res.json({ ok: true, orderCode, alreadyOwned: false });
  });

  app.post('/api/ads/start-session', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const {
      campaignId,
      productId,
      providerName,
      supportsRewarded,
      adFormat,
      dailyUserLimit,
      startDate,
      endDate,
    } = req.body || {};

    if (supportsRewarded !== true || adFormat !== 'rewarded') {
      res.status(400).json({
        error: 'Policy enforcement: Only approved rewarded-ad formats may grant product unlocks or rewards.',
      });
      return;
    }

    const today = nowIso().slice(0, 10);
    if (startDate && typeof startDate === 'string' && today < startDate) {
      res.status(400).json({ error: 'This rewarded campaign has not started yet.' });
      return;
    }
    if (endDate && typeof endDate === 'string' && today > endDate) {
      res.status(400).json({ error: 'This rewarded campaign has expired.' });
      return;
    }

    const dailyStat = db.prepare('SELECT views_count FROM ad_daily_stats WHERE uid = ? AND day_key = ?').get(uid, today) as
      | { views_count: number }
      | undefined;
    const limit = Number(dailyUserLimit || 50);
    if (dailyStat && dailyStat.views_count >= limit) {
      res.status(429).json({ error: `Daily rewarded ad limit (${limit}) reached. Try again tomorrow.` });
      return;
    }

    if (productId) {
      const prod = db.prepare('SELECT ad_unlock_enabled, status FROM product_catalog_sync WHERE product_id = ?').get(productId) as
        | { ad_unlock_enabled: number; status: string }
        | undefined;
      if (!prod || prod.status !== 'active' || prod.ad_unlock_enabled !== 1) {
        res.status(400).json({ error: 'This product is not configured for rewarded ad unlocking.' });
        return;
      }
    }

    const nonce = crypto.randomBytes(12).toString('hex');
    const issuedAt = Date.now();
    const minDurationSec = 10;
    db.prepare(`
      INSERT INTO ad_sessions (nonce, uid, campaign_id, product_id, provider_name, issued_at, min_duration_sec, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'issued')
    `).run(nonce, uid, String(campaignId || 'reward_center'), String(productId || ''), String(providerName || 'Monetag'), issuedAt, minDurationSec);

    const sessionToken = signRewardNonce({
      nonce,
      uid,
      campaignId: String(campaignId || 'reward_center'),
      productId: String(productId || ''),
      issuedAt,
    });

    res.json({ sessionToken, minDurationSec, issuedAt });
  });

  app.post('/api/ads/complete-session', requireAuth, requireVerifiedAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const { sessionToken } = req.body || {};
    if (typeof sessionToken !== 'string') {
      res.status(400).json({ error: 'Missing rewarded session verification token.' });
      return;
    }

    const decoded = verifyRewardToken(sessionToken);
    if (!decoded || decoded.uid !== uid) {
      res.status(403).json({ error: 'Invalid or tampered rewarded ad session token.' });
      return;
    }

    const session = db.prepare('SELECT * FROM ad_sessions WHERE nonce = ? AND uid = ?').get(decoded.nonce, uid) as
      | {
          nonce: string;
          product_id: string;
          provider_name: string;
          issued_at: number;
          min_duration_sec: number;
          status: string;
        }
      | undefined;

    if (!session || session.status !== 'issued') {
      res.status(409).json({ error: 'Rewarded session already claimed or invalid.' });
      return;
    }

    const elapsedSec = (Date.now() - session.issued_at) / 1000;
    if (elapsedSec < session.min_duration_sec) {
      res.status(400).json({
        error: `Ad viewing not yet completed (${Math.ceil(session.min_duration_sec - elapsedSec)}s remaining).`,
      });
      return;
    }

    const now = nowIso();
    const today = now.slice(0, 10);

    const outcome = db.transaction(() => {
      db.prepare("UPDATE ad_sessions SET status = 'completed', completed_at = ? WHERE nonce = ?").run(Date.now(), session.nonce);
      db.prepare(`
        INSERT INTO ad_daily_stats (uid, day_key, views_count)
        VALUES (?, ?, 1)
        ON CONFLICT(uid, day_key) DO UPDATE SET views_count = views_count + 1
      `).run(uid, today);

      let viewsCompleted = 0;
      let requiredViews = 0;
      let unlocked = false;
      let orderCode: string | null = null;

      if (session.product_id) {
        const prod = db.prepare('SELECT * FROM product_catalog_sync WHERE product_id = ?').get(session.product_id) as
          | { product_id: string; title: string; project_name: string; product_type: string; thumbnail_url: string; required_ad_views: number }
          | undefined;

        if (prod) {
          requiredViews = Math.max(1, prod.required_ad_views);
          const cur = db
            .prepare('SELECT views_completed, unlocked FROM ad_progress WHERE uid = ? AND product_id = ?')
            .get(uid, session.product_id) as { views_completed: number; unlocked: number } | undefined;

          viewsCompleted = (cur?.views_completed ?? 0) + 1;
          unlocked = cur?.unlocked === 1 || viewsCompleted >= requiredViews;

          db.prepare(`
            INSERT INTO ad_progress (uid, product_id, views_completed, last_view_at, unlocked)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(uid, product_id) DO UPDATE SET
              views_completed = ?,
              last_view_at = ?,
              unlocked = ?
          `).run(
            uid,
            session.product_id,
            viewsCompleted,
            now,
            unlocked ? 1 : 0,
            viewsCompleted,
            now,
            unlocked ? 1 : 0
          );

          if (unlocked) {
            const existingOrder = db
              .prepare("SELECT order_code FROM purchases WHERE uid = ? AND product_id = ? AND status = 'completed'")
              .get(uid, session.product_id) as { order_code: string } | undefined;
            if (!existingOrder) {
              orderCode = `DM-AD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
              db.prepare(`
                INSERT INTO purchases (id, order_code, uid, product_id, product_title, project_name, product_type, thumbnail_url, amount_paid, unlock_method, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'rewarded_ads', 'completed', ?)
              `).run(
                genId('pur'),
                orderCode,
                uid,
                prod.product_id,
                prod.title,
                prod.project_name || 'DEVELOPER MAHIR',
                prod.product_type,
                prod.thumbnail_url || '',
                now
              );

              addNotification(
                uid,
                'Product Unlocked via Rewarded Ads',
                `${prod.title} has been unlocked after ${requiredViews} verified rewarded views.`,
                'product'
              );
            } else {
              orderCode = existingOrder.order_code;
            }
          }
        }
      }

      return { viewsCompleted, requiredViews, unlocked, orderCode };
    })();

    res.json({ ok: true, ...outcome });
  });

  app.get('/api/products/:id/access', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const productId = req.params.id;
    const userRow = db.prepare('SELECT role FROM users WHERE uid = ?').get(uid) as { role: string } | undefined;
    const isAdmin =
      (req.authUser!.emailVerified && req.authUser!.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) ||
      userRow?.role === 'admin';

    const purchase = db
      .prepare("SELECT * FROM purchases WHERE uid = ? AND product_id = ? AND status = 'completed' ORDER BY created_at DESC LIMIT 1")
      .get(uid, productId) as { order_code: string; unlock_method: string } | undefined;

    if (!purchase && !isAdmin) {
      res.status(403).json({ error: 'Purchase or unlock required before accessing private deliverables.' });
      return;
    }

    const secret = db.prepare('SELECT * FROM product_secrets WHERE product_id = ?').get(productId) as
      | {
          prompt_content: string;
          license_key_template: string;
          private_file_name: string;
          private_file_path: string;
          private_file_size: string;
          instructions: string;
        }
      | undefined;

    res.json({
      unlocked: true,
      unlockMethod: purchase?.unlock_method || 'admin_preview',
      orderCode: purchase?.order_code || 'ADMIN-PREVIEW',
      promptContent: secret?.prompt_content || null,
      licenseKey: secret?.license_key_template
        ? `${secret.license_key_template}-${crypto.createHash('sha256').update(`${uid}:${productId}`).digest('hex').slice(0, 8).toUpperCase()}`
        : null,
      hasFile: Boolean(secret?.private_file_path && fs.existsSync(secret.private_file_path)),
      fileName: secret?.private_file_name || null,
      fileSize: secret?.private_file_size || null,
      instructions: secret?.instructions || null,
    });
  });

  app.get('/api/products/:id/download', requireAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.authUser!.uid;
    const productId = req.params.id;
    const userRow = db.prepare('SELECT role FROM users WHERE uid = ?').get(uid) as { role: string } | undefined;
    const isAdmin =
      (req.authUser!.emailVerified && req.authUser!.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) ||
      userRow?.role === 'admin';

    const purchase = db
      .prepare("SELECT id FROM purchases WHERE uid = ? AND product_id = ? AND status = 'completed'")
      .get(uid, productId);

    if (!purchase && !isAdmin) {
      res.status(403).json({ error: 'Unauthorized download attempt. Please purchase or unlock first.' });
      return;
    }

    const secret = db.prepare('SELECT private_file_name, private_file_path, private_mime_type FROM product_secrets WHERE product_id = ?').get(productId) as
      | { private_file_name: string; private_file_path: string; private_mime_type: string }
      | undefined;

    if (!secret || !secret.private_file_path) {
      res.status(404).json({ error: 'No downloadable file is attached to this product.' });
      return;
    }

    const resolvedPath = path.resolve(secret.private_file_path);
    if (!resolvedPath.startsWith(PRIVATE_FILES_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'File resource not found on server.' });
      return;
    }

    res.setHeader('Content-Disposition', `attachment; filename="${secret.private_file_name.replace(/"/g, '')}"`);
    res.setHeader('Content-Type', secret.private_mime_type || 'application/octet-stream');
    fs.createReadStream(resolvedPath).pipe(res);
  });

  app.post('/api/support/tickets', requireAuth, (req: AuthedRequest, res: Response) => {
    const { subject, message } = req.body || {};
    const cleanSubject = typeof subject === 'string' ? subject.trim().slice(0, 120) : '';
    const cleanMsg = typeof message === 'string' ? message.trim().slice(0, 2000) : '';
    if (cleanSubject.length < 3 || cleanMsg.length < 5) {
      res.status(400).json({ error: 'Please provide a clear subject and message.' });
      return;
    }
    const id = genId('tkt');
    const now = nowIso();
    db.prepare(`
      INSERT INTO support_tickets (id, uid, email, subject, message, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'open', ?, ?)
    `).run(id, req.authUser!.uid, req.authUser!.email, cleanSubject, cleanMsg, now, now);
    res.status(201).json({ id, status: 'open' });
  });

  // ===========================================================================
  // ADMIN API ROUTES
  // ===========================================================================
  app.get('/api/admin/gateway/urontopay', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.json(getPublicUrontopayStatus());
  });

  app.put('/api/admin/gateway/urontopay', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { gatewayName, enabled, mode, minDeposit, maxDeposit, clientId, secretKey, brandKey } = req.body || {};
    const existing = db.prepare('SELECT * FROM gateway_configs WHERE id = ?').get('urontopay') as
      | { gateway_name?: string; client_id_enc: string; secret_key_enc: string; brand_key_enc: string }
      | undefined;

    const cleanGatewayName =
      typeof gatewayName === 'string' && gatewayName.trim()
        ? gatewayName.trim().slice(0, 80)
        : existing?.gateway_name && existing.gateway_name !== 'Urontopay'
          ? existing.gateway_name
          : 'Instant Auto Pay';

    const nextClientEnc =
      typeof clientId === 'string' && clientId.trim()
        ? encryptSecret(clientId.trim())
        : existing?.client_id_enc || '';
    const nextSecretEnc =
      typeof secretKey === 'string' && secretKey.trim()
        ? encryptSecret(secretKey.trim())
        : existing?.secret_key_enc || '';
    const nextBrandEnc =
      typeof brandKey === 'string' && brandKey.trim()
        ? encryptSecret(brandKey.trim())
        : existing?.brand_key_enc || '';

    const cleanMin = Math.max(1, Number(minDeposit || 10));
    const cleanMax = Math.max(cleanMin, Number(maxDeposit || 50000));
    const now = nowIso();

    db.prepare(`
      INSERT INTO gateway_configs (
        id, gateway_name, enabled, mode, min_deposit, max_deposit, client_id_enc, secret_key_enc, brand_key_enc, updated_at
      ) VALUES ('urontopay', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        gateway_name = excluded.gateway_name,
        enabled = excluded.enabled,
        mode = excluded.mode,
        min_deposit = excluded.min_deposit,
        max_deposit = excluded.max_deposit,
        client_id_enc = excluded.client_id_enc,
        secret_key_enc = excluded.secret_key_enc,
        brand_key_enc = excluded.brand_key_enc,
        updated_at = excluded.updated_at
    `).run(
      cleanGatewayName,
      enabled ? 1 : 0,
      mode === 'test' ? 'test' : 'live',
      cleanMin,
      cleanMax,
      nextClientEnc,
      nextSecretEnc,
      nextBrandEnc,
      now
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPDATE_PRIMARY_GATEWAY', 'gateway', 'urontopay', {
      gatewayName: cleanGatewayName,
      enabled: Boolean(enabled),
      mode: mode === 'test' ? 'test' : 'live',
      minDeposit: cleanMin,
      maxDeposit: cleanMax,
      updatedCredentials: Boolean(clientId || secretKey || brandKey),
    });

    res.json(getPublicUrontopayStatus());
  });

  app.get('/api/admin/gateway/transactions', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const rows =
      statusFilter === 'all'
        ? db
            .prepare(`
              SELECT id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at, verified_at
              FROM gateway_transactions ORDER BY created_at DESC LIMIT 200
            `)
            .all()
        : db
            .prepare(`
              SELECT id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, checkout_url, created_at, verified_at
              FROM gateway_transactions WHERE status = ? ORDER BY created_at DESC LIMIT 200
            `)
            .all(statusFilter);
    res.json({ transactions: rows });
  });

  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    const users = db.prepare(`
      SELECT u.*, w.balance, w.total_deposited, w.total_spent, w.total_referral_earned
      FROM users u
      LEFT JOIN wallets w ON w.uid = u.uid
      ORDER BY u.created_at DESC
      LIMIT 1000
    `).all();
    const deposits = db.prepare(`
      SELECT d.*, u.email as user_email, u.display_name as user_name, u.account_id
      FROM deposits d
      LEFT JOIN users u ON u.uid = d.uid
      ORDER BY d.created_at DESC
      LIMIT 500
    `).all();
    const gatewayTransactions = db.prepare(`
      SELECT id, reference_id, transaction_id, uid, user_email, amount, paid_amount, gateway, status, verification_status, created_at, verified_at
      FROM gateway_transactions
      ORDER BY created_at DESC
      LIMIT 500
    `).all();
    const transactions = db.prepare(`
      SELECT t.*, u.email as user_email, u.account_id
      FROM wallet_transactions t
      LEFT JOIN users u ON u.uid = t.uid
      ORDER BY t.created_at DESC
      LIMIT 500
    `).all();
    const purchases = db.prepare(`
      SELECT p.*, u.email as user_email, u.account_id
      FROM purchases p
      LEFT JOIN users u ON u.uid = p.uid
      ORDER BY p.created_at DESC
      LIMIT 500
    `).all();
    const referrals = db.prepare(`
      SELECT r.*, ru.email as referrer_email, du.email as referred_email
      FROM referrals r
      LEFT JOIN users ru ON ru.uid = r.referrer_uid
      LEFT JOIN users du ON du.uid = r.referred_uid
      ORDER BY r.created_at DESC
      LIMIT 500
    `).all();
    const referralSettings = db.prepare('SELECT * FROM referral_settings WHERE id = ?').get('default');
    const adSessionsCount = (db.prepare("SELECT COUNT(*) as cnt FROM ad_sessions WHERE status = 'completed'").get() as { cnt: number }).cnt;
    const adUnlockedCount = (db.prepare("SELECT COUNT(*) as cnt FROM purchases WHERE unlock_method = 'rewarded_ads'").get() as { cnt: number }).cnt;
    const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 250').all();
    const tickets = db.prepare('SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 200').all();
    const gatewayRows = db.prepare('SELECT * FROM gateway_configs ORDER BY is_default DESC, gateway_name ASC').all() as GatewayRecord[];
    const productFilesRows = db.prepare('SELECT product_id, private_file_name, private_file_size, private_file_path FROM product_secrets').all() as Array<{
      product_id: string;
      private_file_name: string;
      private_file_size: string;
      private_file_path: string;
    }>;
    const productFiles: Record<string, { fileName: string; fileSize: string; hasFile: boolean }> = {};
    for (const row of productFilesRows) {
      productFiles[row.product_id] = {
        fileName: row.private_file_name || '',
        fileSize: row.private_file_size || '',
        hasFile: Boolean(row.private_file_path && fs.existsSync(row.private_file_path)),
      };
    }

    res.json({
      users,
      deposits,
      gatewayTransactions,
      transactions,
      purchases,
      referrals,
      referralSettings,
      depositBonus: getDepositBonusRule(),
      appRelease: getPublicAppRelease(),
      gateways: gatewayRows.map((g) => mapGatewayPublic(g, true)),
      productFiles,
      adMetrics: {
        completedViews: adSessionsCount,
        rewardedUnlocks: adUnlockedCount,
      },
      auditLogs,
      tickets,
    });
  });

  app.post('/api/admin/catalog/sync-product', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const {
      id,
      title,
      projectName,
      productType,
      thumbnailUrl,
      regularPrice,
      discountPrice,
      isFree,
      adUnlockEnabled,
      requiredAdViews,
      status,
      repeatPurchaseAllowed,
      promptContent,
      licenseKeyTemplate,
      instructions,
    } = req.body || {};

    if (!id || typeof id !== 'string') {
      res.status(400).json({ error: 'Product ID is required.' });
      return;
    }

    const now = nowIso();
    db.prepare(`
      INSERT INTO product_catalog_sync (
        product_id, title, project_name, product_type, thumbnail_url, regular_price, discount_price,
        is_free, ad_unlock_enabled, required_ad_views, status, repeat_purchase_allowed, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(product_id) DO UPDATE SET
        title = excluded.title,
        project_name = excluded.project_name,
        product_type = excluded.product_type,
        thumbnail_url = excluded.thumbnail_url,
        regular_price = excluded.regular_price,
        discount_price = excluded.discount_price,
        is_free = excluded.is_free,
        ad_unlock_enabled = excluded.ad_unlock_enabled,
        required_ad_views = excluded.required_ad_views,
        status = excluded.status,
        repeat_purchase_allowed = excluded.repeat_purchase_allowed,
        updated_at = excluded.updated_at
    `).run(
      id,
      String(title || 'Untitled Product'),
      String(projectName || 'DEVELOPER MAHIR'),
      String(productType || 'digital'),
      String(thumbnailUrl || ''),
      Number(regularPrice || 0),
      Number(discountPrice || 0),
      isFree ? 1 : 0,
      adUnlockEnabled ? 1 : 0,
      Number(requiredAdViews || 0),
      String(status || 'active'),
      repeatPurchaseAllowed ? 1 : 0,
      now
    );

    if (promptContent !== undefined || licenseKeyTemplate !== undefined || instructions !== undefined) {
      db.prepare(`
        INSERT INTO product_secrets (product_id, prompt_content, license_key_template, instructions, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(product_id) DO UPDATE SET
          prompt_content = COALESCE(?, prompt_content),
          license_key_template = COALESCE(?, license_key_template),
          instructions = COALESCE(?, instructions),
          updated_at = excluded.updated_at
      `).run(
        id,
        typeof promptContent === 'string' ? promptContent : '',
        typeof licenseKeyTemplate === 'string' ? licenseKeyTemplate : '',
        typeof instructions === 'string' ? instructions : '',
        now,
        typeof promptContent === 'string' ? promptContent : null,
        typeof licenseKeyTemplate === 'string' ? licenseKeyTemplate : null,
        typeof instructions === 'string' ? instructions : null
      );
    }

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'SYNC_PRODUCT', 'product', id, {
      title,
      regularPrice,
      discountPrice,
    });
    res.json({ ok: true });
  });

  app.get('/api/admin/products/:id/secret', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const secret = db.prepare('SELECT * FROM product_secrets WHERE product_id = ?').get(req.params.id) as
      | { private_file_path?: string; private_file_name?: string; private_file_size?: string }
      | undefined;
    res.json({
      secret: secret
        ? {
            ...secret,
            has_file: Boolean(secret.private_file_path && fs.existsSync(secret.private_file_path)),
          }
        : null,
    });
  });

  app.get('/api/admin/products/:id/download', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const productId = req.params.id;
    const secret = db.prepare('SELECT private_file_name, private_file_path, private_mime_type FROM product_secrets WHERE product_id = ?').get(productId) as
      | { private_file_name: string; private_file_path: string; private_mime_type: string }
      | undefined;

    if (!secret || !secret.private_file_path) {
      res.status(404).json({ error: 'No uploaded asset file attached to this product yet.' });
      return;
    }
    const resolvedPath = path.resolve(secret.private_file_path);
    if (!resolvedPath.startsWith(PRIVATE_FILES_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Product file not found on server.' });
      return;
    }
    res.setHeader('Content-Disposition', `attachment; filename="${(secret.private_file_name || 'asset').replace(/"/g, '')}"`);
    res.setHeader('Content-Type', secret.private_mime_type || 'application/octet-stream');
    fs.createReadStream(resolvedPath).pipe(res);
  });

  app.post(
    '/api/admin/products/:id/upload-file',
    requireAuth,
    requireAdmin,
    upload.single('file'),
    (req: AuthedRequest, res: Response) => {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded.' });
        return;
      }
      const productId = req.params.id;
      const sizeKb = req.file.size / 1024;
      const formattedSize =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;
      const now = nowIso();

      db.prepare(`
        INSERT INTO product_secrets (
          product_id, private_file_name, private_file_path, private_file_size, private_mime_type, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(product_id) DO UPDATE SET
          private_file_name = excluded.private_file_name,
          private_file_path = excluded.private_file_path,
          private_file_size = excluded.private_file_size,
          private_mime_type = excluded.private_mime_type,
          updated_at = excluded.updated_at
      `).run(
        productId,
        req.file.originalname,
        req.file.path,
        formattedSize,
        req.file.mimetype || 'application/octet-stream',
        now
      );

      writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPLOAD_PRIVATE_FILE', 'product', productId, {
        fileName: req.file.originalname,
        fileSize: formattedSize,
      });

      res.json({
        ok: true,
        fileName: req.file.originalname,
        fileSize: formattedSize,
      });
    }
  );

  app.delete('/api/admin/catalog/product/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const productId = req.params.id;
    db.prepare('DELETE FROM product_catalog_sync WHERE product_id = ?').run(productId);
    db.prepare('DELETE FROM product_secrets WHERE product_id = ?').run(productId);
    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'DELETE_PRODUCT', 'product', productId, {});
    res.json({ ok: true });
  });

  app.post('/api/admin/deposits/:id/review', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const depositId = req.params.id;
    const { decision, reviewNote } = req.body || {};
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: "Decision must be 'approved' or 'rejected'." });
      return;
    }

    const now = nowIso();
    try {
      const outcome = db.transaction(() => {
        const dep = db.prepare('SELECT * FROM deposits WHERE id = ?').get(depositId) as
          | { id: string; uid: string; amount: number; status: string; transaction_id: string; method_name: string }
          | undefined;
        if (!dep) return { ok: false as const, statusCode: 404, error: 'Deposit record not found.' };
        if (dep.status !== 'pending') {
          return { ok: false as const, statusCode: 409, error: `Deposit already ${dep.status}.` };
        }

        db.prepare(`
          UPDATE deposits SET status = ?, reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?
        `).run(decision, req.authUser!.email, String(reviewNote || ''), now, depositId);

        if (decision === 'approved') {
          const bonusCalc = calculateDepositBonus(dep.amount);
          const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(dep.uid) as { balance: number };
          const afterDepBal = Number((wallet.balance + dep.amount).toFixed(2));
          const bonusAmt = bonusCalc.eligible ? bonusCalc.bonusAmount : 0;
          const finalBal = Number((afterDepBal + bonusAmt).toFixed(2));
          const totalCredited = Number((dep.amount + bonusAmt).toFixed(2));

          db.prepare(`
            UPDATE wallets SET balance = ?, total_deposited = total_deposited + ?, updated_at = ? WHERE uid = ?
          `).run(finalBal, totalCredited, now, dep.uid);
          db.prepare(`
            INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
            VALUES (?, ?, 'deposit', ?, ?, ?, ?, ?, ?)
          `).run(
            genId('tx'),
            dep.uid,
            dep.amount,
            wallet.balance,
            afterDepBal,
            dep.transaction_id,
            `Verified ${dep.method_name} deposit`,
            now
          );
          if (bonusAmt > 0) {
            db.prepare(`
              INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
              VALUES (?, ?, 'deposit_bonus', ?, ?, ?, ?, ?, ?)
            `).run(
              genId('tx'),
              dep.uid,
              bonusAmt,
              afterDepBal,
              finalBal,
              dep.transaction_id,
              `${bonusCalc.title} (+${bonusCalc.bonusPercent}%)`,
              now
            );
          }
          addNotification(
            dep.uid,
            'Deposit Approved',
            bonusAmt > 0
              ? `৳${dep.amount.toFixed(2)} + ৳${bonusAmt.toFixed(2)} deposit bonus (${bonusCalc.bonusPercent}%) credited (TrxID: ${dep.transaction_id}).`
              : `৳${dep.amount.toFixed(2)} has been credited to your wallet (TrxID: ${dep.transaction_id}).`,
            'deposit'
          );
        } else {
          addNotification(
            dep.uid,
            'Deposit Rejected',
            `Your ৳${dep.amount.toFixed(2)} deposit (TrxID: ${dep.transaction_id}) was declined. ${reviewNote || ''}`,
            'deposit'
          );
        }

        writeAuditLog(req.authUser!.uid, req.authUser!.email, `DEPOSIT_${decision.toUpperCase()}`, 'deposit', depositId, {
          amount: dep.amount,
          userId: dep.uid,
          reviewNote: reviewNote || '',
        });
        return { ok: true as const };
      })();

      if (!outcome.ok) {
        res.status(outcome.statusCode).json(outcome);
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to process deposit review.' });
    }
  });

  app.post('/api/admin/wallet/adjust', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { uid, amount, reason } = req.body || {};
    const parsedAmount = Number(amount);
    if (!uid || !Number.isFinite(parsedAmount) || parsedAmount === 0) {
      res.status(400).json({ error: 'Valid target user ID and non-zero adjustment amount are required.' });
      return;
    }
    const cleanReason = typeof reason === 'string' ? reason.trim() : '';
    if (cleanReason.length < 3) {
      res.status(400).json({ error: 'An audit reason (min 3 characters) is required for wallet adjustments.' });
      return;
    }

    const now = nowIso();
    try {
      const result = db.transaction(() => {
        const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(uid) as { balance: number } | undefined;
        if (!wallet) return { ok: false as const, error: 'User wallet not found.' };
        const newBal = Number((wallet.balance + parsedAmount).toFixed(2));
        if (newBal < 0) return { ok: false as const, error: 'Adjustment would cause negative wallet balance.' };

        db.prepare('UPDATE wallets SET balance = ?, updated_at = ? WHERE uid = ?').run(newBal, now, uid);
        const refId = genId('adj');
        db.prepare(`
          INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
          VALUES (?, ?, 'admin_adjustment', ?, ?, ?, ?, ?, ?)
        `).run(genId('tx'), uid, parsedAmount, wallet.balance, newBal, refId, `Admin adjustment: ${cleanReason}`, now);

        writeAuditLog(req.authUser!.uid, req.authUser!.email, 'WALLET_ADJUSTMENT', 'wallet', uid, {
          amount: parsedAmount,
          reason: cleanReason,
          balanceBefore: wallet.balance,
          balanceAfter: newBal,
        });
        return { ok: true as const, newBalance: newBal };
      })();
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Wallet adjustment failed.' });
    }
  });

  app.post('/api/admin/users/:uid/toggle-ban', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const targetUid = req.params.uid;
    if (targetUid === req.authUser!.uid) {
      res.status(400).json({ error: 'Cannot suspend your own administrator account.' });
      return;
    }
    const user = db.prepare('SELECT is_banned, email FROM users WHERE uid = ?').get(targetUid) as
      | { is_banned: number; email: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextBanned = user.is_banned === 1 ? 0 : 1;
    db.prepare('UPDATE users SET is_banned = ?, updated_at = ? WHERE uid = ?').run(nextBanned, nowIso(), targetUid);
    writeAuditLog(req.authUser!.uid, req.authUser!.email, nextBanned ? 'BAN_USER' : 'UNBAN_USER', 'user', targetUid, {
      email: user.email,
    });
    res.json({ ok: true, isBanned: nextBanned === 1 });
  });

  app.put('/api/admin/referral-settings', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const {
      enabled,
      rewardAmount,
      minQualifyingPurchase,
      maxRewardsPerUser,
      autoApprove,
      withdrawalEnabled,
      campaignStart,
      campaignEnd,
    } = req.body || {};

    const now = nowIso();
    db.prepare(`
      UPDATE referral_settings
      SET enabled = ?, reward_amount = ?, min_qualifying_purchase = ?, max_rewards_per_user = ?,
          auto_approve = ?, withdrawal_enabled = ?, campaign_start = ?, campaign_end = ?, updated_at = ?
      WHERE id = 'default'
    `).run(
      enabled ? 1 : 0,
      Math.max(0, Number(rewardAmount || 0)),
      Math.max(0, Number(minQualifyingPurchase || 0)),
      Math.max(1, Number(maxRewardsPerUser || 100)),
      autoApprove ? 1 : 0,
      withdrawalEnabled ? 1 : 0,
      String(campaignStart || ''),
      String(campaignEnd || ''),
      now
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPDATE_REFERRAL_SETTINGS', 'referral_settings', 'default', {
      enabled,
      rewardAmount,
      minQualifyingPurchase,
      autoApprove,
      withdrawalEnabled,
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/referrals/:id/review', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const refId = req.params.id;
    const { decision } = req.body || {};
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    const now = nowIso();
    const outcome = db.transaction(() => {
      const ref = db.prepare('SELECT * FROM referrals WHERE id = ?').get(refId) as
        | { id: string; referrer_uid: string; reward_amount: number; status: string }
        | undefined;
      if (!ref) return { ok: false as const, error: 'Referral not found.' };
      if (ref.status !== 'pending') return { ok: false as const, error: 'Referral already finalized.' };

      db.prepare('UPDATE referrals SET status = ?, approved_at = ? WHERE id = ?').run(decision, now, refId);
      if (decision === 'approved' && ref.reward_amount > 0) {
        const wallet = db.prepare('SELECT balance FROM wallets WHERE uid = ?').get(ref.referrer_uid) as { balance: number };
        const newBal = Number((wallet.balance + ref.reward_amount).toFixed(2));
        db.prepare('UPDATE wallets SET balance = ?, total_referral_earned = total_referral_earned + ?, updated_at = ? WHERE uid = ?').run(
          newBal,
          ref.reward_amount,
          now,
          ref.referrer_uid
        );
        db.prepare(`
          INSERT INTO wallet_transactions (id, uid, type, amount, balance_before, balance_after, reference_id, description, created_at)
          VALUES (?, ?, 'referral', ?, ?, ?, ?, ?, ?)
        `).run(genId('tx'), ref.referrer_uid, ref.reward_amount, wallet.balance, newBal, ref.id, 'Admin approved referral reward', now);
        addNotification(
          ref.referrer_uid,
          'Referral Reward Approved',
          `৳${ref.reward_amount.toFixed(2)} referral bonus has been credited to your wallet.`,
          'referral'
        );
      }
      writeAuditLog(req.authUser!.uid, req.authUser!.email, `REFERRAL_${decision.toUpperCase()}`, 'referral', refId, {
        rewardAmount: ref.reward_amount,
      });
      return { ok: true as const };
    })();

    if (!outcome.ok) {
      res.status(400).json(outcome);
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/support/:id/reply', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { reply, status } = req.body || {};
    db.prepare('UPDATE support_tickets SET admin_reply = ?, status = ?, updated_at = ? WHERE id = ?').run(
      String(reply || ''),
      status === 'closed' ? 'closed' : 'replied',
      nowIso(),
      req.params.id
    );
    res.json({ ok: true });
  });

  // Admin: Dynamic Deposit Bonus Rules
  app.get('/api/admin/deposit-bonus', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.json(getDepositBonusRule());
  });

  app.put('/api/admin/deposit-bonus', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { enabled, title, description, bonusPercent, minDeposit, maxBonus } = req.body || {};
    const cleanPercent = Math.max(0, Math.min(200, Number(bonusPercent || 0)));
    const cleanMin = Math.max(1, Number(minDeposit || 10));
    const cleanMax = Math.max(0, Number(maxBonus || 0));
    const now = nowIso();

    db.prepare(`
      INSERT INTO deposit_bonus_rules (
        id, enabled, title, description, bonus_percent, min_deposit, max_bonus, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        enabled = excluded.enabled,
        title = excluded.title,
        description = excluded.description,
        bonus_percent = excluded.bonus_percent,
        min_deposit = excluded.min_deposit,
        max_bonus = excluded.max_bonus,
        updated_at = excluded.updated_at
    `).run(
      enabled ? 1 : 0,
      String(title || 'Special Deposit Bonus').slice(0, 120),
      String(description || '').slice(0, 400),
      cleanPercent,
      cleanMin,
      cleanMax,
      now
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPDATE_DEPOSIT_BONUS', 'deposit_bonus', 'default', {
      enabled: Boolean(enabled),
      bonusPercent: cleanPercent,
      minDeposit: cleanMin,
      maxBonus: cleanMax,
    });
    res.json(getDepositBonusRule());
  });

  // Admin: Multi-Gateway Management (Unlimited Custom & Built-In Gateways)
  app.get('/api/admin/gateways', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM gateway_configs ORDER BY is_default DESC, gateway_name ASC').all() as GatewayRecord[];
    res.json({ gateways: rows.map((r) => mapGatewayPublic(r, true)) });
  });

  app.post('/api/admin/gateways', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const {
      id,
      gatewayName,
      providerType,
      enabled,
      mode,
      minDeposit,
      maxDeposit,
      clientId,
      secretKey,
      brandKey,
      createUrl,
      verifyUrl,
      instructions,
      isDefault,
    } = req.body || {};

    const cleanName = typeof gatewayName === 'string' ? gatewayName.trim().slice(0, 80) : '';
    if (!cleanName) {
      res.status(400).json({ error: 'Gateway name is required.' });
      return;
    }

    const cleanId =
      typeof id === 'string' && id.trim()
        ? id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 50)
        : `gw_${crypto.randomBytes(4).toString('hex')}`;

    const existing = db.prepare('SELECT * FROM gateway_configs WHERE id = ?').get(cleanId) as GatewayRecord | undefined;
    const nextClientEnc = typeof clientId === 'string' && clientId.trim() ? encryptSecret(clientId.trim()) : existing?.client_id_enc || '';
    const nextSecretEnc = typeof secretKey === 'string' && secretKey.trim() ? encryptSecret(secretKey.trim()) : existing?.secret_key_enc || '';
    const nextBrandEnc = typeof brandKey === 'string' && brandKey.trim() ? encryptSecret(brandKey.trim()) : existing?.brand_key_enc || '';

    const cleanMin = Math.max(1, Number(minDeposit || 10));
    const cleanMax = Math.max(cleanMin, Number(maxDeposit || 50000));
    const now = nowIso();

    if (isDefault) {
      db.prepare('UPDATE gateway_configs SET is_default = 0').run();
    }

    db.prepare(`
      INSERT INTO gateway_configs (
        id, gateway_name, provider_type, enabled, mode, min_deposit, max_deposit,
        client_id_enc, secret_key_enc, brand_key_enc, create_url, verify_url, instructions, is_default, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        gateway_name = excluded.gateway_name,
        provider_type = excluded.provider_type,
        enabled = excluded.enabled,
        mode = excluded.mode,
        min_deposit = excluded.min_deposit,
        max_deposit = excluded.max_deposit,
        client_id_enc = excluded.client_id_enc,
        secret_key_enc = excluded.secret_key_enc,
        brand_key_enc = excluded.brand_key_enc,
        create_url = excluded.create_url,
        verify_url = excluded.verify_url,
        instructions = excluded.instructions,
        is_default = excluded.is_default,
        updated_at = excluded.updated_at
    `).run(
      cleanId,
      cleanName,
      String(providerType || 'custom_api').slice(0, 40),
      enabled !== false ? 1 : 0,
      mode === 'test' ? 'test' : 'live',
      cleanMin,
      cleanMax,
      nextClientEnc,
      nextSecretEnc,
      nextBrandEnc,
      String(createUrl || '').trim().slice(0, 300),
      String(verifyUrl || '').trim().slice(0, 300),
      String(instructions || '').slice(0, 600),
      isDefault ? 1 : 0,
      now
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'SAVE_PAYMENT_GATEWAY', 'gateway', cleanId, {
      gatewayName: cleanName,
      providerType: providerType || 'custom_api',
      enabled: enabled !== false,
    });

    const saved = db.prepare('SELECT * FROM gateway_configs WHERE id = ?').get(cleanId) as GatewayRecord;
    res.json({ gateway: mapGatewayPublic(saved, true) });
  });

  app.delete('/api/admin/gateways/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const id = req.params.id;
    if (id === 'urontopay') {
      res.status(400).json({ error: 'Primary automated gateway cannot be deleted (disable it instead).' });
      return;
    }
    db.prepare('DELETE FROM gateway_configs WHERE id = ?').run(id);
    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'DELETE_PAYMENT_GATEWAY', 'gateway', id, {});
    res.json({ ok: true });
  });

  // Admin: Custom Admin & Role Management
  app.post('/api/admin/users/:uid/role', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const targetUid = req.params.uid;
    const { role, customTitle } = req.body || {};
    if (role !== 'user' && role !== 'moderator' && role !== 'admin') {
      res.status(400).json({ error: "Role must be 'user', 'moderator', or 'admin'." });
      return;
    }

    const user = db.prepare('SELECT email, role FROM users WHERE uid = ?').get(targetUid) as
      | { email: string; role: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && role !== 'admin') {
      res.status(400).json({ error: 'Root bootstrap administrator cannot be demoted.' });
      return;
    }

    db.prepare('UPDATE users SET role = ?, custom_title = ?, updated_at = ? WHERE uid = ?').run(
      role,
      typeof customTitle === 'string' ? customTitle.trim().slice(0, 60) : '',
      nowIso(),
      targetUid
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPDATE_USER_ROLE', 'user', targetUid, {
      email: user.email,
      role,
      customTitle: customTitle || '',
    });
    res.json({ ok: true, role });
  });

  // Admin: Official Website App / APK Release Management
  app.put('/api/admin/app/config', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { appName, version, changelog, externalUrl, enabled } = req.body || {};
    const now = nowIso();
    db.prepare(`
      INSERT INTO app_releases (
        id, app_name, version, changelog, external_url, enabled, updated_at
      ) VALUES ('official_app', ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        app_name = excluded.app_name,
        version = excluded.version,
        changelog = excluded.changelog,
        external_url = excluded.external_url,
        enabled = excluded.enabled,
        updated_at = excluded.updated_at
    `).run(
      String(appName || 'DEVELOPER MAHIR App').slice(0, 80),
      String(version || 'v1.0.0').slice(0, 40),
      String(changelog || '').slice(0, 1000),
      String(externalUrl || '').trim().slice(0, 400),
      enabled !== false ? 1 : 0,
      now
    );

    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPDATE_APP_CONFIG', 'app_release', 'official_app', {
      appName,
      version,
      enabled,
    });
    res.json(getPublicAppRelease());
  });

  app.post(
    '/api/admin/app/upload',
    requireAuth,
    requireAdmin,
    upload.single('file'),
    (req: AuthedRequest, res: Response) => {
      if (!req.file) {
        res.status(400).json({ error: 'Please select an APK or ZIP app package to upload.' });
        return;
      }
      const sizeKb = req.file.size / 1024;
      const formattedSize =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;
      const now = nowIso();
      const appName = typeof req.body?.appName === 'string' && req.body.appName.trim() ? req.body.appName.trim().slice(0, 80) : undefined;
      const version = typeof req.body?.version === 'string' && req.body.version.trim() ? req.body.version.trim().slice(0, 40) : undefined;
      const changelog = typeof req.body?.changelog === 'string' ? req.body.changelog.slice(0, 1000) : undefined;

      db.prepare(`
        INSERT INTO app_releases (
          id, app_name, version, changelog, file_name, file_path, file_size, mime_type, enabled, updated_at
        ) VALUES ('official_app', ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET
          app_name = COALESCE(?, app_name),
          version = COALESCE(?, version),
          changelog = COALESCE(?, changelog),
          file_name = excluded.file_name,
          file_path = excluded.file_path,
          file_size = excluded.file_size,
          mime_type = excluded.mime_type,
          enabled = 1,
          updated_at = excluded.updated_at
      `).run(
        appName || 'DEVELOPER MAHIR App',
        version || 'v1.0.0',
        changelog || '',
        req.file.originalname,
        req.file.path,
        formattedSize,
        req.file.mimetype || 'application/vnd.android.package-archive',
        now,
        appName || null,
        version || null,
        changelog !== undefined ? changelog : null
      );

      writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPLOAD_OFFICIAL_APP', 'app_release', 'official_app', {
        fileName: req.file.originalname,
        fileSize: formattedSize,
        version: version || 'unchanged',
      });
      res.json(getPublicAppRelease());
    }
  );

  // Admin: Universal Image Upload & Media Library Studio
  app.post(
    '/api/admin/media/upload',
    requireAuth,
    requireAdmin,
    mediaUpload.single('image'),
    (req: AuthedRequest, res: Response) => {
      if (!req.file) {
        res.status(400).json({ error: 'Please select an image file to upload.' });
        return;
      }
      const url = `/uploads/media/${req.file.filename}`;
      const sizeKb = req.file.size / 1024;
      const fileSize =
        sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;

      writeAuditLog(req.authUser!.uid, req.authUser!.email, 'UPLOAD_MEDIA_IMAGE', 'media', req.file.filename, {
        originalName: req.file.originalname,
        url,
        fileSize,
      });

      res.json({
        ok: true,
        url,
        fileName: req.file.originalname,
        storedName: req.file.filename,
        fileSize,
      });
    }
  );

  app.get('/api/admin/media/list', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    const curated = [
      {
        name: 'Hero Marketplace Banner',
        url: '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
        source: 'builtin',
      },
      {
        name: 'Premium APK Artwork',
        url: '/src/assets/images/cat_premium_apk_1797228863422.jpg',
        source: 'builtin',
      },
      {
        name: 'AI Prompts Artwork',
        url: '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
        source: 'builtin',
      },
      {
        name: 'Web Templates Artwork',
        url: '/src/assets/images/cat_web_templates_1797228864430.jpg',
        source: 'builtin',
      },
      {
        name: 'Source Code Artwork',
        url: '/src/assets/images/cat_source_code_1797228863143.jpg',
        source: 'builtin',
      },
      {
        name: 'Digital Tools Artwork',
        url: '/src/assets/images/cat_digital_tools_1797228864797.jpg',
        source: 'builtin',
      },
    ];

    const uploaded: { name: string; url: string; source: 'uploaded'; createdAt: string }[] = [];
    if (fs.existsSync(PUBLIC_MEDIA_DIR)) {
      const files = fs.readdirSync(PUBLIC_MEDIA_DIR);
      for (const fname of files) {
        const full = path.join(PUBLIC_MEDIA_DIR, fname);
        const stat = fs.statSync(full);
        if (stat.isFile()) {
          uploaded.push({
            name: fname,
            url: `/uploads/media/${fname}`,
            source: 'uploaded',
            createdAt: stat.mtime.toISOString(),
          });
        }
      }
      uploaded.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    res.json({ items: [...uploaded, ...curated] });
  });

  app.delete('/api/admin/media/:filename', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!filename) {
      res.status(400).json({ error: 'Filename required.' });
      return;
    }
    const target = path.resolve(PUBLIC_MEDIA_DIR, filename);
    if (!target.startsWith(PUBLIC_MEDIA_DIR + path.sep) || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Uploaded image not found.' });
      return;
    }
    fs.unlinkSync(target);
    writeAuditLog(req.authUser!.uid, req.authUser!.email, 'DELETE_MEDIA_IMAGE', 'media', filename, {});
    res.json({ ok: true });
  });

  // Admin: Bilingual Auto-Translation (Bangla <-> English) via Server-Side Gemini API
  app.post('/api/admin/translate', requireAuth, requireAdmin, async (req: AuthedRequest, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'Translation AI key (GEMINI_API_KEY) is not configured in Settings > Secrets.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const { targetLang, fields } = req.body || {};
    if (targetLang !== 'en' && targetLang !== 'bn') {
      res.status(400).json({ error: "targetLang must be 'en' or 'bn'." });
      return;
    }
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
      res.status(400).json({ error: 'fields object is required.' });
      return;
    }

    const entries = Object.entries(fields as Record<string, unknown>)
      .filter(([, val]) => typeof val === 'string' && val.trim().length > 0)
      .slice(0, 30)
      .map(([k, v]) => ({ key: k, text: String(v).trim().slice(0, 6000) }));

    if (entries.length === 0) {
      res.json({ translations: {} });
      return;
    }

    const targetLanguageLabel = targetLang === 'bn' ? 'natural, clear Bengali (বাংলা)' : 'natural, professional English';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const prompt = `Translate each text entry in the JSON array below into ${targetLanguageLabel} for a premium software and digital products marketplace called DEVELOPER MAHIR.
Rules:
- Keep brand names (like DEVELOPER MAHIR, Urontopay, bKash, Nagad, Android, APK, AI Studio, HTML, React, TypeScript, CSS, Tailwind, Firebase, ZIP), version numbers (like v1.0), URLs, and symbols (৳) accurate and readable.
- Preserve line breaks and formatting.
- Return the exact same 'key' for every item and put the translated string in 'translatedText'.

Input items:
${JSON.stringify(entries, null, 2)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    translatedText: { type: Type.STRING },
                  },
                  required: ['key', 'translatedText'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawText = response.text || '';
      const parsed = JSON.parse(rawText) as { items?: Array<{ key: string; translatedText: string }> };
      const translations: Record<string, string> = {};
      for (const item of parsed.items || []) {
        if (item && typeof item.key === 'string' && typeof item.translatedText === 'string') {
          translations[item.key] = item.translatedText.trim();
        }
      }

      res.json({ ok: true, targetLang, translations });
    } catch (err) {
      console.error('Gemini translation error:', err);
      res.status(502).json({
        error: err instanceof Error ? `Translation failed: ${err.message}` : 'Translation request failed.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DEVELOPER MAHIR server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
