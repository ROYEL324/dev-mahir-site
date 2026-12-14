export type ThemePreset =
  | 'glass-purple'
  | 'midnight-blue'
  | 'luxury-silver'
  | 'emerald-obsidian'
  | 'sunset-rose'
  | 'champagne-gold'
  | 'arctic-frost'
  | 'crimson-carbon';

export type AppLanguage = 'en' | 'bn';

export interface DepositBonusConfig {
  enabled: boolean;
  title: string;
  description: string;
  bonusPercent: number;
  minDeposit: number;
  maxBonus: number;
  updatedAt?: string;
}

export interface PaymentGatewayConfig {
  id: string;
  gatewayName: string;
  providerType: 'urontopay' | 'uddoktapay' | 'sslcommerz' | 'aamarpay' | 'bkash_api' | 'stripe' | 'custom_api' | string;
  enabled: boolean;
  configured: boolean;
  mode: 'live' | 'test';
  minDeposit: number;
  maxDeposit: number;
  createUrl: string;
  verifyUrl: string;
  instructions: string;
  isDefault: boolean;
  clientIdMasked?: string;
  secretKeyMasked?: string;
  brandKeyMasked?: string;
  credentialSource?: 'env' | 'encrypted_store' | 'unconfigured';
  updatedAt?: string;
}

export interface AppReleaseInfo {
  appName: string;
  version: string;
  changelog: string;
  fileName: string;
  fileSize: string;
  hasFile: boolean;
  externalUrl: string;
  enabled: boolean;
  downloadCount: number;
  updatedAt?: string;
}

export interface DescriptionSection {
  id: string;
  heading: string;
  headingBn?: string;
  content: string;
  contentBn?: string;
  images: string[];
  videoUrl?: string;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  nameBn?: string;
  slug: string;
  description: string;
  descriptionBn?: string;
  imageUrl: string;
  order: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  title: string;
  titleBn?: string;
  projectName?: string;
  slug: string;
  shortDescription: string;
  shortDescriptionBn?: string;
  description: string;
  descriptionBn?: string;
  descriptionSections?: DescriptionSection[];
  categoryId: string;
  categoryName: string;
  productType: string;
  thumbnailUrl: string;
  bannerImageUrl?: string;
  galleryImages: string[];
  demoVideoUrl?: string;
  version: string;
  fileSize: string;
  compatibility: string;
  compatibilityBn?: string;
  instructions: string;
  instructionsBn?: string;
  regularPrice: number;
  discountPrice: number;
  isFree: boolean;
  adUnlockEnabled: boolean;
  requiredAdViews: number;
  status: 'active' | 'draft' | 'archived';
  featured?: boolean;
  trending?: boolean;
  bestSeller?: boolean;
  recommended?: boolean;
  rating: number;
  reviewCount: number;
  salesCount: number;
  hasDeliverable?: boolean;
  deliverableLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SiteSettings {
  id: string;
  siteName: string;
  domain: string;
  currencySymbol: string;
  defaultTheme: ThemePreset;
  heroHeadline: string;
  heroHeadlineBn?: string;
  heroDescription: string;
  heroDescriptionBn?: string;
  heroBannerUrl: string;
  heroCtaText: string;
  heroCtaTextBn?: string;
  featuredProductId: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementTextBn?: string;
  popupEnabled: boolean;
  popupTitle: string;
  popupTitleBn?: string;
  popupDescription: string;
  popupDescriptionBn?: string;
  popupImageUrl: string;
  popupFrequencyHours: number;
  telegramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  supportEmail: string;
  supportTelegram: string;
  footerText: string;
  footerTextBn?: string;
  updatedAt?: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  provider: string;
  mode: 'manual' | 'gateway';
  merchantNumber?: string;
  minDeposit: number;
  maxDeposit: number;
  instructions: string;
  isActive: boolean;
  order: number;
  updatedAt?: string;
}

export interface UrontopayPublicConfig {
  gatewayName: string;
  enabled: boolean;
  configured: boolean;
  mode: 'live' | 'test';
  minDeposit: number;
  maxDeposit: number;
  clientIdMasked?: string;
  secretKeyMasked?: string;
  brandKeyMasked?: string;
  credentialSource?: 'env' | 'encrypted_store' | 'unconfigured';
}

export interface GatewayTransaction {
  id: string;
  reference_id: string;
  transaction_id: string;
  uid: string;
  user_email: string;
  amount: number;
  paid_amount: number;
  gateway: string;
  status: 'pending' | 'successful' | 'failed' | 'cancelled';
  verification_status: 'unverified' | 'verified' | 'mismatch' | 'rejected';
  checkout_url: string;
  created_at: string;
  verified_at?: string;
}

export interface AdCampaign {
  id: string;
  providerName: string;
  placement: 'homepage' | 'listing' | 'details' | 'free_section' | 'reward_center';
  adFormat: 'banner' | 'native' | 'rewarded';
  adUnitId?: string;
  supportsRewarded: boolean;
  isActive: boolean;
  dailyUserLimit: number;
  rewardAmountBdt: number;
  frequencySeconds: number;
  eligibleProductIds: string[];
  startDate?: string;
  endDate?: string;
  updatedAt?: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'purchase' | 'deposit' | 'referral' | 'product' | 'announcement';
  isRead: boolean;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  accountId: string;
  displayName: string;
  photoURL?: string;
  preferredTheme: ThemePreset;
  referralCode: string;
  email?: string;
  emailVerified?: boolean;
  role?: 'user' | 'moderator' | 'admin';
  isAdmin?: boolean;
}

export interface WalletSummary {
  balance: number;
  totalDeposited: number;
  totalSpent: number;
  totalReferralEarned: number;
  totalAdEarned: number;
}

export interface WalletTransaction {
  id: string;
  uid: string;
  type: 'deposit' | 'deposit_bonus' | 'purchase' | 'referral' | 'ad_reward' | 'admin_adjustment' | 'withdrawal';
  amount: number;
  balance_before: number;
  balance_after: number;
  reference_id: string;
  description: string;
  created_at: string;
}

export interface DepositRecord {
  id: string;
  uid: string;
  method_id: string;
  method_name: string;
  provider: string;
  amount: number;
  transaction_id: string;
  sender_number: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by?: string;
  review_note?: string;
  created_at: string;
  reviewed_at?: string;
}

export interface PurchaseRecord {
  id: string;
  order_code: string;
  uid: string;
  product_id: string;
  product_title: string;
  project_name?: string;
  product_type: string;
  thumbnail_url?: string;
  amount_paid: number;
  unlock_method: 'wallet' | 'free' | 'rewarded_ads' | 'admin_grant';
  status: string;
  created_at: string;
}

export interface ReferralRecord {
  id: string;
  referrer_uid: string;
  referred_uid: string;
  referred_email?: string;
  referred_name?: string;
  referral_code: string;
  reward_amount: number;
  status: 'pending' | 'approved' | 'rejected';
  qualifying_event: string;
  created_at: string;
  approved_at?: string;
}

export interface ReferralSettings {
  enabled: boolean;
  rewardAmount: number;
  minQualifyingPurchase: number;
  maxRewardsPerUser: number;
  autoApprove: boolean;
  withdrawalEnabled: boolean;
  campaignStart: string;
  campaignEnd: string;
}

export interface AdProgressRecord {
  product_id: string;
  views_completed: number;
  last_view_at: string;
  unlocked: number;
}

export interface ProductAccessPayload {
  unlocked: boolean;
  unlockMethod: string;
  orderCode: string;
  promptContent: string | null;
  licenseKey: string | null;
  hasFile: boolean;
  fileName: string | null;
  fileSize: string | null;
  instructions: string | null;
}

export interface SupportTicket {
  id: string;
  uid: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'replied' | 'closed';
  admin_reply?: string;
  created_at: string;
  updated_at: string;
}
