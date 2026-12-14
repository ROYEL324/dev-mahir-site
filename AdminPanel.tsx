import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  Bell,
  CheckCircle2,
  CreditCard,
  DollarSign,
  Download,
  Eye,
  FileText,
  FolderKanban,
  Gift,
  Globe,
  Image as ImageIcon,
  Languages,
  Layers,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  Package,
  Palette,
  Plus,
  PlusCircle,
  Receipt,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import { THEME_PRESETS } from '../i18n/translations';
import { ApiError, apiRequest, downloadAdminProductFile } from '../lib/api';
import {
  broadcastNotificationToFirestore,
  deleteAdCampaignFromFirestore,
  deleteCategoryFromFirestore,
  deletePaymentMethodFromFirestore,
  deleteProductFromFirestore,
  fetchBootstrapDefaults,
  saveAdCampaignToFirestore,
  saveCategoryToFirestore,
  savePaymentMethodToFirestore,
  saveProductToFirestore,
  saveSiteSettingsToFirestore,
  seedInitialDataToFirestore,
} from '../lib/firestoreService';
import { pickLangText } from '../lib/localize';
import type {
  AdCampaign,
  AppReleaseInfo,
  Category,
  DepositBonusConfig,
  DescriptionSection,
  GatewayTransaction,
  PaymentGatewayConfig,
  PaymentMethod,
  Product,
  SiteSettings,
  ThemePreset,
  UrontopayPublicConfig,
} from '../types';
import {
  AdminImageControl,
  GalleryImagesControl,
  type MediaLibraryItem,
  uploadMediaImageFile,
} from './AdminImageControl';
import {
  CategoryLivePreview,
  HeroBannerLivePreview,
  PopupLivePreview,
  ProductLivePreview,
} from './AdminLivePreview';
import { ResilientImage } from './ResilientImage';
import { RippleButton } from './RippleButton';
import { useToast } from './Toast';

type AdminTab =
  | 'overview'
  | 'product_manager'
  | 'add_product'
  | 'category_manager'
  | 'media_manager'
  | 'description_editor'
  | 'pricing_manager'
  | 'deposit_bonus'
  | 'app_release'
  | 'rewarded_ads'
  | 'ad_networks'
  | 'gateway_settings'
  | 'users'
  | 'wallet'
  | 'deposits'
  | 'purchases'
  | 'referrals'
  | 'website_images'
  | 'banners'
  | 'popups'
  | 'appearance'
  | 'social'
  | 'security';

interface AdminUserRow {
  uid: string;
  account_id: string;
  email: string;
  display_name: string;
  photo_url?: string;
  role: 'user' | 'moderator' | 'admin' | string;
  custom_title?: string;
  is_banned: number;
  balance: number;
  total_deposited: number;
  total_spent: number;
  total_referral_earned: number;
}

interface AdminOverviewData {
  users: AdminUserRow[];
  deposits: {
    id: string;
    uid: string;
    user_email: string;
    user_name: string;
    account_id: string;
    method_name: string;
    amount: number;
    transaction_id: string;
    sender_number: string;
    status: string;
    created_at: string;
  }[];
  gatewayTransactions?: GatewayTransaction[];
  transactions: {
    id: string;
    user_email: string;
    type: string;
    amount: number;
    balance_after: number;
    reference_id: string;
    description: string;
    created_at: string;
  }[];
  purchases: {
    id: string;
    order_code: string;
    user_email: string;
    product_title: string;
    project_name?: string;
    amount_paid: number;
    unlock_method: string;
    created_at: string;
  }[];
  referrals: {
    id: string;
    referrer_email: string;
    referred_email: string;
    reward_amount: number;
    status: string;
    qualifying_event: string;
  }[];
  referralSettings: {
    enabled: number;
    reward_amount: number;
    min_qualifying_purchase: number;
    max_rewards_per_user: number;
    auto_approve: number;
    withdrawal_enabled: number;
    campaign_start: string;
    campaign_end: string;
  };
  depositBonus?: DepositBonusConfig;
  appRelease?: AppReleaseInfo;
  gateways?: PaymentGatewayConfig[];
  productFiles?: Record<string, { fileName: string; fileSize: string; hasFile: boolean }>;
  adMetrics: {
    completedViews: number;
    rewardedUnlocks: number;
  };
  auditLogs: {
    id: string;
    actor_email: string;
    action: string;
    target_type: string;
    target_id: string;
    details: string;
    created_at: string;
  }[];
  tickets: {
    id: string;
    email: string;
    subject: string;
    message: string;
    status: string;
    admin_reply: string;
  }[];
}

interface AdminPanelProps {
  settings: SiteSettings;
  categories: Category[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  adCampaigns: AdCampaign[];
  onReloadCatalog: () => Promise<void>;
}

const GATEWAY_TEMPLATES: {
  label: string;
  defaultDisplayName: string;
  providerType: string;
  createUrl: string;
  verifyUrl: string;
  instructions: string;
}[] = [
  {
    label: 'UddoktaPay',
    defaultDisplayName: 'Instant MFS Pay',
    providerType: 'uddoktapay',
    createUrl: 'https://sandbox.uddoktapay.com/api/checkout-v2',
    verifyUrl: 'https://sandbox.uddoktapay.com/api/verify-payment',
    instructions: 'Automated bKash, Nagad & Rocket instant wallet checkout.',
  },
  {
    label: 'SSLCommerz',
    defaultDisplayName: 'Card & Bank Pay',
    providerType: 'sslcommerz',
    createUrl: 'https://securepay.sslcommerz.com/gwprocess/v4/api.php',
    verifyUrl: 'https://securepay.sslcommerz.com/validator/api/validationserverAPI.php',
    instructions: 'Visa, Mastercard, Nexus & mobile banking checkout.',
  },
  {
    label: 'AamarPay',
    defaultDisplayName: 'Fast Local Checkout',
    providerType: 'aamarpay',
    createUrl: 'https://secure.aamarpay.com/jsonpost.php',
    verifyUrl: 'https://secure.aamarpay.com/api/v1/trxcheck/request.php',
    instructions: 'Fast local cards & mobile banking instant checkout.',
  },
  {
    label: 'bKash Merchant API',
    defaultDisplayName: 'bKash Instant Pay',
    providerType: 'bkash_api',
    createUrl: 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout/create',
    verifyUrl: 'https://tokenized.pay.bka.sh/v1.2.0-beta/tokenized/checkout/execute',
    instructions: 'Direct automated bKash tokenized wallet checkout.',
  },
  {
    label: 'Stripe Checkout',
    defaultDisplayName: 'International Card Pay',
    providerType: 'stripe',
    createUrl: 'https://api.stripe.com/v1/checkout/sessions',
    verifyUrl: 'https://api.stripe.com/v1/checkout/sessions',
    instructions: 'Global cards, Apple Pay & Google Pay checkout.',
  },
  {
    label: 'Custom REST API',
    defaultDisplayName: 'Instant Auto Pay',
    providerType: 'custom_api',
    createUrl: 'https://api.example.com/checkout/create',
    verifyUrl: 'https://api.example.com/checkout/verify',
    instructions: 'Automated instant wallet deposit with server-side verification.',
  },
];

export function AdminPanel({
  settings,
  categories,
  products,
  paymentMethods,
  adCampaigns,
  onReloadCatalog,
}: AdminPanelProps) {
  const { pushToast } = useToast();
  const { lang, toggleLang, t } = useLanguage();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [moduleFilter, setModuleFilter] = useState('');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Primary Automated Gateway Config & Filter
  const [urontoCfg, setUrontoCfg] = useState<UrontopayPublicConfig | null>(null);
  const [gwName, setGwName] = useState('Instant Auto Pay');
  const [gwEnabled, setGwEnabled] = useState(false);
  const [gwMode, setGwMode] = useState<'live' | 'test'>('live');
  const [gwMin, setGwMin] = useState('10');
  const [gwMax, setGwMax] = useState('50000');
  const [gwClientId, setGwClientId] = useState('');
  const [gwSecretKey, setGwSecretKey] = useState('');
  const [gwBrandKey, setGwBrandKey] = useState('');
  const [savingGw, setSavingGw] = useState(false);
  const [gwStatusFilter, setGwStatusFilter] = useState<'all' | 'pending' | 'successful' | 'failed' | 'cancelled'>('all');
  const [filteredGwTxs, setFilteredGwTxs] = useState<GatewayTransaction[]>([]);

  // Unlimited Multi-Gateway Hub State
  const [customGws, setCustomGws] = useState<PaymentGatewayConfig[]>([]);
  const [cgwId, setCgwId] = useState('');
  const [cgwName, setCgwName] = useState('');
  const [cgwProvider, setCgwProvider] = useState('uddoktapay');
  const [cgwEnabled, setCgwEnabled] = useState(true);
  const [cgwMode, setCgwMode] = useState<'live' | 'test'>('live');
  const [cgwMin, setCgwMin] = useState('10');
  const [cgwMax, setCgwMax] = useState('50000');
  const [cgwCreateUrl, setCgwCreateUrl] = useState('');
  const [cgwVerifyUrl, setCgwVerifyUrl] = useState('');
  const [cgwClientId, setCgwClientId] = useState('');
  const [cgwSecretKey, setCgwSecretKey] = useState('');
  const [cgwBrandKey, setCgwBrandKey] = useState('');
  const [cgwInstructions, setCgwInstructions] = useState('');
  const [cgwIsDefault, setCgwIsDefault] = useState(false);
  const [savingCgw, setSavingCgw] = useState(false);

  // Deposit Bonus Studio State
  const [bonusEnabled, setBonusEnabled] = useState(false);
  const [bonusTitle, setBonusTitle] = useState('Special Deposit Bonus');
  const [bonusDesc, setBonusDesc] = useState('Instant bonus credited automatically upon verified deposit!');
  const [bonusPercent, setBonusPercent] = useState('10');
  const [bonusMinDep, setBonusMinDep] = useState('100');
  const [bonusMaxCap, setBonusMaxCap] = useState('1000');
  const [bonusSimAmount, setBonusSimAmount] = useState('500');
  const [savingBonus, setSavingBonus] = useState(false);

  // Official Website App / APK Release State
  const [appInfo, setAppInfo] = useState<AppReleaseInfo | null>(null);
  const [appName, setAppName] = useState('DEVELOPER MAHIR App');
  const [appVersion, setAppVersion] = useState('v1.0.0');
  const [appChangelog, setAppChangelog] = useState('');
  const [appExternalUrl, setAppExternalUrl] = useState('');
  const [appEnabled, setAppEnabled] = useState(true);
  const [appApkFile, setAppApkFile] = useState<File | null>(null);
  const [savingAppCfg, setSavingAppCfg] = useState(false);
  const [uploadingAppApk, setUploadingAppApk] = useState(false);

  // User Management Search & Role Drafts
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'admin' | 'moderator' | 'user' | 'banned'>('all');
  const [roleDrafts, setRoleDrafts] = useState<Record<string, { role: 'user' | 'moderator' | 'admin'; customTitle: string }>>({});
  const [savingRoleUid, setSavingRoleUid] = useState<string | null>(null);

  // Product Manager Filter & Direct Download Tracking
  const [prodSearch, setProdSearch] = useState('');
  const [downloadingAssetId, setDownloadingAssetId] = useState<string | null>(null);

  // Product Editor State (Bilingual + Images + Live Preview)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pTitleBn, setPTitleBn] = useState('');
  const [pProjectName, setPProjectName] = useState('DEVELOPER MAHIR');
  const [pShortDesc, setPShortDesc] = useState('');
  const [pShortDescBn, setPShortDescBn] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pDescBn, setPDescBn] = useState('');
  const [pCatId, setPCatId] = useState(categories[0]?.id || 'cat_premium_apk');
  const [pType, setPType] = useState('apk');
  const [pThumb, setPThumb] = useState('/src/assets/images/cat_premium_apk_1797228863422.jpg');
  const [pBanner, setPBanner] = useState('');
  const [pGalleryText, setPGalleryText] = useState('');
  const [pDemoVideo, setPDemoVideo] = useState('');
  const [pVersion, setPVersion] = useState('v1.0');
  const [pFileSize, setPFileSize] = useState('');
  const [pCompat, setPCompat] = useState('Universal');
  const [pCompatBn, setPCompatBn] = useState('');
  const [pInstructions, setPInstructions] = useState('');
  const [pInstructionsBn, setPInstructionsBn] = useState('');
  const [pRegPrice, setPRegPrice] = useState('20');
  const [pDiscPrice, setPDiscPrice] = useState('0');
  const [pIsFree, setPIsFree] = useState(false);
  const [pAdUnlock, setPAdUnlock] = useState(false);
  const [pReqAds, setPReqAds] = useState('3');
  const [pStatus, setPStatus] = useState<'active' | 'draft' | 'archived'>('active');
  const [pFeatured, setPFeatured] = useState(false);
  const [pTrending, setPTrending] = useState(false);
  const [pBestSeller, setPBestSeller] = useState(false);
  const [pRecommended, setPRecommended] = useState(false);
  const [pPromptSecret, setPPromptSecret] = useState('');
  const [pLicenseTpl, setPLicenseTpl] = useState('');
  const [pExistingFileName, setPExistingFileName] = useState('');
  const [pExistingFileSize, setPExistingFileSize] = useState('');
  const [pExistingHasFile, setPExistingHasFile] = useState(false);
  const [pPrivateFile, setPPrivateFile] = useState<File | null>(null);
  const [pSections, setPSections] = useState<DescriptionSection[]>([]);
  const [savingProduct, setSavingProduct] = useState(false);

  // Auto-Translate & Authoring Language Studio State
  const [autoTranslateOnSave, setAutoTranslateOnSave] = useState(true);
  const [authorLangMode, setAuthorLangMode] = useState<'both' | 'bn' | 'en'>('both');
  const [translatingScope, setTranslatingScope] = useState<string | null>(null);

  // Universal Website Media Library State
  const [siteMediaItems, setSiteMediaItems] = useState<MediaLibraryItem[]>([]);
  const [loadingSiteMedia, setLoadingSiteMedia] = useState(false);
  const [savingCategoryImageId, setSavingCategoryImageId] = useState<string | null>(null);

  // Target product IDs for Media / Description managers
  const [targetProductId, setTargetProductId] = useState<string>(products[0]?.id || '');

  // Pricing & Ad local edits
  const [priceEdits, setPriceEdits] = useState<Record<string, { regular: string; discount: string; isFree: boolean }>>({});
  const [adEdits, setAdEdits] = useState<Record<string, { enabled: boolean; views: string }>>({});

  // Category Form State
  const [catId, setCatId] = useState('');
  const [catName, setCatName] = useState('');
  const [catNameBn, setCatNameBn] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catDescBn, setCatDescBn] = useState('');
  const [catImg, setCatImg] = useState('/src/assets/images/cat_digital_tools_1797228864797.jpg');
  const [catOrder, setCatOrder] = useState('1');

  // Wallet Adjustment Form
  const [adjUid, setAdjUid] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  // Manual Payment Method Form
  const [pmId, setPmId] = useState('');
  const [pmName, setPmName] = useState('');
  const [pmProvider, setPmProvider] = useState('bkash');
  const [pmMode, setPmMode] = useState<'manual' | 'gateway'>('manual');
  const [pmMerchant, setPmMerchant] = useState('');
  const [pmMin, setPmMin] = useState('10');
  const [pmMax, setPmMax] = useState('25000');
  const [pmInstructions, setPmInstructions] = useState('');

  // Referral Settings Form
  const [refEnabled, setRefEnabled] = useState(true);
  const [refReward, setRefReward] = useState('5');
  const [refMinPurchase, setRefMinPurchase] = useState('10');
  const [refMaxPerUser, setRefMaxPerUser] = useState('100');
  const [refAutoApprove, setRefAutoApprove] = useState(true);
  const [refWithdrawals, setRefWithdrawals] = useState(false);

  // Ad Campaign Form
  const [adId, setAdId] = useState('');
  const [adProvider, setAdProvider] = useState('Monetag');
  const [adPlacement, setAdPlacement] = useState<AdCampaign['placement']>('reward_center');
  const [adFormat, setAdFormat] = useState<AdCampaign['adFormat']>('rewarded');
  const [adUnitId, setAdUnitId] = useState('');
  const [adSupportsRewarded, setAdSupportsRewarded] = useState(true);
  const [adDailyLimit, setAdDailyLimit] = useState('10');
  const [adFreqSec, setAdFreqSec] = useState('15');
  const [adStart, setAdStart] = useState('2026-01-01');
  const [adEnd, setAdEnd] = useState('2027-12-31');

  // Site Settings Form
  const [siteForm, setSiteForm] = useState<SiteSettings>(settings);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadGatewayConfig = useCallback(async () => {
    try {
      const [cfg, gws] = await Promise.all([
        apiRequest<UrontopayPublicConfig>('/api/admin/gateway/urontopay'),
        apiRequest<{ gateways: PaymentGatewayConfig[] }>('/api/admin/gateways').catch(() => ({ gateways: [] })),
      ]);
      setUrontoCfg(cfg);
      setGwName(cfg.gatewayName || 'Instant Auto Pay');
      setGwEnabled(cfg.enabled);
      setGwMode(cfg.mode);
      setGwMin(String(cfg.minDeposit));
      setGwMax(String(cfg.maxDeposit));
      if (gws.gateways) setCustomGws(gws.gateways);
    } catch {
      // Ignore if offline
    }
  }, []);

  const loadGatewayTransactions = useCallback(async (statusFilter: string) => {
    try {
      const res = await apiRequest<{ transactions: GatewayTransaction[] }>(
        `/api/admin/gateway/transactions?status=${encodeURIComponent(statusFilter)}`
      );
      setFilteredGwTxs(res.transactions || []);
    } catch {
      // Fallback to overview
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await apiRequest<AdminOverviewData>('/api/admin/overview');
      setOverview(data);

      if (data.referralSettings) {
        setRefEnabled(data.referralSettings.enabled === 1);
        setRefReward(String(data.referralSettings.reward_amount));
        setRefMinPurchase(String(data.referralSettings.min_qualifying_purchase));
        setRefMaxPerUser(String(data.referralSettings.max_rewards_per_user));
        setRefAutoApprove(data.referralSettings.auto_approve === 1);
        setRefWithdrawals(data.referralSettings.withdrawal_enabled === 1);
      }

      if (data.depositBonus) {
        setBonusEnabled(data.depositBonus.enabled);
        setBonusTitle(data.depositBonus.title || 'Special Deposit Bonus');
        setBonusDesc(data.depositBonus.description || '');
        setBonusPercent(String(data.depositBonus.bonusPercent ?? 10));
        setBonusMinDep(String(data.depositBonus.minDeposit ?? 100));
        setBonusMaxCap(String(data.depositBonus.maxBonus ?? 1000));
      }

      if (data.appRelease) {
        setAppInfo(data.appRelease);
        setAppName(data.appRelease.appName || 'DEVELOPER MAHIR App');
        setAppVersion(data.appRelease.version || 'v1.0.0');
        setAppChangelog(data.appRelease.changelog || '');
        setAppExternalUrl(data.appRelease.externalUrl || '');
        setAppEnabled(data.appRelease.enabled);
      }

      if (data.gateways) {
        setCustomGws(data.gateways);
      }

      if (data.gatewayTransactions) {
        setFilteredGwTxs(data.gatewayTransactions);
      }

      const rDrafts: Record<string, { role: 'user' | 'moderator' | 'admin'; customTitle: string }> = {};
      for (const u of data.users || []) {
        const normalizedRole: 'user' | 'moderator' | 'admin' =
          u.role === 'admin' ? 'admin' : u.role === 'moderator' ? 'moderator' : 'user';
        rDrafts[u.uid] = {
          role: normalizedRole,
          customTitle: u.custom_title || '',
        };
      }
      setRoleDrafts(rDrafts);
    } catch (err) {
      pushToast('Failed to load admin overview', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingOverview(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadOverview();
    void loadGatewayConfig();
  }, [loadOverview, loadGatewayConfig]);

  useEffect(() => {
    void loadGatewayTransactions(gwStatusFilter);
  }, [gwStatusFilter, loadGatewayTransactions]);

  useEffect(() => {
    setSiteForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!targetProductId && products[0]) {
      setTargetProductId(products[0].id);
    }
    const pMap: Record<string, { regular: string; discount: string; isFree: boolean }> = {};
    const aMap: Record<string, { enabled: boolean; views: string }> = {};
    for (const p of products) {
      pMap[p.id] = {
        regular: String(p.regularPrice),
        discount: String(p.discountPrice),
        isFree: p.isFree,
      };
      aMap[p.id] = {
        enabled: p.adUnlockEnabled,
        views: String(p.requiredAdViews || 40),
      };
    }
    setPriceEdits(pMap);
    setAdEdits(aMap);
  }, [products, targetProductId]);

  const activeTargetProduct = useMemo(
    () => products.find((p) => p.id === targetProductId) || products[0] || null,
    [products, targetProductId]
  );

  useEffect(() => {
    if (activeTargetProduct && !editingProductId) {
      setPSections([...(activeTargetProduct.descriptionSections || [])].sort((a, b) => a.order - b.order));
      setPThumb(activeTargetProduct.thumbnailUrl || '');
      setPBanner(activeTargetProduct.bannerImageUrl || '');
      setPGalleryText((activeTargetProduct.galleryImages || []).join('\n'));
      setPDemoVideo(activeTargetProduct.demoVideoUrl || '');
    }
  }, [activeTargetProduct, editingProductId]);

  async function handleSeedFirestore() {
    try {
      const defaults = await fetchBootstrapDefaults();
      await seedInitialDataToFirestore(defaults);
      for (const p of defaults.products) {
        await apiRequest('/api/admin/catalog/sync-product', {
          method: 'POST',
          body: JSON.stringify(p),
        });
      }
      await onReloadCatalog();
      pushToast('Cloud Firestore synchronized', 'success', 'All default categories, products, and settings saved.');
    } catch (err) {
      pushToast('Sync failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleAdminDownloadAsset(productId: string, fileName?: string) {
    setDownloadingAssetId(productId);
    try {
      await downloadAdminProductFile(productId, fileName || `${productId}-asset`);
      pushToast(lang === 'bn' ? 'ফাইল ডাউনলোড শুরু হয়েছে' : 'Asset download started', 'success');
    } catch (err) {
      pushToast('Download failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloadingAssetId(null);
    }
  }

  const loadSiteMediaLibrary = useCallback(async () => {
    setLoadingSiteMedia(true);
    try {
      const res = await apiRequest<{ items: MediaLibraryItem[] }>('/api/admin/media/list');
      setSiteMediaItems(res.items || []);
    } catch {
      // Ignore quietly
    } finally {
      setLoadingSiteMedia(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'website_images') {
      void loadSiteMediaLibrary();
    }
  }, [tab, loadSiteMediaLibrary]);

  async function runGeminiTranslate(
    scope: string,
    targetLang: 'en' | 'bn',
    fields: Record<string, string>,
    silentOnEmpty = false
  ): Promise<Record<string, string> | null> {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v && v.trim().length > 0) cleaned[k] = v.trim();
    }
    if (Object.keys(cleaned).length === 0) {
      if (!silentOnEmpty) {
        pushToast(
          lang === 'bn' ? 'অনুবাদের জন্য আগে কিছু লিখুন' : 'Write text first to translate',
          'info'
        );
      }
      return {};
    }

    setTranslatingScope(scope);
    try {
      const res = await apiRequest<{ translations: Record<string, string> }>('/api/admin/translate', {
        method: 'POST',
        body: JSON.stringify({ targetLang, fields: cleaned }),
      });
      return res.translations || {};
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_KEY_MISSING') {
        pushToast(
          lang === 'bn' ? 'AI অনুবাদ কী কনফিগার করা নেই' : 'Translation AI Key Missing',
          'error',
          lang === 'bn'
            ? 'AI Studio Settings > Secrets-এ GEMINI_API_KEY যোগ করলে অটো-ট্রান্সলেট কাজ করবে।'
            : 'Configure GEMINI_API_KEY in AI Studio Settings > Secrets to enable Gemini auto-translation.'
        );
      } else {
        pushToast('Auto-translate error', 'error', err instanceof Error ? err.message : undefined);
      }
      return null;
    } finally {
      setTranslatingScope(null);
    }
  }

  async function handleAutoTranslateProduct(targetLang: 'en' | 'bn') {
    const srcFields: Record<string, string> =
      targetLang === 'en'
        ? {
            title: pTitleBn,
            shortDescription: pShortDescBn,
            description: pDescBn,
            compatibility: pCompatBn,
            instructions: pInstructionsBn,
          }
        : {
            title: pTitle,
            shortDescription: pShortDesc,
            description: pDesc,
            compatibility: pCompat,
            instructions: pInstructions,
          };

    pSections.forEach((sec) => {
      const h = targetLang === 'en' ? sec.headingBn : sec.heading;
      const c = targetLang === 'en' ? sec.contentBn : sec.content;
      if (h?.trim()) srcFields[`sec_h_${sec.id}`] = h;
      if (c?.trim()) srcFields[`sec_c_${sec.id}`] = c;
    });

    const out = await runGeminiTranslate(`product_${targetLang}`, targetLang, srcFields);
    if (!out) return;

    if (targetLang === 'en') {
      if (out.title) setPTitle(out.title);
      if (out.shortDescription) setPShortDesc(out.shortDescription);
      if (out.description) setPDesc(out.description);
      if (out.compatibility) setPCompat(out.compatibility);
      if (out.instructions) setPInstructions(out.instructions);
      setPSections((prev) =>
        prev.map((sec) => ({
          ...sec,
          heading: out[`sec_h_${sec.id}`] || sec.heading,
          content: out[`sec_c_${sec.id}`] || sec.content,
        }))
      );
      pushToast(lang === 'bn' ? 'বাংলা থেকে English অটো-ট্রান্সলেট সম্পন্ন!' : 'Translated Bangla → English!', 'success');
    } else {
      if (out.title) setPTitleBn(out.title);
      if (out.shortDescription) setPShortDescBn(out.shortDescription);
      if (out.description) setPDescBn(out.description);
      if (out.compatibility) setPCompatBn(out.compatibility);
      if (out.instructions) setPInstructionsBn(out.instructions);
      setPSections((prev) =>
        prev.map((sec) => ({
          ...sec,
          headingBn: out[`sec_h_${sec.id}`] || sec.headingBn,
          contentBn: out[`sec_c_${sec.id}`] || sec.contentBn,
        }))
      );
      pushToast(lang === 'bn' ? 'English থেকে বাংলা অটো-ট্রান্সলেট সম্পন্ন!' : 'Translated English → বাংলা!', 'success');
    }
  }

  async function handleAutoTranslateSectionsOnly(targetLang: 'en' | 'bn') {
    const srcFields: Record<string, string> = {};
    pSections.forEach((sec) => {
      const h = targetLang === 'en' ? sec.headingBn : sec.heading;
      const c = targetLang === 'en' ? sec.contentBn : sec.content;
      if (h?.trim()) srcFields[`sec_h_${sec.id}`] = h;
      if (c?.trim()) srcFields[`sec_c_${sec.id}`] = c;
    });
    const out = await runGeminiTranslate(`sections_${targetLang}`, targetLang, srcFields);
    if (!out) return;
    setPSections((prev) =>
      prev.map((sec) => ({
        ...sec,
        heading: targetLang === 'en' ? out[`sec_h_${sec.id}`] || sec.heading : sec.heading,
        content: targetLang === 'en' ? out[`sec_c_${sec.id}`] || sec.content : sec.content,
        headingBn: targetLang === 'bn' ? out[`sec_h_${sec.id}`] || sec.headingBn : sec.headingBn,
        contentBn: targetLang === 'bn' ? out[`sec_c_${sec.id}`] || sec.contentBn : sec.contentBn,
      }))
    );
    pushToast(
      targetLang === 'en'
        ? 'All sections translated to English!'
        : 'সব সেকশন বাংলায় অনুবাদ হয়েছে!',
      'success'
    );
  }

  async function handleAutoTranslateCategory(targetLang: 'en' | 'bn') {
    const src =
      targetLang === 'en'
        ? { name: catNameBn, description: catDescBn }
        : { name: catName, description: catDesc };
    const out = await runGeminiTranslate(`category_${targetLang}`, targetLang, src);
    if (!out) return;
    if (targetLang === 'en') {
      if (out.name) setCatName(out.name);
      if (out.description) setCatDesc(out.description);
    } else {
      if (out.name) setCatNameBn(out.name);
      if (out.description) setCatDescBn(out.description);
    }
    pushToast(lang === 'bn' ? 'ক্যাটাগরি অনুবাদ সম্পন্ন!' : 'Category translated!', 'success');
  }

  async function handleAutoTranslateBanners(targetLang: 'en' | 'bn') {
    const src =
      targetLang === 'en'
        ? {
            heroHeadline: siteForm.heroHeadlineBn || '',
            heroDescription: siteForm.heroDescriptionBn || '',
            heroCtaText: siteForm.heroCtaTextBn || '',
            announcementText: siteForm.announcementTextBn || '',
          }
        : {
            heroHeadline: siteForm.heroHeadline || '',
            heroDescription: siteForm.heroDescription || '',
            heroCtaText: siteForm.heroCtaText || '',
            announcementText: siteForm.announcementText || '',
          };
    const out = await runGeminiTranslate(`banners_${targetLang}`, targetLang, src);
    if (!out) return;
    if (targetLang === 'en') {
      setSiteForm((prev) => ({
        ...prev,
        heroHeadline: out.heroHeadline || prev.heroHeadline,
        heroDescription: out.heroDescription || prev.heroDescription,
        heroCtaText: out.heroCtaText || prev.heroCtaText,
        announcementText: out.announcementText || prev.announcementText,
      }));
    } else {
      setSiteForm((prev) => ({
        ...prev,
        heroHeadlineBn: out.heroHeadline || prev.heroHeadlineBn,
        heroDescriptionBn: out.heroDescription || prev.heroDescriptionBn,
        heroCtaTextBn: out.heroCtaText || prev.heroCtaTextBn,
        announcementTextBn: out.announcementText || prev.announcementTextBn,
      }));
    }
    pushToast(lang === 'bn' ? 'ব্যানার লেখা অনুবাদ সম্পন্ন!' : 'Banner copy translated!', 'success');
  }

  async function handleAutoTranslatePopup(targetLang: 'en' | 'bn') {
    const src =
      targetLang === 'en'
        ? {
            popupTitle: siteForm.popupTitleBn || '',
            popupDescription: siteForm.popupDescriptionBn || '',
          }
        : {
            popupTitle: siteForm.popupTitle || '',
            popupDescription: siteForm.popupDescription || '',
          };
    const out = await runGeminiTranslate(`popups_${targetLang}`, targetLang, src);
    if (!out) return;
    if (targetLang === 'en') {
      setSiteForm((prev) => ({
        ...prev,
        popupTitle: out.popupTitle || prev.popupTitle,
        popupDescription: out.popupDescription || prev.popupDescription,
      }));
    } else {
      setSiteForm((prev) => ({
        ...prev,
        popupTitleBn: out.popupTitle || prev.popupTitleBn,
        popupDescriptionBn: out.popupDescription || prev.popupDescriptionBn,
      }));
    }
    pushToast(lang === 'bn' ? 'পপআপ লেখা অনুবাদ সম্পন্ন!' : 'Popup copy translated!', 'success');
  }

  async function handleAutoTranslateFooter(targetLang: 'en' | 'bn') {
    const src =
      targetLang === 'en'
        ? { footerText: siteForm.footerTextBn || '' }
        : { footerText: siteForm.footerText || '' };
    const out = await runGeminiTranslate(`footer_${targetLang}`, targetLang, src);
    if (!out) return;
    if (targetLang === 'en') {
      setSiteForm((prev) => ({ ...prev, footerText: out.footerText || prev.footerText }));
    } else {
      setSiteForm((prev) => ({ ...prev, footerTextBn: out.footerText || prev.footerTextBn }));
    }
    pushToast(lang === 'bn' ? 'ফুটার লেখা অনুবাদ সম্পন্ন!' : 'Footer copy translated!', 'success');
  }

  async function handleSelectProductToEdit(prod: Product, jumpTab: AdminTab = 'add_product') {
    setEditingProductId(prod.id);
    setTargetProductId(prod.id);
    setPTitle(prod.title);
    setPTitleBn(prod.titleBn || '');
    setPProjectName(prod.projectName || 'DEVELOPER MAHIR');
    setPShortDesc(prod.shortDescription);
    setPShortDescBn(prod.shortDescriptionBn || '');
    setPDesc(prod.description);
    setPDescBn(prod.descriptionBn || '');
    setPCatId(prod.categoryId);
    setPType(prod.productType);
    setPThumb(prod.thumbnailUrl);
    setPBanner(prod.bannerImageUrl || '');
    setPGalleryText((prod.galleryImages || []).join('\n'));
    setPDemoVideo(prod.demoVideoUrl || '');
    setPVersion(prod.version || 'v1.0');
    setPFileSize(prod.fileSize || '');
    setPCompat(prod.compatibility || '');
    setPCompatBn(prod.compatibilityBn || '');
    setPInstructions(prod.instructions || '');
    setPInstructionsBn(prod.instructionsBn || '');
    setPRegPrice(String(prod.regularPrice));
    setPDiscPrice(String(prod.discountPrice));
    setPIsFree(prod.isFree);
    setPAdUnlock(prod.adUnlockEnabled);
    setPReqAds(String(prod.requiredAdViews || 0));
    setPStatus(prod.status);
    setPFeatured(Boolean(prod.featured));
    setPTrending(Boolean(prod.trending));
    setPBestSeller(Boolean(prod.bestSeller));
    setPRecommended(Boolean(prod.recommended));
    setPSections([...(prod.descriptionSections || [])].sort((a, b) => a.order - b.order));
    setPPrivateFile(null);

    const res = await apiRequest<{
      secret: {
        prompt_content?: string;
        license_key_template?: string;
        private_file_name?: string;
        private_file_size?: string;
        has_file?: boolean;
      } | null;
    }>(`/api/admin/products/${encodeURIComponent(prod.id)}/secret`).catch(() => ({ secret: null }));
    setPPromptSecret(res.secret?.prompt_content || '');
    setPLicenseTpl(res.secret?.license_key_template || '');
    setPExistingFileName(res.secret?.private_file_name || '');
    setPExistingFileSize(res.secret?.private_file_size || '');
    setPExistingHasFile(Boolean(res.secret?.has_file));
    setTab(jumpTab);
  }

  function resetProductForm() {
    setEditingProductId(null);
    setPTitle('');
    setPTitleBn('');
    setPProjectName('DEVELOPER MAHIR');
    setPShortDesc('');
    setPShortDescBn('');
    setPDesc('');
    setPDescBn('');
    setPCatId(categories[0]?.id || 'cat_premium_apk');
    setPType('apk');
    setPThumb('/src/assets/images/cat_premium_apk_1797228863422.jpg');
    setPBanner('');
    setPGalleryText('');
    setPDemoVideo('');
    setPVersion('v1.0');
    setPFileSize('');
    setPCompat('Universal');
    setPCompatBn('');
    setPInstructions('');
    setPInstructionsBn('');
    setPRegPrice('20');
    setPDiscPrice('0');
    setPIsFree(false);
    setPAdUnlock(false);
    setPReqAds('3');
    setPStatus('active');
    setPFeatured(false);
    setPTrending(false);
    setPBestSeller(false);
    setPRecommended(false);
    setPPromptSecret('');
    setPLicenseTpl('');
    setPExistingFileName('');
    setPExistingFileSize('');
    setPExistingHasFile(false);
    setPPrivateFile(null);
    setPSections([]);
  }

  async function saveUpdatedProductObject(updated: Product, extraSecrets?: { promptContent?: string; licenseKeyTemplate?: string }) {
    await saveProductToFirestore(updated);
    await apiRequest('/api/admin/catalog/sync-product', {
      method: 'POST',
      body: JSON.stringify({
        ...updated,
        ...(extraSecrets || {}),
      }),
    });
    await onReloadCatalog();
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!pTitle.trim() && !pTitleBn.trim()) {
      pushToast(
        lang === 'bn' ? 'প্রোডাক্টের নাম লিখুন (বাংলা অথবা English)' : 'Enter product title in Bangla or English',
        'error'
      );
      return;
    }

    setSavingProduct(true);
    try {
      let nextTitle = pTitle.trim();
      let nextTitleBn = pTitleBn.trim();
      let nextShortDesc = pShortDesc.trim();
      let nextShortDescBn = pShortDescBn.trim();
      let nextDesc = pDesc.trim();
      let nextDescBn = pDescBn.trim();
      let nextCompat = pCompat.trim();
      let nextCompatBn = pCompatBn.trim();
      let nextInstructions = pInstructions.trim();
      let nextInstructionsBn = pInstructionsBn.trim();
      let nextSections = [...pSections];

      // Automatic Gemini translation on publish/update when enabled
      if (autoTranslateOnSave) {
        const missingEn: Record<string, string> = {};
        if (!nextTitle && nextTitleBn) missingEn.title = nextTitleBn;
        if (!nextShortDesc && nextShortDescBn) missingEn.shortDescription = nextShortDescBn;
        if (!nextDesc && nextDescBn) missingEn.description = nextDescBn;
        if (!nextCompat && nextCompatBn) missingEn.compatibility = nextCompatBn;
        if (!nextInstructions && nextInstructionsBn) missingEn.instructions = nextInstructionsBn;
        nextSections.forEach((sec) => {
          if (!sec.heading?.trim() && sec.headingBn?.trim()) missingEn[`sec_h_${sec.id}`] = sec.headingBn;
          if (!sec.content?.trim() && sec.contentBn?.trim()) missingEn[`sec_c_${sec.id}`] = sec.contentBn;
        });

        if (Object.keys(missingEn).length > 0) {
          const translatedEn = await runGeminiTranslate('auto_en', 'en', missingEn, true);
          if (translatedEn) {
            if (!nextTitle && translatedEn.title) nextTitle = translatedEn.title;
            if (!nextShortDesc && translatedEn.shortDescription) nextShortDesc = translatedEn.shortDescription;
            if (!nextDesc && translatedEn.description) nextDesc = translatedEn.description;
            if (!nextCompat && translatedEn.compatibility) nextCompat = translatedEn.compatibility;
            if (!nextInstructions && translatedEn.instructions) nextInstructions = translatedEn.instructions;
            nextSections = nextSections.map((sec) => ({
              ...sec,
              heading: sec.heading?.trim() ? sec.heading : translatedEn[`sec_h_${sec.id}`] || sec.heading,
              content: sec.content?.trim() ? sec.content : translatedEn[`sec_c_${sec.id}`] || sec.content,
            }));
          }
        }

        const missingBn: Record<string, string> = {};
        if (!nextTitleBn && nextTitle) missingBn.title = nextTitle;
        if (!nextShortDescBn && nextShortDesc) missingBn.shortDescription = nextShortDesc;
        if (!nextDescBn && nextDesc) missingBn.description = nextDesc;
        if (!nextCompatBn && nextCompat && nextCompat !== 'Universal') missingBn.compatibility = nextCompat;
        if (!nextInstructionsBn && nextInstructions) missingBn.instructions = nextInstructions;
        nextSections.forEach((sec) => {
          if (!sec.headingBn?.trim() && sec.heading?.trim()) missingBn[`sec_h_${sec.id}`] = sec.heading;
          if (!sec.contentBn?.trim() && sec.content?.trim()) missingBn[`sec_c_${sec.id}`] = sec.content;
        });

        if (Object.keys(missingBn).length > 0) {
          const translatedBn = await runGeminiTranslate('auto_bn', 'bn', missingBn, true);
          if (translatedBn) {
            if (!nextTitleBn && translatedBn.title) nextTitleBn = translatedBn.title;
            if (!nextShortDescBn && translatedBn.shortDescription) nextShortDescBn = translatedBn.shortDescription;
            if (!nextDescBn && translatedBn.description) nextDescBn = translatedBn.description;
            if (!nextCompatBn && translatedBn.compatibility) nextCompatBn = translatedBn.compatibility;
            if (!nextInstructionsBn && translatedBn.instructions) nextInstructionsBn = translatedBn.instructions;
            nextSections = nextSections.map((sec) => ({
              ...sec,
              headingBn: sec.headingBn?.trim() ? sec.headingBn : translatedBn[`sec_h_${sec.id}`] || sec.headingBn,
              contentBn: sec.contentBn?.trim() ? sec.contentBn : translatedBn[`sec_c_${sec.id}`] || sec.contentBn,
            }));
          }
        }
      }

      const id = editingProductId || `prod_${Date.now().toString(36)}`;
      const existing = products.find((p) => p.id === id);
      const effectiveEnTitle = nextTitle || nextTitleBn || 'Digital Release';
      const slug =
        effectiveEnTitle
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || id;
      const cat = categories.find((c) => c.id === pCatId);
      const galleryImages = pGalleryText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const productPayload: Product = {
        id,
        title: effectiveEnTitle,
        titleBn: nextTitleBn,
        projectName: pProjectName.trim() || 'DEVELOPER MAHIR',
        slug,
        shortDescription: nextShortDesc || nextShortDescBn || effectiveEnTitle,
        shortDescriptionBn: nextShortDescBn,
        description: nextDesc || nextDescBn || nextShortDesc || nextShortDescBn || effectiveEnTitle,
        descriptionBn: nextDescBn,
        descriptionSections: nextSections.map((s, idx) => ({ ...s, order: idx + 1 })),
        categoryId: pCatId,
        categoryName: cat?.name || 'Digital',
        productType: pType.trim() || 'digital',
        thumbnailUrl: pThumb.trim(),
        bannerImageUrl: pBanner.trim(),
        galleryImages,
        demoVideoUrl: pDemoVideo.trim(),
        version: pVersion.trim(),
        fileSize: pFileSize.trim(),
        compatibility: nextCompat || 'Universal',
        compatibilityBn: nextCompatBn,
        instructions: nextInstructions,
        instructionsBn: nextInstructionsBn,
        regularPrice: Number(pRegPrice || 0),
        discountPrice: Number(pDiscPrice || 0),
        isFree: pIsFree,
        adUnlockEnabled: pAdUnlock,
        requiredAdViews: Number(pReqAds || 0),
        status: pStatus,
        featured: pFeatured,
        trending: pTrending,
        bestSeller: pBestSeller,
        recommended: pRecommended,
        rating: existing?.rating ?? 5.0,
        reviewCount: existing?.reviewCount ?? 0,
        salesCount: existing?.salesCount ?? 0,
        hasDeliverable: true,
        deliverableLabel: pType === 'ai_prompt' ? 'Instant Prompt Unlock' : 'Secure Digital Download',
      };

      await saveUpdatedProductObject(productPayload, {
        promptContent: pPromptSecret,
        licenseKeyTemplate: pLicenseTpl,
      });

      if (pPrivateFile) {
        const fd = new FormData();
        fd.append('file', pPrivateFile);
        const token = await auth.currentUser?.getIdToken();
        const upRes = await fetch(`/api/admin/products/${encodeURIComponent(id)}/upload-file`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        });
        if (!upRes.ok) {
          const errJson = (await upRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || 'Private file upload failed.');
        }
      }

      await loadOverview();
      resetProductForm();
      pushToast(
        lang === 'bn' ? 'প্রোডাক্ট সফলভাবে সংরক্ষিত ও পাবলিশ হয়েছে!' : 'Product saved & published successfully',
        'success'
      );
    } catch (err) {
      pushToast('Product save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleSaveMediaForTarget(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTargetProduct) return;
    try {
      const galleryImages = pGalleryText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);
      await saveUpdatedProductObject({
        ...activeTargetProduct,
        thumbnailUrl: pThumb.trim(),
        bannerImageUrl: pBanner.trim(),
        galleryImages,
        demoVideoUrl: pDemoVideo.trim(),
      });
      pushToast(lang === 'bn' ? 'প্রোডাক্ট মিডিয়া আপডেট হয়েছে' : 'Product media updated', 'success');
    } catch (err) {
      pushToast('Failed to save media', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveSectionsForTarget() {
    if (!activeTargetProduct) return;
    try {
      const normalized = pSections
        .filter((s) => s.heading.trim() || s.content.trim() || (s.headingBn || '').trim() || (s.contentBn || '').trim())
        .map((s, idx) => ({
          ...s,
          heading: s.heading.trim() || (s.headingBn || '').trim() || `Section ${idx + 1}`,
          content: s.content.trim() || (s.contentBn || '').trim() || '',
          headingBn: (s.headingBn || '').trim(),
          contentBn: (s.contentBn || '').trim(),
          order: idx + 1,
          images: (s.images || []).map((u) => u.trim()).filter(Boolean),
        }));
      await saveUpdatedProductObject({
        ...activeTargetProduct,
        descriptionSections: normalized,
      });
      pushToast(lang === 'bn' ? 'ডেসক্রিপশন সেকশন পাবলিশ হয়েছে' : 'Description sections published', 'success');
    } catch (err) {
      pushToast('Failed to save sections', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  function addNewSection() {
    setPSections((prev) => [
      ...prev,
      {
        id: `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        heading: '',
        headingBn: '',
        content: '',
        contentBn: '',
        images: [],
        videoUrl: '',
        order: prev.length + 1,
      },
    ]);
  }

  function moveSection(idx: number, dir: -1 | 1) {
    setPSections((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy.map((s, i) => ({ ...s, order: i + 1 }));
    });
  }

  async function handleSaveDepositBonus(e: React.FormEvent) {
    e.preventDefault();
    setSavingBonus(true);
    try {
      await apiRequest<DepositBonusConfig>('/api/admin/deposit-bonus', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: bonusEnabled,
          title: bonusTitle.trim(),
          description: bonusDesc.trim(),
          bonusPercent: Number(bonusPercent || 0),
          minDeposit: Number(bonusMinDep || 10),
          maxBonus: Number(bonusMaxCap || 0),
        }),
      });
      await Promise.all([loadOverview(), onReloadCatalog()]);
      pushToast(
        lang === 'bn' ? 'ডিপোজিট বোনাস নিয়ম সংরক্ষিত হয়েছে!' : 'Deposit Bonus campaign updated!',
        'success'
      );
    } catch (err) {
      pushToast('Failed to save bonus rule', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingBonus(false);
    }
  }

  async function handleSaveAppConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingAppCfg(true);
    try {
      const updated = await apiRequest<AppReleaseInfo>('/api/admin/app/config', {
        method: 'PUT',
        body: JSON.stringify({
          appName: appName.trim(),
          version: appVersion.trim(),
          changelog: appChangelog.trim(),
          externalUrl: appExternalUrl.trim(),
          enabled: appEnabled,
        }),
      });
      setAppInfo(updated);
      await onReloadCatalog();
      pushToast(lang === 'bn' ? 'অফিশিয়াল অ্যাপ তথ্য আপডেট হয়েছে' : 'Official App metadata saved', 'success');
    } catch (err) {
      pushToast('Failed to save app config', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingAppCfg(false);
    }
  }

  async function handleUploadOfficialApk() {
    if (!appApkFile) {
      pushToast('Choose an .apk or .zip package first', 'info');
      return;
    }
    setUploadingAppApk(true);
    try {
      const fd = new FormData();
      fd.append('file', appApkFile);
      fd.append('appName', appName.trim() || 'DEVELOPER MAHIR App');
      fd.append('version', appVersion.trim() || 'v1.0.0');
      fd.append('changelog', appChangelog.trim());

      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/admin/app/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as AppReleaseInfo & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'App package upload failed.');
      }
      setAppInfo(data);
      setAppApkFile(null);
      await Promise.all([loadOverview(), onReloadCatalog()]);
      pushToast(
        lang === 'bn' ? 'অফিশিয়াল APK পাবলিশ হয়েছে!' : 'Official App Package Uploaded & Published!',
        'success',
        `${data.fileName} (${data.fileSize})`
      );
    } catch (err) {
      pushToast('Upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploadingAppApk(false);
    }
  }

  async function handleSaveUrontopayConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingGw(true);
    try {
      const updated = await apiRequest<UrontopayPublicConfig>('/api/admin/gateway/urontopay', {
        method: 'PUT',
        body: JSON.stringify({
          gatewayName: gwName.trim() || 'Instant Auto Pay',
          enabled: gwEnabled,
          mode: gwMode,
          minDeposit: Number(gwMin || 10),
          maxDeposit: Number(gwMax || 50000),
          clientId: gwClientId.trim() || undefined,
          secretKey: gwSecretKey.trim() || undefined,
          brandKey: gwBrandKey.trim() || undefined,
        }),
      });
      setUrontoCfg(updated);
      setGwName(updated.gatewayName || 'Instant Auto Pay');
      setGwClientId('');
      setGwSecretKey('');
      setGwBrandKey('');
      await loadGatewayConfig();
      pushToast('Primary Gateway Settings Saved', 'success', 'Credentials stored encrypted server-side.');
    } catch (err) {
      pushToast('Gateway save failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingGw(false);
    }
  }

  async function handleSaveCustomGateway(e: React.FormEvent) {
    e.preventDefault();
    if (!cgwName.trim()) return;
    setSavingCgw(true);
    try {
      await apiRequest('/api/admin/gateways', {
        method: 'POST',
        body: JSON.stringify({
          id: cgwId || undefined,
          gatewayName: cgwName.trim(),
          providerType: cgwProvider,
          enabled: cgwEnabled,
          mode: cgwMode,
          minDeposit: Number(cgwMin || 10),
          maxDeposit: Number(cgwMax || 50000),
          createUrl: cgwCreateUrl.trim(),
          verifyUrl: cgwVerifyUrl.trim(),
          clientId: cgwClientId.trim() || undefined,
          secretKey: cgwSecretKey.trim() || undefined,
          brandKey: cgwBrandKey.trim() || undefined,
          instructions: cgwInstructions.trim(),
          isDefault: cgwIsDefault,
        }),
      });
      setCgwId('');
      setCgwName('');
      setCgwCreateUrl('');
      setCgwVerifyUrl('');
      setCgwClientId('');
      setCgwSecretKey('');
      setCgwBrandKey('');
      setCgwInstructions('');
      setCgwIsDefault(false);
      await loadGatewayConfig();
      pushToast('Payment gateway saved & encrypted!', 'success');
    } catch (err) {
      pushToast('Failed to save custom gateway', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingCgw(false);
    }
  }

  async function handleDeleteGateway(id: string) {
    try {
      await apiRequest(`/api/admin/gateways/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadGatewayConfig();
      pushToast('Gateway removed', 'success');
    } catch (err) {
      pushToast('Delete failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveUserRole(uid: string) {
    const draft = roleDrafts[uid];
    if (!draft) return;
    setSavingRoleUid(uid);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
        method: 'POST',
        body: JSON.stringify({
          role: draft.role,
          customTitle: draft.customTitle,
        }),
      });
      await loadOverview();
      pushToast('User permissions updated', 'success');
    } catch (err) {
      pushToast('Role update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingRoleUid(null);
    }
  }

  async function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim() && !catNameBn.trim()) {
      pushToast(lang === 'bn' ? 'ক্যাটাগরির নাম দিন' : 'Category name is required', 'error');
      return;
    }
    try {
      let nextName = catName.trim();
      let nextNameBn = catNameBn.trim();
      let nextDesc = catDesc.trim();
      let nextDescBn = catDescBn.trim();

      if (autoTranslateOnSave) {
        if (!nextName && nextNameBn) {
          const tEn = await runGeminiTranslate('cat_en', 'en', { name: nextNameBn, description: nextDescBn }, true);
          if (tEn) {
            nextName = tEn.name || nextNameBn;
            nextDesc = nextDesc || tEn.description || nextDescBn;
          }
        } else if (!nextNameBn && nextName) {
          const tBn = await runGeminiTranslate('cat_bn', 'bn', { name: nextName, description: nextDesc }, true);
          if (tBn) {
            nextNameBn = tBn.name || '';
            nextDescBn = nextDescBn || tBn.description || '';
          }
        }
      }

      const id = catId || `cat_${Date.now().toString(36)}`;
      const enBase = nextName || nextNameBn;
      const slug = enBase.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || id;
      await saveCategoryToFirestore({
        id,
        name: enBase,
        nameBn: nextNameBn,
        slug,
        description: nextDesc || nextDescBn,
        descriptionBn: nextDescBn,
        imageUrl: catImg.trim(),
        order: Number(catOrder || 1),
        isActive: true,
      });
      setCatId('');
      setCatName('');
      setCatNameBn('');
      setCatDesc('');
      setCatDescBn('');
      await onReloadCatalog();
      pushToast(lang === 'bn' ? 'ক্যাটাগরি সংরক্ষিত হয়েছে' : 'Category saved', 'success');
    } catch (err) {
      pushToast('Category error', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleReviewDeposit(id: string, decision: 'approved' | 'rejected') {
    try {
      await apiRequest(`/api/admin/deposits/${encodeURIComponent(id)}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await loadOverview();
      pushToast(`Deposit ${decision}`, 'success');
    } catch (err) {
      pushToast('Action failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleWalletAdjust(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/wallet/adjust', {
        method: 'POST',
        body: JSON.stringify({
          uid: adjUid,
          amount: Number(adjAmount),
          reason: adjReason,
        }),
      });
      setAdjAmount('');
      setAdjReason('');
      await loadOverview();
      pushToast('Wallet adjusted with audit entry', 'success');
    } catch (err) {
      pushToast('Adjustment failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSavePaymentMethod(e: React.FormEvent) {
    e.preventDefault();
    try {
      const id = pmId || `pm_${Date.now().toString(36)}`;
      await savePaymentMethodToFirestore({
        id,
        name: pmName.trim(),
        provider: pmProvider.trim(),
        mode: pmMode,
        merchantNumber: pmMerchant.trim(),
        minDeposit: Number(pmMin || 10),
        maxDeposit: Number(pmMax || 25000),
        instructions: pmInstructions.trim(),
        isActive: true,
        order: paymentMethods.length + 1,
      });
      setPmId('');
      setPmName('');
      setPmMerchant('');
      setPmInstructions('');
      await onReloadCatalog();
      pushToast('Payment method saved', 'success');
    } catch (err) {
      pushToast('Failed to save payment method', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveReferralSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/referral-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: refEnabled,
          rewardAmount: Number(refReward),
          minQualifyingPurchase: Number(refMinPurchase),
          maxRewardsPerUser: Number(refMaxPerUser),
          autoApprove: refAutoApprove,
          withdrawalEnabled: refWithdrawals,
          campaignStart: '2026-01-01',
          campaignEnd: '2027-12-31',
        }),
      });
      await loadOverview();
      pushToast('Referral rules updated', 'success');
    } catch (err) {
      pushToast('Failed to update rules', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveAdCampaign(e: React.FormEvent) {
    e.preventDefault();
    try {
      const id = adId || `ad_${Date.now().toString(36)}`;
      await saveAdCampaignToFirestore({
        id,
        providerName: adProvider.trim(),
        placement: adPlacement,
        adFormat,
        adUnitId: adUnitId.trim(),
        supportsRewarded: adFormat === 'rewarded' && adSupportsRewarded,
        isActive: true,
        dailyUserLimit: Number(adDailyLimit || 0),
        rewardAmountBdt: 0,
        frequencySeconds: Number(adFreqSec || 0),
        eligibleProductIds: [],
        startDate: adStart,
        endDate: adEnd,
      });
      setAdId('');
      setAdUnitId('');
      await onReloadCatalog();
      pushToast('Ad campaign configuration saved', 'success');
    } catch (err) {
      pushToast('Ad config error', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleSaveSiteSettings(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveSiteSettingsToFirestore(siteForm);
      await onReloadCatalog();
      pushToast('Website settings published', 'success');
    } catch (err) {
      pushToast('Settings save failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleBroadcast(e: React.FormEvent) {
    e.preventDefault();
    try {
      await broadcastNotificationToFirestore({
        id: `ntf_${Date.now().toString(36)}`,
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        type: 'announcement',
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      pushToast('Announcement broadcast to all users', 'success');
    } catch (err) {
      pushToast('Broadcast error', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  const totalSales = (overview?.purchases || []).reduce((acc, p) => acc + Number(p.amount_paid || 0), 0);
  const totalApprovedDeposits = (overview?.deposits || [])
    .filter((d) => d.status === 'approved')
    .reduce((acc, d) => acc + Number(d.amount || 0), 0);
  const totalUrontoDeposits = (overview?.gatewayTransactions || [])
    .filter((g) => g.status === 'successful')
    .reduce((acc, g) => acc + Number(g.amount || 0), 0);
  const pendingDeposits = (overview?.deposits || []).filter((d) => d.status === 'pending');
  const totalBonusGiven = (overview?.transactions || [])
    .filter((tx) => tx.type === 'deposit_bonus')
    .reduce((acc, tx) => acc + Number(tx.amount || 0), 0);

  // Bonus Live Simulator calculation
  const simDeposit = Math.max(0, Number(bonusSimAmount || 0));
  const simPct = Math.max(0, Number(bonusPercent || 0));
  const simMin = Math.max(1, Number(bonusMinDep || 10));
  const simMax = Math.max(0, Number(bonusMaxCap || 0));
  const simRawBonus = bonusEnabled && simDeposit >= simMin ? (simDeposit * simPct) / 100 : 0;
  const simFinalBonus = simMax > 0 ? Math.min(simRawBonus, simMax) : simRawBonus;
  const simTotal = simDeposit + simFinalBonus;

  const chartData = useMemo(() => {
    const purchasesList = overview?.purchases || [];
    const gwList = (overview?.gatewayTransactions || []).filter((g) => g.status === 'successful');
    const days: { label: string; sales: number; deposits: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const isoPrefix = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const daySales = purchasesList
        .filter((p) => (p.created_at || '').startsWith(isoPrefix))
        .reduce((a, b) => a + Number(b.amount_paid || 0), 0);
      const dayDeps = gwList
        .filter((g) => (g.created_at || '').startsWith(isoPrefix))
        .reduce((a, b) => a + Number(b.amount || 0), 0);
      days.push({ label, sales: daySales, deposits: dayDeps });
    }
    const maxVal = Math.max(100, ...days.map((x) => Math.max(x.sales, x.deposits)));
    return { days, maxVal };
  }, [overview]);

  const navGroups: { group: string; items: { id: AdminTab; labelEn: string; labelBn: string; icon: React.ReactNode }[] }[] = [
    {
      group: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Command & Analytics',
      items: [{ id: 'overview', labelEn: 'Overview Studio', labelBn: 'ওভারভিউ স্টুডিও', icon: <BarChart3 className="w-4 h-4" /> }],
    },
    {
      group: lang === 'bn' ? 'প্রোডাক্ট ও ক্যাটালগ' : 'Catalog & Assets',
      items: [
        { id: 'product_manager', labelEn: 'Product Manager', labelBn: 'প্রোডাক্ট ম্যানেজার', icon: <Package className="w-4 h-4" /> },
        { id: 'add_product', labelEn: 'Add / Edit Product', labelBn: 'নতুন / এডিট প্রোডাক্ট', icon: <PlusCircle className="w-4 h-4" /> },
        { id: 'category_manager', labelEn: 'Category Manager', labelBn: 'ক্যাটাগরি ম্যানেজার', icon: <FolderKanban className="w-4 h-4" /> },
        { id: 'media_manager', labelEn: 'Product Media', labelBn: 'প্রোডাক্ট মিডিয়া', icon: <ImageIcon className="w-4 h-4" /> },
        { id: 'description_editor', labelEn: 'Multi-Descriptions', labelBn: 'মাল্টি ডেসক্রিপশন', icon: <FileText className="w-4 h-4" /> },
        { id: 'pricing_manager', labelEn: 'Pricing Manager', labelBn: 'প্রাইসিং ম্যানেজার', icon: <DollarSign className="w-4 h-4" /> },
      ],
    },
    {
      group: lang === 'bn' ? 'বোনাস ও অ্যাপ রিলিজ' : 'Growth, Bonus & App',
      items: [
        { id: 'deposit_bonus', labelEn: 'Deposit Bonus', labelBn: 'ডিপোজিট বোনাস', icon: <Gift className="w-4 h-4" /> },
        { id: 'app_release', labelEn: 'Official App / APK', labelBn: 'অফিশিয়াল অ্যাপ / APK', icon: <Smartphone className="w-4 h-4" /> },
        { id: 'rewarded_ads', labelEn: 'Rewarded Ads', labelBn: 'রিওয়ার্ডেড অ্যাডস', icon: <Video className="w-4 h-4" /> },
        { id: 'ad_networks', labelEn: 'Ad Networks', labelBn: 'অ্যাড নেটওয়ার্ক', icon: <Megaphone className="w-4 h-4" /> },
        { id: 'referrals', labelEn: 'Referral Settings', labelBn: 'রেফারেল সেটিংস', icon: <Award className="w-4 h-4" /> },
      ],
    },
    {
      group: lang === 'bn' ? 'গেটওয়ে ও ইউজার' : 'Gateways & Users',
      items: [
        { id: 'gateway_settings', labelEn: 'Payment Gateways', labelBn: 'পেমেন্ট গেটওয়ে', icon: <CreditCard className="w-4 h-4" /> },
        { id: 'users', labelEn: 'Users & Admin Roles', labelBn: 'ইউজার ও কাস্টম অ্যাডমিন', icon: <UserCog className="w-4 h-4" /> },
        { id: 'wallet', labelEn: 'Wallet Ledger', labelBn: 'ওয়ালেট লেজার', icon: <Wallet className="w-4 h-4" /> },
        { id: 'deposits', labelEn: 'Deposit Queue', labelBn: 'ডিপোজিট তালিকা', icon: <Receipt className="w-4 h-4" /> },
        { id: 'purchases', labelEn: 'Orders & Unlocks', labelBn: 'অর্ডার ও আনলক', icon: <Layers className="w-4 h-4" /> },
      ],
    },
    {
      group: lang === 'bn' ? 'ডিজাইন ও ছবি' : 'Design, Images & Security',
      items: [
        { id: 'website_images', labelEn: 'All Website Images', labelBn: 'ওয়েবসাইটের সব ছবি', icon: <ImageIcon className="w-4 h-4" /> },
        { id: 'banners', labelEn: 'Banner Studio', labelBn: 'ব্যানার স্টুডিও', icon: <Sparkles className="w-4 h-4" /> },
        { id: 'popups', labelEn: 'Welcome Popup', labelBn: 'ওয়েলকাম পপআপ', icon: <MessageSquare className="w-4 h-4" /> },
        { id: 'appearance', labelEn: '8 UI Themes & Brand', labelBn: '৮টি থিম ও ব্র্যান্ড', icon: <Palette className="w-4 h-4" /> },
        { id: 'social', labelEn: 'Social & Support', labelBn: 'সোশ্যাল ও সাপোর্ট', icon: <Share2 className="w-4 h-4" /> },
        { id: 'security', labelEn: 'Broadcast & Security', labelBn: 'ব্রডকাস্ট ও সিকিউরিটি', icon: <Lock className="w-4 h-4" /> },
      ],
    },
  ];

  const filteredNavGroups = useMemo(() => {
    const q = moduleFilter.trim().toLowerCase();
    if (!q) return navGroups;
    return navGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) => i.labelEn.toLowerCase().includes(q) || i.labelBn.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [navGroups, moduleFilter]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.titleBn || '').toLowerCase().includes(q) ||
        (p.projectName || '').toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
    );
  }, [products, prodSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (overview?.users || []).filter((u) => {
      if (userRoleFilter === 'banned' && !u.is_banned) return false;
      if (userRoleFilter === 'admin' && u.role !== 'admin') return false;
      if (userRoleFilter === 'moderator' && u.role !== 'moderator') return false;
      if (userRoleFilter === 'user' && u.role !== 'user') return false;
      if (!q) return true;
      return (
        u.display_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.account_id.toLowerCase().includes(q) ||
        (u.custom_title || '').toLowerCase().includes(q)
      );
    });
  }, [overview?.users, userSearch, userRoleFilter]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Unique Command Studio Top Header */}
      <div className="glass-panel glass-glow-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-[11px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-lg"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-secondary)' }}
            >
              DEVELOPER MAHIR · COMMAND STUDIO
            </span>
            <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-lg border" style={{ borderColor: 'var(--border-hairline)', color: bonusEnabled ? '#34d399' : 'var(--text-muted)' }}>
              {bonusEnabled ? `Bonus +${bonusPercent}% Live` : 'Bonus Off'}
            </span>
            <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-lg border" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
              App {appInfo?.version || 'v1.0.0'} ({appInfo?.downloadCount ?? 0} DL)
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {lang === 'bn' ? 'অ্যাডমিন কমান্ড স্টুডিও' : 'Unified Admin Command Studio'}
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {t('adminWorkspaceSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--text-primary)',
            }}
          >
            <Languages className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
            <span>{lang === 'en' ? 'বাংলা মোড' : 'English Mode'}</span>
          </button>

          <RippleButton
            type="button"
            onClick={handleSeedFirestore}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            {lang === 'bn' ? 'ফায়ারস্টোর সিঙ্ক' : 'Sync Catalog to Firestore'}
          </RippleButton>

          <RippleButton
            type="button"
            loading={loadingOverview}
            loadingText={lang === 'bn' ? 'আপডেট হচ্ছে...' : 'Refreshing...'}
            onClick={() => {
              void loadOverview();
              void loadGatewayConfig();
              void loadGatewayTransactions(gwStatusFilter);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              color: 'var(--accent-foreground)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {lang === 'bn' ? 'রিফ্রেশ ডেটা' : 'Refresh Data'}
          </RippleButton>
        </div>
      </div>

      {/* Main Sidebar + Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Glass Command Navigation Rail */}
        <aside className="lg:col-span-3 glass-panel glass-glow-border rounded-2xl p-3 space-y-4 lg:sticky lg:top-20 max-h-[82vh] overflow-y-auto">
          <div className="relative px-1">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-3 opacity-55" />
            <input
              type="search"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              placeholder={lang === 'bn' ? 'মডিউল খুঁজুন...' : 'Jump to module...'}
              className="w-full pl-8 pr-3 py-2 rounded-xl text-xs border bg-transparent"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            />
          </div>

          {filteredNavGroups.map((g) => (
            <div key={g.group} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                {g.group}
              </p>
              <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
                {g.items.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer"
                      style={{
                        background: active
                          ? 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))'
                          : 'transparent',
                        color: active ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.icon}
                      <span>{lang === 'bn' ? item.labelBn : item.labelEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Workspace Content */}
        <div className="lg:col-span-9 space-y-6">
          {/* 1. OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: lang === 'bn' ? 'মোট ইউজার' : 'Registered Users', value: overview?.users.length ?? 0 },
                  { label: lang === 'bn' ? 'সক্রিয় প্রোডাক্ট' : 'Active Products', value: products.filter((p) => p.status === 'active').length },
                  { label: lang === 'bn' ? 'মোট অর্ডার' : 'Total Orders', value: overview?.purchases.length ?? 0 },
                  { label: lang === 'bn' ? 'মোট বিক্রি' : 'Marketplace Sales', value: `${settings.currencySymbol}${totalSales.toFixed(0)}` },
                  { label: lang === 'bn' ? 'গেটওয়ে ডিপোজিট' : 'Gateway Verified', value: `${settings.currencySymbol}${totalUrontoDeposits.toFixed(0)}` },
                  { label: lang === 'bn' ? 'ম্যানুয়াল অনুমোদিত' : 'Manual Approved', value: `${settings.currencySymbol}${totalApprovedDeposits.toFixed(0)}` },
                  { label: lang === 'bn' ? 'ডিপোজিট বোনাস প্রদান' : 'Bonuses Credited', value: `${settings.currencySymbol}${totalBonusGiven.toFixed(0)}` },
                  { label: lang === 'bn' ? 'পেন্ডিং ম্যানুয়াল' : 'Pending Manual', value: pendingDeposits.length },
                ].map((kpi) => (
                  <div key={kpi.label} className="glass-panel glass-glow-border rounded-2xl p-4 space-y-1">
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{kpi.label}</p>
                    <p className="text-xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Quick Command Shortcuts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setTab('deposit_bonus')}
                  className="glass-panel glass-glow-border rounded-2xl p-4 text-left space-y-1.5 hover:-translate-y-0.5 transition-transform cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Gift className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                    <span className={`text-[11px] font-bold ${bonusEnabled ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {bonusEnabled ? `+${bonusPercent}% ACTIVE` : 'PAUSED'}
                    </span>
                  </div>
                  <p className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'ডিপোজিট বোনাস কন্ট্রোল' : 'Deposit Bonus Rules'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Min {settings.currencySymbol}{bonusMinDep} · Max {Number(bonusMaxCap) > 0 ? `${settings.currencySymbol}${bonusMaxCap}` : 'Unlimited'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('app_release')}
                  className="glass-panel glass-glow-border rounded-2xl p-4 text-left space-y-1.5 hover:-translate-y-0.5 transition-transform cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <Smartphone className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                    <span className="text-[11px] font-mono-tabular text-emerald-400">
                      {appInfo?.version || 'v1.0.0'}
                    </span>
                  </div>
                  <p className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'অফিশিয়াল অ্যাপ ও APK' : 'Official App & APK'}
                  </p>
                  <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                    {appInfo?.hasFile ? `${appInfo.fileName} (${appInfo.fileSize})` : 'PWA Ready · Upload APK'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setTab('gateway_settings')}
                  className="glass-panel glass-glow-border rounded-2xl p-4 text-left space-y-1.5 hover:-translate-y-0.5 transition-transform cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <CreditCard className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                    <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--accent-secondary)' }}>
                      {customGws.filter((g) => g.enabled && g.configured).length} Visible Gateways
                    </span>
                  </div>
                  <p className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'মাল্টি পেমেন্ট গেটওয়ে' : 'Multi-Gateway Hub'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Automated + Custom API Gateways
                  </p>
                </button>
              </div>

              {/* SVG Revenue & Deposit Chart */}
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      7-Day Sales & Gateway Deposit Velocity
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Live daily comparison of product revenue vs verified gateway deposits ({settings.currencySymbol} BDT)
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-violet-500" />
                      Sales
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                      Deposits
                    </span>
                  </div>
                </div>

                <div className="h-44 flex items-end justify-between gap-2 pt-4">
                  {chartData.days.map((d) => {
                    const salesH = Math.max(4, Math.round((d.sales / chartData.maxVal) * 120));
                    const depH = Math.max(4, Math.round((d.deposits / chartData.maxVal) * 120));
                    return (
                      <div key={d.label} className="flex-1 flex flex-col items-center gap-2">
                        <div className="flex items-end gap-1.5 h-32">
                          <div
                            title={`Sales: ${settings.currencySymbol}${d.sales}`}
                            className="w-3 sm:w-4 rounded-t-md bg-violet-500/85 transition-all"
                            style={{ height: `${salesH}px` }}
                          />
                          <div
                            title={`Deposits: ${settings.currencySymbol}${d.deposits}`}
                            className="w-3 sm:w-4 rounded-t-md bg-sky-500/85 transition-all"
                            style={{ height: `${depH}px` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          {d.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-3">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Recent Security & Admin Audit Trail
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                        <th className="py-2 pr-3">Actor</th>
                        <th className="py-2 pr-3">Action</th>
                        <th className="py-2 pr-3">Target</th>
                        <th className="py-2">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                      {(overview?.auditLogs || []).slice(0, 8).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3" style={{ color: 'var(--text-secondary)' }}>{log.actor_email}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>{log.action}</td>
                          <td className="py-2.5 pr-3 font-mono-tabular" style={{ color: 'var(--text-muted)' }}>{log.target_id}</td>
                          <td className="py-2.5 font-mono-tabular" style={{ color: 'var(--text-muted)' }}>{log.created_at.slice(0, 19).replace('T', ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. PRODUCT MANAGER (WITH EDIT & LIVE PREVIEW + DIRECT DOWNLOAD) */}
          {tab === 'product_manager' && (
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'প্রোডাক্ট ক্যাটালগ ম্যানেজার' : 'Product Catalog Manager'} ({filteredProducts.length})
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn'
                      ? 'প্রোডাক্ট এডিট করে ছবি, বাংলা/ইংরেজি বিবরণ ও লাইভ প্রিভিউ দেখুন অথবা ফাইল ডাউনলোড করুন।'
                      : 'Click Edit & Preview to customize images, Bangla/English copy, and see live storefront appearance.'}
                  </p>
                </div>
                <RippleButton
                  type="button"
                  onClick={() => {
                    resetProductForm();
                    setTab('add_product');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'bn' ? 'নতুন প্রোডাক্ট' : 'New Product'}
                </RippleButton>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3.5 opacity-55" />
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder={lang === 'bn' ? 'বাংলা বা ইংরেজি নামে প্রোডাক্ট খুঁজুন...' : 'Filter by product name (EN / বাংলা), project name, or category...'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="space-y-3">
                {filteredProducts.map((prod) => {
                  const fileMeta = overview?.productFiles?.[prod.id];
                  const localizedTitle = pickLangText(lang, prod.title, prod.titleBn);
                  return (
                    <div
                      key={prod.id}
                      className="p-4 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-16 h-12 rounded-xl overflow-hidden shrink-0 border" style={{ borderColor: 'var(--border-hairline)' }}>
                          <ResilientImage src={prod.thumbnailUrl} alt={localizedTitle} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {localizedTitle}
                            </p>
                            {prod.titleBn && (
                              <span
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-secondary)' }}
                              >
                                বাংলা ✓
                              </span>
                            )}
                          </div>
                          <p className="text-xs truncate" style={{ color: 'var(--accent-secondary)' }}>
                            {prod.projectName || 'DEVELOPER MAHIR'} · {prod.categoryName}
                          </p>
                          <p className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                            {prod.isFree ? 'Free' : `${settings.currencySymbol}${prod.discountPrice || prod.regularPrice}`} · Status: {prod.status} · Images: {1 + (prod.bannerImageUrl ? 1 : 0) + (prod.galleryImages || []).length}
                          </p>
                          {fileMeta?.hasFile && (
                            <p className="text-[11px] font-mono-tabular text-emerald-400 mt-0.5 truncate">
                              Attached File: {fileMeta.fileName} ({fileMeta.fileSize})
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {fileMeta?.hasFile && (
                          <button
                            type="button"
                            disabled={downloadingAssetId === prod.id}
                            onClick={() => void handleAdminDownloadAsset(prod.id, fileMeta.fileName)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingAssetId === prod.id
                              ? 'Downloading...'
                              : lang === 'bn'
                                ? 'ফাইল ডাউনলোড'
                                : 'Download File'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSelectProductToEdit(prod, 'add_product')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                            color: 'var(--accent-foreground)',
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'এডিট ও প্রিভিউ' : 'Edit & Preview'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSelectProductToEdit(prod, 'media_manager')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                        >
                          {lang === 'bn' ? 'ছবি / মিডিয়া' : 'Media'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSelectProductToEdit(prod, 'description_editor')}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                        >
                          {lang === 'bn' ? 'সেকশন' : 'Sections'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteProductFromFirestore(prod.id);
                            await apiRequest(`/api/admin/catalog/product/${encodeURIComponent(prod.id)}`, {
                              method: 'DELETE',
                            });
                            await onReloadCatalog();
                            await loadOverview();
                            pushToast('Product deleted', 'success');
                          }}
                          aria-label={`Delete ${prod.title}`}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. ADD / EDIT PRODUCT + AUTO-TRANSLATE + IMAGES + LIVE PREVIEW */}
          {tab === 'add_product' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleSaveProduct} className="xl:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {editingProductId
                        ? lang === 'bn'
                          ? 'প্রোডাক্ট এডিট ও কাস্টমাইজ করুন'
                          : 'Edit & Customize Digital Product'
                        : lang === 'bn'
                          ? 'নতুন প্রোডাক্ট আপলোড করুন'
                          : 'Add New Digital Product'}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'বাংলায় লিখুন — অটো ট্রান্সলেট করে দিবে! ছবি আপলোড করে ডানপাশে লাইভ প্রিভিউ দেখুন।'
                        : 'Write in Bangla or English, customize all images, auto-translate via AI, and preview live on the right.'}
                    </p>
                  </div>
                  {editingProductId && (
                    <button type="button" onClick={resetProductForm} className="text-xs underline cursor-pointer">
                      {lang === 'bn' ? '+ নতুন প্রোডাক্ট তৈরি করুন' : 'Switch to New Product'}
                    </button>
                  )}
                </div>

                {/* Bilingual AI Auto-Translate Command Bar */}
                <div
                  className="p-4 rounded-2xl border space-y-3"
                  style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      <Languages className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                      <span>{lang === 'bn' ? 'বাংলা ↔ English অটো ট্রান্সলেট স্টুডিও' : 'Bangla ↔ English Auto-Translate Studio'}</span>
                    </div>

                    <div
                      className="inline-flex rounded-lg border p-0.5 text-[11px]"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      {([
                        { id: 'both', label: lang === 'bn' ? 'দুটোই' : 'Both' },
                        { id: 'bn', label: 'বাংলা' },
                        { id: 'en', label: 'English' },
                      ] as const).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setAuthorLangMode(m.id)}
                          className="px-2.5 py-1 rounded-md font-semibold cursor-pointer"
                          style={{
                            backgroundColor: authorLangMode === m.id ? 'var(--accent-primary)' : 'transparent',
                            color: authorLangMode === m.id ? 'var(--accent-foreground)' : 'var(--text-muted)',
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <RippleButton
                      type="button"
                      loading={translatingScope === 'product_en'}
                      loadingText={lang === 'bn' ? 'অনুবাদ হচ্ছে...' : 'Translating...'}
                      onClick={() => void handleAutoTranslateProduct('en')}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        color: 'var(--accent-foreground)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      বাংলা → English Auto-Translate
                    </RippleButton>

                    <RippleButton
                      type="button"
                      loading={translatingScope === 'product_bn'}
                      loadingText={lang === 'bn' ? 'অনুবাদ হচ্ছে...' : 'Translating...'}
                      onClick={() => void handleAutoTranslateProduct('bn')}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                      English → বাংলা Auto-Translate
                    </RippleButton>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={autoTranslateOnSave}
                      onChange={(e) => setAutoTranslateOnSave(e.target.checked)}
                    />
                    <span>
                      {lang === 'bn'
                        ? 'সেভ করার সময় খালি ভাষাটি অটো-ট্রান্সলেট করে পূরণ করবে'
                        : 'Auto-translate missing language automatically when Publishing / Updating'}
                    </span>
                  </label>
                </div>

                {/* Title (Bangla & English) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(authorLangMode === 'both' || authorLangMode === 'bn') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                        প্রোডাক্টের নাম (বাংলা)
                      </span>
                      <input
                        type="text"
                        value={pTitleBn}
                        onChange={(e) => setPTitleBn(e.target.value)}
                        placeholder="যেমন: প্রিমিয়াম ভিডিও এডিটর প্রো APK"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                  {(authorLangMode === 'both' || authorLangMode === 'en') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Product Title (English)
                      </span>
                      <input
                        type="text"
                        value={pTitle}
                        onChange={(e) => setPTitle(e.target.value)}
                        placeholder="e.g. UltraEdit Pro APK"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                </div>

                {/* Short Summary (Bangla & English) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(authorLangMode === 'both' || authorLangMode === 'bn') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                        সংক্ষিপ্ত বিবরণ / কার্ড সামারি (বাংলা)
                      </span>
                      <input
                        type="text"
                        value={pShortDescBn}
                        onChange={(e) => setPShortDescBn(e.target.value)}
                        placeholder="কার্ডে দেখানোর সংক্ষিপ্ত বাংলা বিবরণ"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                  {(authorLangMode === 'both' || authorLangMode === 'en') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Short Card Summary (English)
                      </span>
                      <input
                        type="text"
                        value={pShortDesc}
                        onChange={(e) => setPShortDesc(e.target.value)}
                        placeholder="Short Card Summary (English)"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                </div>

                {/* Full Description (Bangla & English) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(authorLangMode === 'both' || authorLangMode === 'bn') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                        বিস্তারিত বিবরণ (বাংলা)
                      </span>
                      <textarea
                        rows={4}
                        value={pDescBn}
                        onChange={(e) => setPDescBn(e.target.value)}
                        placeholder="প্রোডাক্টের সম্পূর্ণ ফিচার ও বিস্তারিত বাংলায় লিখুন..."
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                  {(authorLangMode === 'both' || authorLangMode === 'en') && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Main Description (English)
                      </span>
                      <textarea
                        rows={4}
                        value={pDesc}
                        onChange={(e) => setPDesc(e.target.value)}
                        placeholder="Main Product Description (English)"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  )}
                </div>

                {/* Universal Image Customizer directly inside Add/Edit Product */}
                <div className="space-y-3">
                  <AdminImageControl
                    label={lang === 'bn' ? 'প্রোডাক্ট মেইন থাম্বনেইল ছবি' : 'Product Main Thumbnail Image'}
                    hint={lang === 'bn' ? 'কার্ড এবং ক্যাটালগে এই ছবি দেখাবে' : 'Shown on storefront product cards and catalog'}
                    value={pThumb}
                    onChange={setPThumb}
                  />
                  <AdminImageControl
                    label={lang === 'bn' ? 'প্রোডাক্ট ডিটেইলস টপ ব্যানার (ঐচ্ছিক)' : 'Product Detail Page Top Banner (Optional)'}
                    hint={lang === 'bn' ? 'প্রোডাক্ট পেজের একদম উপরে ব্যানার হিসেবে দেখাবে' : 'Wide hero banner rendered at top of the product detail page'}
                    value={pBanner}
                    onChange={setPBanner}
                    aspect="banner"
                  />
                  <GalleryImagesControl
                    label={lang === 'bn' ? 'গ্যালারি স্ক্রিনশট ছবি' : 'Gallery & Screenshot Images'}
                    hint={lang === 'bn' ? 'একাধিক স্ক্রিনশট আপলোড করুন বা লাইব্রেরি থেকে নিন' : 'Upload multiple screenshots or pick from website library'}
                    images={pGalleryText.split('\n').map((s) => s.trim()).filter(Boolean)}
                    onChange={(imgs) => setPGalleryText(imgs.join('\n'))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={pProjectName}
                    onChange={(e) => setPProjectName(e.target.value)}
                    placeholder="Website / Project Name (e.g. DEVELOPER MAHIR)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="url"
                    value={pDemoVideo}
                    onChange={(e) => setPDemoVideo(e.target.value)}
                    placeholder="Demo Video URL (Optional)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={pCatId}
                    onChange={(e) => setPCatId(e.target.value)}
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{pickLangText(lang, c.name, c.nameBn)}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={pType}
                    onChange={(e) => setPType(e.target.value)}
                    placeholder="Type (apk, ai_prompt, zip, html...)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <select
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as 'active' | 'draft' | 'archived')}
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    <option value="active">Status: Active</option>
                    <option value="draft">Status: Draft</option>
                    <option value="archived">Status: Archived</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <input
                    type="number"
                    min={0}
                    value={pRegPrice}
                    onChange={(e) => setPRegPrice(e.target.value)}
                    placeholder="Price (৳)"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={pDiscPrice}
                    onChange={(e) => setPDiscPrice(e.target.value)}
                    placeholder="Discount (৳)"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={pReqAds}
                    onChange={(e) => setPReqAds(e.target.value)}
                    placeholder="Required Ads (e.g. 40)"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={pVersion}
                    onChange={(e) => setPVersion(e.target.value)}
                    placeholder="Version (v1.0)"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={pFileSize}
                    onChange={(e) => setPFileSize(e.target.value)}
                    placeholder="File Size (e.g. 14 MB)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={pCompatBn}
                    onChange={(e) => setPCompatBn(e.target.value)}
                    placeholder="সাপোর্ট / উপযোগিতা (বাংলা)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={pCompat}
                    onChange={(e) => setPCompat(e.target.value)}
                    placeholder="Compatibility (English)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(authorLangMode === 'both' || authorLangMode === 'bn') && (
                    <textarea
                      rows={2}
                      value={pInstructionsBn}
                      onChange={(e) => setPInstructionsBn(e.target.value)}
                      placeholder="ইনস্টলেশন বা ব্যবহার নির্দেশিকা (বাংলা - ঐচ্ছিক)"
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  )}
                  {(authorLangMode === 'both' || authorLangMode === 'en') && (
                    <textarea
                      rows={2}
                      value={pInstructions}
                      onChange={(e) => setPInstructions(e.target.value)}
                      placeholder="Installation & Usage Notes (English - Optional)"
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  )}
                </div>

                <textarea
                  rows={3}
                  value={pPromptSecret}
                  onChange={(e) => setPPromptSecret(e.target.value)}
                  placeholder="Private Prompt / License Content (hidden on backend until purchase or rewarded ad unlock)"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono-tabular border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={pLicenseTpl}
                    onChange={(e) => setPLicenseTpl(e.target.value)}
                    placeholder="License Key Prefix (optional)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <div className="p-2.5 rounded-xl border flex items-center justify-between gap-2" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                      {pPrivateFile
                        ? pPrivateFile.name
                        : pExistingHasFile
                          ? `Current: ${pExistingFileName} (${pExistingFileSize})`
                          : 'Private File (APK / ZIP / HTML)'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {editingProductId && pExistingHasFile && (
                        <button
                          type="button"
                          onClick={() => void handleAdminDownloadAsset(editingProductId, pExistingFileName)}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 cursor-pointer inline-flex items-center gap-1"
                          title="Download current server deliverable"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      )}
                      <label className="cursor-pointer px-3 py-1 rounded-lg text-xs font-semibold" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }}>
                        <Upload className="w-3.5 h-3.5 inline mr-1" />
                        Choose
                        <input
                          type="file"
                          accept=".apk,.zip,.html,.css,.js,.ts,.json,.pdf,.txt,.rar,.7z"
                          onChange={(e) => setPPrivateFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs">
                  {[
                    { label: 'Free', val: pIsFree, set: setPIsFree },
                    { label: 'Rewarded Ad Unlock', val: pAdUnlock, set: setPAdUnlock },
                    { label: 'Featured', val: pFeatured, set: setPFeatured },
                    { label: 'Trending', val: pTrending, set: setPTrending },
                    { label: 'Best Seller', val: pBestSeller, set: setPBestSeller },
                    { label: 'Recommended', val: pRecommended, set: setPRecommended },
                  ].map((chk) => (
                    <label key={chk.label} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={chk.val} onChange={(e) => chk.set(e.target.checked)} />
                      <span>{chk.label}</span>
                    </label>
                  ))}
                </div>

                <RippleButton
                  type="submit"
                  loading={savingProduct}
                  loadingText={lang === 'bn' ? 'পাবলিশ হচ্ছে...' : 'Publishing Product & Secrets...'}
                  className="px-6 py-3 rounded-xl text-xs font-semibold min-h-[44px]"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {editingProductId
                    ? lang === 'bn'
                      ? 'প্রোডাক্ট আপডেট করুন'
                      : 'Update Product'
                    : lang === 'bn'
                      ? 'ডিজিটাল প্রোডাক্ট পাবলিশ করুন'
                      : 'Publish Digital Product'}
                </RippleButton>
              </form>

              {/* Right Sticky Live Storefront Example Preview */}
              <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4">
                <ProductLivePreview
                  currencySymbol={settings.currencySymbol}
                  category={categories.find((c) => c.id === pCatId)}
                  product={{
                    title: pTitle,
                    titleBn: pTitleBn,
                    projectName: pProjectName,
                    shortDescription: pShortDesc,
                    shortDescriptionBn: pShortDescBn,
                    description: pDesc,
                    descriptionBn: pDescBn,
                    thumbnailUrl: pThumb,
                    bannerImageUrl: pBanner,
                    galleryImages: pGalleryText.split('\n').map((s) => s.trim()).filter(Boolean),
                    version: pVersion,
                    regularPrice: Number(pRegPrice || 0),
                    discountPrice: Number(pDiscPrice || 0),
                    isFree: pIsFree,
                    adUnlockEnabled: pAdUnlock,
                    requiredAdViews: Number(pReqAds || 1),
                    categoryName: categories.find((c) => c.id === pCatId)?.name || 'Digital',
                  }}
                />
              </div>
            </div>
          )}

          {/* 4. CATEGORY MANAGER (BILINGUAL + IMAGE CUSTOMIZER + LIVE PREVIEW) */}
          {tab === 'category_manager' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-6 space-y-4">
                <form onSubmit={handleSaveCategory} className="glass-panel rounded-2xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      {catId
                        ? lang === 'bn'
                          ? 'ক্যাটাগরি এডিট করুন'
                          : 'Edit Category'
                        : lang === 'bn'
                          ? 'নতুন ক্যাটাগরি তৈরি'
                          : 'Create Category'}
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={translatingScope !== null}
                        onClick={() => void handleAutoTranslateCategory('en')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--accent-soft)' }}
                      >
                        {translatingScope === 'category_en' ? '...' : 'বাংলা → EN'}
                      </button>
                      <button
                        type="button"
                        disabled={translatingScope !== null}
                        onClick={() => void handleAutoTranslateCategory('bn')}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {translatingScope === 'category_bn' ? '...' : 'EN → বাংলা'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={catNameBn}
                      onChange={(e) => setCatNameBn(e.target.value)}
                      placeholder="ক্যাটাগরির নাম (বাংলা)"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="text"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Category Name (English)"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={catDescBn}
                      onChange={(e) => setCatDescBn(e.target.value)}
                      placeholder="সংক্ষিপ্ত বিবরণ (বাংলা)"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Short description (English)"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>

                  <AdminImageControl
                    label={lang === 'bn' ? 'ক্যাটাগরি কার্ড ইমেজ' : 'Category Card Image'}
                    value={catImg}
                    onChange={setCatImg}
                  />

                  <input
                    type="number"
                    min={0}
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    placeholder="Display Order"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <div className="flex gap-2">
                    <RippleButton
                      type="submit"
                      className="flex-1 py-3 rounded-xl text-xs font-semibold"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                    >
                      <Plus className="w-4 h-4" />
                      {lang === 'bn' ? 'ক্যাটাগরি সেভ করুন' : 'Save Category'}
                    </RippleButton>
                    {catId && (
                      <button
                        type="button"
                        onClick={() => {
                          setCatId('');
                          setCatName('');
                          setCatNameBn('');
                          setCatDesc('');
                          setCatDescBn('');
                        }}
                        className="px-4 py-3 rounded-xl text-xs border cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </form>

                <CategoryLivePreview
                  name={catName}
                  nameBn={catNameBn}
                  description={catDesc}
                  descriptionBn={catDescBn}
                  imageUrl={catImg}
                />
              </div>

              <div className="xl:col-span-6 glass-panel rounded-2xl p-6 space-y-3">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Active Categories ({categories.length})
                </h2>
                {categories.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-10 rounded-lg overflow-hidden shrink-0">
                        <ResilientImage src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {c.order}. {pickLangText(lang, c.name, c.nameBn)}
                        </p>
                        <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                          {pickLangText(lang, c.description, c.descriptionBn)}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCatId(c.id);
                          setCatName(c.name);
                          setCatNameBn(c.nameBn || '');
                          setCatDesc(c.description);
                          setCatDescBn(c.descriptionBn || '');
                          setCatImg(c.imageUrl);
                          setCatOrder(String(c.order));
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCategoryFromFirestore(c.id);
                          await onReloadCatalog();
                          pushToast('Category deleted', 'success');
                        }}
                        className="p-1.5 rounded-lg text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. PRODUCT MEDIA MANAGER + LIVE PREVIEW */}
          {tab === 'media_manager' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleSaveMediaForTarget} className="xl:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'bn' ? 'প্রোডাক্ট মিডিয়া ও স্ক্রিনশট ম্যানেজার' : 'Product Media & Screenshots Studio'}
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'থাম্বনেইল, টপ ব্যানার, গ্যালারি স্ক্রিনশট আপলোড করুন এবং ডানপাশে লাইভ প্রিভিউ দেখুন।'
                        : 'Upload or swap thumbnail, top banner, gallery screenshots and preview changes live.'}
                    </p>
                  </div>
                  <select
                    value={targetProductId}
                    onChange={(e) => {
                      setEditingProductId(null);
                      setTargetProductId(e.target.value);
                    }}
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>{pickLangText(lang, p.title, p.titleBn)}</option>
                    ))}
                  </select>
                </div>

                <AdminImageControl
                  label={lang === 'bn' ? 'প্রোডাক্ট মেইন থাম্বনেইল' : 'Main Product Thumbnail'}
                  value={pThumb}
                  onChange={setPThumb}
                />

                <AdminImageControl
                  label={lang === 'bn' ? 'প্রোডাক্ট ডিটেইল টপ ব্যানার' : 'Product Detail Top Banner (Optional)'}
                  value={pBanner}
                  onChange={setPBanner}
                  aspect="banner"
                />

                <GalleryImagesControl
                  label={lang === 'bn' ? 'গ্যালারি ও স্ক্রিনশট ইমেজ' : 'Gallery & Screenshot Images'}
                  images={pGalleryText.split('\n').map((s) => s.trim()).filter(Boolean)}
                  onChange={(imgs) => setPGalleryText(imgs.join('\n'))}
                />

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Preview / Demo Video URL
                  </span>
                  <input
                    type="url"
                    value={pDemoVideo}
                    onChange={(e) => setPDemoVideo(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>

                <RippleButton
                  type="submit"
                  className="px-6 py-3 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {lang === 'bn' ? 'মিডিয়া পরিবর্তন সেভ করুন' : 'Save Media for Selected Product'}
                </RippleButton>
              </form>

              <div className="xl:col-span-5 xl:sticky xl:top-20">
                {activeTargetProduct && (
                  <ProductLivePreview
                    initialView="detail"
                    currencySymbol={settings.currencySymbol}
                    product={{
                      ...activeTargetProduct,
                      thumbnailUrl: pThumb,
                      bannerImageUrl: pBanner,
                      galleryImages: pGalleryText.split('\n').map((s) => s.trim()).filter(Boolean),
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {/* 6. MULTIPLE DESCRIPTION EDITOR (BILINGUAL + AUTO-TRANSLATE + VISUAL GALLERY) */}
          {tab === 'description_editor' && (
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'মাল্টিপল ডেসক্রিপশন সেকশন এডিটর' : 'Multiple Description Sections Editor'}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn'
                      ? 'বাংলা ও ইংরেজিতে সেকশন লিখুন, ১-ক্লিকে অটো-ট্রান্সলেট করুন এবং সরাসরি ছবি আপলোড করুন।'
                      : 'Build bilingual collapsible accordion sections with direct screenshot uploads and AI translation.'}
                  </p>
                </div>
                <select
                  value={targetProductId}
                  onChange={(e) => {
                    setEditingProductId(null);
                    setTargetProductId(e.target.value);
                  }}
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                    backgroundColor: 'var(--bg-surface-solid)',
                  }}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{pickLangText(lang, p.title, p.titleBn)}</option>
                  ))}
                </select>
              </div>

              {pSections.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <RippleButton
                    type="button"
                    loading={translatingScope === 'sections_en'}
                    loadingText="Translating..."
                    onClick={() => void handleAutoTranslateSectionsOnly('en')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      color: 'var(--accent-foreground)',
                    }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    বাংলা → English Auto-Translate Sections
                  </RippleButton>
                  <RippleButton
                    type="button"
                    loading={translatingScope === 'sections_bn'}
                    loadingText="Translating..."
                    onClick={() => void handleAutoTranslateSectionsOnly('bn')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                    English → বাংলা Auto-Translate Sections
                  </RippleButton>
                </div>
              )}

              <div className="space-y-4">
                {pSections.length === 0 && (
                  <p className="text-sm py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                    No custom description sections yet. Click “Add Section” below to build rich product accordions.
                  </p>
                )}

                {pSections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="p-4 rounded-2xl border space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-tabular font-bold" style={{ color: 'var(--accent-secondary)' }}>
                        Section #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)' }}
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)' }}
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPSections((prev) => prev.filter((s) => s.id !== sec.id))}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          title="Remove Section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={sec.headingBn || ''}
                        onChange={(e) =>
                          setPSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, headingBn: e.target.value } : s))
                          )
                        }
                        placeholder="সেকশন হেডিং (বাংলা)"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-semibold"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                      <input
                        type="text"
                        value={sec.heading}
                        onChange={(e) =>
                          setPSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, heading: e.target.value } : s))
                          )
                        }
                        placeholder="Section Heading (English)"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-semibold"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <textarea
                        rows={3}
                        value={sec.contentBn || ''}
                        onChange={(e) =>
                          setPSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, contentBn: e.target.value } : s))
                          )
                        }
                        placeholder="সেকশনের বিস্তারিত বাংলায়..."
                        className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                      <textarea
                        rows={3}
                        value={sec.content}
                        onChange={(e) =>
                          setPSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, content: e.target.value } : s))
                          )
                        }
                        placeholder="Detailed section copy (English)..."
                        className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </div>

                    <GalleryImagesControl
                      label={lang === 'bn' ? 'সেকশন ছবি' : 'Section Images'}
                      images={sec.images || []}
                      maxImages={8}
                      onChange={(imgs) =>
                        setPSections((prev) =>
                          prev.map((s) => (s.id === sec.id ? { ...s, images: imgs } : s))
                        )
                      }
                    />

                    <input
                      type="url"
                      value={sec.videoUrl || ''}
                      onChange={(e) =>
                        setPSections((prev) =>
                          prev.map((s) => (s.id === sec.id ? { ...s, videoUrl: e.target.value } : s))
                        )
                      }
                      placeholder="Optional Section Video URL"
                      className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <RippleButton
                  type="button"
                  onClick={addNewSection}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'bn' ? 'নতুন সেকশন যোগ করুন' : 'Add Section'}
                </RippleButton>
                <RippleButton
                  type="button"
                  onClick={() => void handleSaveSectionsForTarget()}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  {lang === 'bn' ? 'সেকশনগুলো পাবলিশ করুন' : 'Publish Description Sections'}
                </RippleButton>
              </div>
            </div>
          )}

          {/* 7. PRICING MANAGER */}
          {tab === 'pricing_manager' && (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Catalog Pricing Manager
              </h2>
              <div className="space-y-3">
                {products.map((prod) => {
                  const row = priceEdits[prod.id] || {
                    regular: String(prod.regularPrice),
                    discount: String(prod.discountPrice),
                    isFree: prod.isFree,
                  };
                  return (
                    <div
                      key={prod.id}
                      className="p-4 rounded-xl border grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="md:col-span-4 min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{prod.title}</p>
                        <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{prod.categoryName}</p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={row.regular}
                        onChange={(e) =>
                          setPriceEdits((prev) => ({
                            ...prev,
                            [prod.id]: { ...row, regular: e.target.value },
                          }))
                        }
                        className="md:col-span-2 px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                        placeholder="Regular ৳"
                      />
                      <input
                        type="number"
                        min={0}
                        value={row.discount}
                        onChange={(e) =>
                          setPriceEdits((prev) => ({
                            ...prev,
                            [prod.id]: { ...row, discount: e.target.value },
                          }))
                        }
                        className="md:col-span-2 px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                        placeholder="Discount ৳"
                      />
                      <label className="md:col-span-2 inline-flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.isFree}
                          onChange={(e) =>
                            setPriceEdits((prev) => ({
                              ...prev,
                              [prod.id]: { ...row, isFree: e.target.checked },
                            }))
                          }
                        />
                        Free Product
                      </label>
                      <RippleButton
                        type="button"
                        onClick={async () => {
                          await saveUpdatedProductObject({
                            ...prod,
                            regularPrice: Number(row.regular || 0),
                            discountPrice: Number(row.discount || 0),
                            isFree: row.isFree,
                          });
                          pushToast(`Pricing updated for ${prod.title}`, 'success');
                        }}
                        className="md:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold"
                        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                      >
                        Update
                      </RippleButton>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* NEW: DEPOSIT BONUS STUDIO */}
          {tab === 'deposit_bonus' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveDepositBonus} className="lg:col-span-7 glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Gift className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                      {lang === 'bn' ? 'ডিপোজিট বোনাস ক্যাম্পেইন স্টুডিও' : 'Deposit Bonus Campaign Studio'}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'কত টাকা ডিপোজিটে কত শতাংশ বোনাস পাবেন — যেকোনো সময় চালু বা বন্ধ করুন।'
                        : 'Configure percentage bonus rules applied automatically after server-side deposit verification.'}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer" style={{ borderColor: 'var(--border-strong)' }}>
                    <input
                      type="checkbox"
                      checked={bonusEnabled}
                      onChange={(e) => setBonusEnabled(e.target.checked)}
                    />
                    <span>{bonusEnabled ? (lang === 'bn' ? 'চালু আছে' : 'Enabled') : (lang === 'bn' ? 'বন্ধ আছে' : 'Disabled')}</span>
                  </label>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {lang === 'bn' ? 'বোনাস ক্যাম্পেইন শিরোনাম' : 'Campaign Title'}
                    </span>
                    <input
                      type="text"
                      required
                      value={bonusTitle}
                      onChange={(e) => setBonusTitle(e.target.value)}
                      placeholder="e.g. Flash 15% Deposit Bonus"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {lang === 'bn' ? 'বিস্তারিত বার্তা' : 'Promo Banner Description'}
                    </span>
                    <textarea
                      rows={2}
                      value={bonusDesc}
                      onChange={(e) => setBonusDesc(e.target.value)}
                      placeholder="Deposit via automated checkout or manual methods to claim bonus..."
                      className="w-full px-3.5 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'বোনাস (%)' : 'Bonus Percent (%)'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        step="0.5"
                        value={bonusPercent}
                        onChange={(e) => setBonusPercent(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular font-bold"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'সর্বনিম্ন ডিপোজিট (৳)' : 'Min Deposit (৳)'}
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={bonusMinDep}
                        onChange={(e) => setBonusMinDep(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'সর্বোচ্চ বোনাস ক্যাপ (0 = আনলিমিটেড)' : 'Max Bonus Cap (0 = ∞)'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        value={bonusMaxCap}
                        onChange={(e) => setBonusMaxCap(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>
                  </div>
                </div>

                <RippleButton
                  type="submit"
                  loading={savingBonus}
                  loadingText={lang === 'bn' ? 'সংরক্ষণ হচ্ছে...' : 'Saving Campaign...'}
                  className="px-6 py-3 rounded-xl text-xs font-semibold min-h-[44px]"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {lang === 'bn' ? 'বোনাস নিয়ম প্রকাশ করুন' : 'Publish Deposit Bonus Rule'}
                </RippleButton>
              </form>

              {/* Live Bonus Simulator */}
              <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lang === 'bn' ? 'লাইভ বোনাস ক্যালকুলেটর প্রিভিউ' : 'Live Bonus Simulator'}
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Test what a customer receives when they deposit a given BDT amount.
                </p>

                <div className="flex flex-wrap gap-2">
                  {[100, 500, 1000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBonusSimAmount(String(amt))}
                      className="px-3 py-1.5 rounded-xl text-xs font-mono-tabular border cursor-pointer"
                      style={{
                        borderColor: bonusSimAmount === String(amt) ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        backgroundColor: bonusSimAmount === String(amt) ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      {settings.currencySymbol}{amt}
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  min={1}
                  value={bonusSimAmount}
                  onChange={(e) => setBonusSimAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />

                <div className="p-4 rounded-xl border space-y-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Base Deposit</span>
                    <span className="font-mono-tabular font-semibold">{settings.currencySymbol}{simDeposit.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Instant Bonus ({simPct}%)</span>
                    <span className="font-mono-tabular font-semibold text-emerald-400">
                      +{settings.currencySymbol}{simFinalBonus.toFixed(2)}
                    </span>
                  </div>
                  <div className="border-t pt-2 flex justify-between text-sm font-bold" style={{ borderColor: 'var(--border-hairline)' }}>
                    <span>Total Credited</span>
                    <span className="font-mono-tabular" style={{ color: 'var(--accent-secondary)' }}>
                      {settings.currencySymbol}{simTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* NEW: OFFICIAL WEBSITE APP / APK RELEASE STUDIO */}
          {tab === 'app_release' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveAppConfig} className="lg:col-span-7 glass-panel glass-glow-border rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <Smartphone className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                      {lang === 'bn' ? 'ওয়েবসাইট অ্যাপ ও অফিশিয়াল APK রিলিজ' : 'Official App & APK Release Manager'}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Upload your website&apos;s Android APK/ZIP build so any visitor can install the app in 1 click.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input type="checkbox" checked={appEnabled} onChange={(e) => setAppEnabled(e.target.checked)} />
                    <span>{appEnabled ? 'Public' : 'Hidden'}</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="App Name (DEVELOPER MAHIR App)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    required
                    value={appVersion}
                    onChange={(e) => setAppVersion(e.target.value)}
                    placeholder="Version (v1.0.0)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <textarea
                  rows={3}
                  value={appChangelog}
                  onChange={(e) => setAppChangelog(e.target.value)}
                  placeholder="Release Notes / What's new in this build..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />

                <input
                  type="url"
                  value={appExternalUrl}
                  onChange={(e) => setAppExternalUrl(e.target.value)}
                  placeholder="Optional External APK / Mirror URL (https://...)"
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />

                <RippleButton
                  type="submit"
                  loading={savingAppCfg}
                  loadingText="Saving App Info..."
                  className="px-6 py-3 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  Save App Metadata
                </RippleButton>
              </form>

              <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lang === 'bn' ? 'অফিশিয়াল APK ফাইল আপলোড' : 'Upload Official APK / ZIP Build'}
                </h3>

                <div className="p-4 rounded-xl border space-y-2 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Live Package</span>
                    <span className="font-mono-tabular font-semibold" style={{ color: appInfo?.hasFile ? '#34d399' : 'var(--text-muted)' }}>
                      {appInfo?.hasFile ? `${appInfo.fileName} (${appInfo.fileSize})` : 'No APK uploaded yet'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Total Downloads</span>
                    <span className="font-mono-tabular font-bold">{appInfo?.downloadCount ?? 0}</span>
                  </div>
                  {appInfo?.hasFile && (
                    <a
                      href="/api/app/download"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 underline pt-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Test Direct APK Download
                    </a>
                  )}
                </div>

                <label className="block p-4 rounded-xl border border-dashed text-center cursor-pointer space-y-1.5" style={{ borderColor: 'var(--border-strong)' }}>
                  <Upload className="w-5 h-5 mx-auto" style={{ color: 'var(--accent-secondary)' }} />
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {appApkFile ? appApkFile.name : 'Choose Official .APK or .ZIP File'}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Max 150 MB · Instant 1-click user install
                  </p>
                  <input
                    type="file"
                    accept=".apk,.zip"
                    onChange={(e) => setAppApkFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>

                <RippleButton
                  type="button"
                  loading={uploadingAppApk}
                  loadingText="Uploading APK..."
                  onClick={() => void handleUploadOfficialApk()}
                  className="w-full py-3 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  <Upload className="w-4 h-4" />
                  Upload & Publish Official App
                </RippleButton>
              </div>
            </div>
          )}

          {/* 8. REWARDED ADVERTISEMENT MANAGER */}
          {tab === 'rewarded_ads' && (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  Rewarded Advertisement Unlock Rules
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Enable Watch Video & Unlock Free per product and specify exact required rewarded views (e.g. 40).
                </p>
              </div>
              <div className="space-y-3">
                {products.map((prod) => {
                  const row = adEdits[prod.id] || {
                    enabled: prod.adUnlockEnabled,
                    views: String(prod.requiredAdViews || 40),
                  };
                  return (
                    <div
                      key={prod.id}
                      className="p-4 rounded-xl border grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="md:col-span-5 min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{prod.title}</p>
                        <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          Price: {settings.currencySymbol}{prod.discountPrice || prod.regularPrice}
                        </p>
                      </div>
                      <label className="md:col-span-3 inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          onChange={(e) =>
                            setAdEdits((prev) => ({
                              ...prev,
                              [prod.id]: { ...row, enabled: e.target.checked },
                            }))
                          }
                        />
                        Allow Ad Unlock
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={row.views}
                        onChange={(e) =>
                          setAdEdits((prev) => ({
                            ...prev,
                            [prod.id]: { ...row, views: e.target.value },
                          }))
                        }
                        className="md:col-span-2 px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                        placeholder="Req Views"
                      />
                      <RippleButton
                        type="button"
                        onClick={async () => {
                          await saveUpdatedProductObject({
                            ...prod,
                            adUnlockEnabled: row.enabled,
                            requiredAdViews: Math.max(1, Number(row.views || 40)),
                          });
                          pushToast(`Rewarded unlock rule saved for ${prod.title}`, 'success');
                        }}
                        className="md:col-span-2 px-3 py-2 rounded-xl text-xs font-semibold"
                        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                      >
                        Save Rule
                      </RippleButton>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 9. ADVERTISING NETWORK SETTINGS */}
          {tab === 'ad_networks' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveAdCampaign} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Ad Network Configuration
                </h2>
                <input
                  type="text"
                  required
                  value={adProvider}
                  onChange={(e) => setAdProvider(e.target.value)}
                  placeholder="Provider (Monetag, Adsterra, Google AdSense)"
                  className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={adPlacement}
                    onChange={(e) => setAdPlacement(e.target.value as AdCampaign['placement'])}
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    <option value="homepage">Homepage</option>
                    <option value="listing">Product Listing</option>
                    <option value="details">Product Details</option>
                    <option value="free_section">Free Section</option>
                    <option value="reward_center">Reward Center</option>
                  </select>
                  <select
                    value={adFormat}
                    onChange={(e) => {
                      const next = e.target.value as AdCampaign['adFormat'];
                      setAdFormat(next);
                      if (next !== 'rewarded') setAdSupportsRewarded(false);
                    }}
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    <option value="rewarded">Rewarded Ad</option>
                    <option value="banner">Standard Banner</option>
                    <option value="native">Native Display</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={adUnitId}
                  onChange={(e) => setAdUnitId(e.target.value)}
                  placeholder="Ad Unit / Zone ID"
                  className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    value={adDailyLimit}
                    onChange={(e) => setAdDailyLimit(e.target.value)}
                    placeholder="Daily User Limit"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    value={adFreqSec}
                    onChange={(e) => setAdFreqSec(e.target.value)}
                    placeholder="Frequency (sec)"
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" value={adStart} onChange={(e) => setAdStart(e.target.value)} className="px-3 py-2 rounded-xl text-xs border bg-transparent" style={{ borderColor: 'var(--border-hairline)' }} />
                  <input type="date" value={adEnd} onChange={(e) => setAdEnd(e.target.value)} className="px-3 py-2 rounded-xl text-xs border bg-transparent" style={{ borderColor: 'var(--border-hairline)' }} />
                </div>
                {adFormat === 'rewarded' && (
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={adSupportsRewarded}
                      onChange={(e) => setAdSupportsRewarded(e.target.checked)}
                    />
                    Provider officially supports rewarded unlocking
                  </label>
                )}
                <RippleButton
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  Save Ad Campaign
                </RippleButton>
              </form>

              <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Active Ad Units ({adCampaigns.length})
                </h2>
                <div className="space-y-3">
                  {adCampaigns.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div>
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {c.providerName} · {c.adFormat} ({c.placement})
                        </p>
                        <p className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          Unit: {c.adUnitId || '-'} · Rewarded Eligible: {c.supportsRewarded ? 'Yes' : 'No'} · Daily Limit: {c.dailyUserLimit}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdCampaignFromFirestore(c.id);
                          await onReloadCatalog();
                        }}
                        className="text-rose-400 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 10. MULTI-GATEWAY PAYMENT HUB + MANUAL METHODS */}
          {tab === 'gateway_settings' && (
            <div className="space-y-6">
              {/* Primary Automated Gateway Config */}
              <form onSubmit={handleSaveUrontopayConfig} className="glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <CreditCard className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                      Primary Automated Payment Gateway
                    </h2>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Credentials are AES-256-GCM encrypted server-side. Only configured & enabled gateways appear on the user Deposit page using your chosen Display Name.
                    </p>
                  </div>
                  {urontoCfg && (
                    <span
                      className={`text-xs font-mono-tabular font-semibold ${
                        urontoCfg.configured ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {urontoCfg.configured
                        ? `Configured (${urontoCfg.credentialSource})`
                        : 'Hidden on Deposit (Awaiting Credentials)'}
                    </span>
                  )}
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Customer-Facing Gateway Display Name
                  </span>
                  <input
                    type="text"
                    required
                    value={gwName}
                    onChange={(e) => setGwName(e.target.value)}
                    placeholder="e.g. Instant Auto Pay"
                    className="w-full sm:max-w-sm px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>

                {urontoCfg && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                      <p style={{ color: 'var(--text-muted)' }}>Stored Client ID</p>
                      <p className="font-mono-tabular font-semibold mt-0.5">{urontoCfg.clientIdMasked || 'Not set'}</p>
                    </div>
                    <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                      <p style={{ color: 'var(--text-muted)' }}>Stored Secret Key</p>
                      <p className="font-mono-tabular font-semibold mt-0.5">{urontoCfg.secretKeyMasked || 'Not set'}</p>
                    </div>
                    <div className="p-3 rounded-xl border" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                      <p style={{ color: 'var(--text-muted)' }}>Stored Brand Key</p>
                      <p className="font-mono-tabular font-semibold mt-0.5">{urontoCfg.brandKeyMasked || 'Not set'}</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="password"
                    value={gwClientId}
                    onChange={(e) => setGwClientId(e.target.value)}
                    placeholder="New Client ID (leave blank to keep)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="password"
                    value={gwSecretKey}
                    onChange={(e) => setGwSecretKey(e.target.value)}
                    placeholder="New Secret Key (leave blank to keep)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="password"
                    value={gwBrandKey}
                    onChange={(e) => setGwBrandKey(e.target.value)}
                    placeholder="New Brand Key (leave blank to keep)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
                  <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gwEnabled}
                      onChange={(e) => setGwEnabled(e.target.checked)}
                    />
                    Gateway Enabled
                  </label>
                  <select
                    value={gwMode}
                    onChange={(e) => setGwMode(e.target.value as 'live' | 'test')}
                    className="px-3 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    <option value="live">Live Mode</option>
                    <option value="test">Test Mode</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={gwMin}
                    onChange={(e) => setGwMin(e.target.value)}
                    placeholder="Min Deposit (৳)"
                    className="px-3 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    min={10}
                    value={gwMax}
                    onChange={(e) => setGwMax(e.target.value)}
                    placeholder="Max Deposit (৳)"
                    className="px-3 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <RippleButton
                  type="submit"
                  loading={savingGw}
                  loadingText="Encrypting & Saving..."
                  className="px-6 py-3 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  Save Primary Gateway Settings
                </RippleButton>
              </form>

              {/* Unlimited Custom Payment Gateways Hub */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form onSubmit={handleSaveCustomGateway} className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      {cgwId ? 'Edit Custom Gateway' : 'Add Custom Automated Gateway'}
                    </h3>
                    {cgwId && (
                      <button
                        type="button"
                        onClick={() => {
                          setCgwId('');
                          setCgwName('');
                          setCgwCreateUrl('');
                          setCgwVerifyUrl('');
                          setCgwInstructions('');
                        }}
                        className="text-xs underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {GATEWAY_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.providerType}
                        type="button"
                        onClick={() => {
                          setCgwName(tpl.defaultDisplayName);
                          setCgwProvider(tpl.providerType);
                          setCgwCreateUrl(tpl.createUrl);
                          setCgwVerifyUrl(tpl.verifyUrl);
                          setCgwInstructions(tpl.instructions);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--accent-soft)' }}
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={cgwName}
                      onChange={(e) => setCgwName(e.target.value)}
                      placeholder="Gateway Display Name"
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <select
                      value={cgwProvider}
                      onChange={(e) => setCgwProvider(e.target.value)}
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                        backgroundColor: 'var(--bg-surface-solid)',
                      }}
                    >
                      <option value="uddoktapay">UddoktaPay</option>
                      <option value="sslcommerz">SSLCommerz</option>
                      <option value="aamarpay">AamarPay</option>
                      <option value="bkash_api">bKash Merchant API</option>
                      <option value="stripe">Stripe</option>
                      <option value="custom_api">Custom REST API</option>
                    </select>
                  </div>

                  <input
                    type="url"
                    value={cgwCreateUrl}
                    onChange={(e) => setCgwCreateUrl(e.target.value)}
                    placeholder="Checkout Create Endpoint (https://...)"
                    className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="url"
                    value={cgwVerifyUrl}
                    onChange={(e) => setCgwVerifyUrl(e.target.value)}
                    placeholder="Verification Endpoint (https://...)"
                    className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="password"
                      value={cgwClientId}
                      onChange={(e) => setCgwClientId(e.target.value)}
                      placeholder="Client / Store ID"
                      className="px-2.5 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="password"
                      value={cgwSecretKey}
                      onChange={(e) => setCgwSecretKey(e.target.value)}
                      placeholder="API / Secret Key"
                      className="px-2.5 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="password"
                      value={cgwBrandKey}
                      onChange={(e) => setCgwBrandKey(e.target.value)}
                      placeholder="Brand / Webhook Key"
                      className="px-2.5 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center text-xs">
                    <input
                      type="number"
                      min={1}
                      value={cgwMin}
                      onChange={(e) => setCgwMin(e.target.value)}
                      placeholder="Min ৳"
                      className="px-3 py-2 rounded-xl border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                    <input
                      type="number"
                      min={10}
                      value={cgwMax}
                      onChange={(e) => setCgwMax(e.target.value)}
                      placeholder="Max ৳"
                      className="px-3 py-2 rounded-xl border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={cgwEnabled} onChange={(e) => setCgwEnabled(e.target.checked)} />
                      Enabled
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={cgwIsDefault} onChange={(e) => setCgwIsDefault(e.target.checked)} />
                      Default
                    </label>
                  </div>

                  <RippleButton
                    type="submit"
                    loading={savingCgw}
                    loadingText="Encrypting Gateway..."
                    className="w-full py-2.5 rounded-xl text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                  >
                    Save Payment Gateway
                  </RippleButton>
                </form>

                <div className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-3">
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Configured Automated Gateways ({customGws.length})
                  </h3>
                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {customGws.map((gw) => (
                      <div key={gw.id} className="p-3.5 rounded-xl border space-y-1.5 text-xs" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>{gw.gatewayName}</span>
                            <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-white/5">{gw.providerType}</span>
                            {gw.isDefault && <span className="text-[10px] font-bold text-emerald-400">DEFAULT</span>}
                          </div>
                          <span
                            className={
                              gw.enabled && gw.configured
                                ? 'text-emerald-400 font-semibold'
                                : gw.enabled
                                  ? 'text-amber-400 font-semibold'
                                  : 'text-rose-400'
                            }
                          >
                            {gw.enabled && gw.configured
                              ? 'Visible on Deposit'
                              : gw.enabled
                                ? 'Hidden (Needs Credentials)'
                                : 'Hidden (Disabled)'}
                          </span>
                        </div>
                        <p className="font-mono-tabular text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Limits: {settings.currencySymbol}{gw.minDeposit} – {settings.currencySymbol}{gw.maxDeposit} · Mode: {gw.mode} · Key: {gw.secretKeyMasked || 'Not set'}
                        </p>
                        {gw.id !== 'urontopay' && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setCgwId(gw.id);
                                setCgwName(gw.gatewayName);
                                setCgwProvider(gw.providerType);
                                setCgwEnabled(gw.enabled);
                                setCgwMode(gw.mode);
                                setCgwMin(String(gw.minDeposit));
                                setCgwMax(String(gw.maxDeposit));
                                setCgwCreateUrl(gw.createUrl || '');
                                setCgwVerifyUrl(gw.verifyUrl || '');
                                setCgwInstructions(gw.instructions || '');
                                setCgwIsDefault(gw.isDefault);
                              }}
                              className="underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteGateway(gw.id)}
                              className="text-rose-400 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manual Methods Manager */}
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Manual Payment Methods ({paymentMethods.length})
                </h3>
                <form onSubmit={handleSavePaymentMethod} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={pmName}
                      onChange={(e) => setPmName(e.target.value)}
                      placeholder="Display Name (bKash)"
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="text"
                      required
                      value={pmMerchant}
                      onChange={(e) => setPmMerchant(e.target.value)}
                      placeholder="Merchant / Account No."
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={pmProvider}
                      onChange={(e) => setPmProvider(e.target.value)}
                      placeholder="Provider"
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="number"
                      value={pmMin}
                      onChange={(e) => setPmMin(e.target.value)}
                      placeholder="Min"
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="number"
                      value={pmMax}
                      onChange={(e) => setPmMax(e.target.value)}
                      placeholder="Max"
                      className="px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={pmInstructions}
                    onChange={(e) => setPmInstructions(e.target.value)}
                    placeholder="Deposit instructions for customers"
                    className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <RippleButton
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                  >
                    Save Manual Method
                  </RippleButton>
                </form>

                <div className="space-y-2 pt-2">
                  {paymentMethods.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                      <span>{m.name} ({m.merchantNumber})</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPmId(m.id);
                            setPmName(m.name);
                            setPmProvider(m.provider);
                            setPmMode(m.mode);
                            setPmMerchant(m.merchantNumber || '');
                            setPmMin(String(m.minDeposit));
                            setPmMax(String(m.maxDeposit));
                            setPmInstructions(m.instructions);
                          }}
                          className="underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deletePaymentMethodFromFirestore(m.id);
                            await onReloadCatalog();
                          }}
                          className="text-rose-400 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 11. USER CONTROL, CUSTOM ADMIN ROLES & BAN/UNBAN */}
          {tab === 'users' && (
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <Users className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                    {lang === 'bn' ? 'ইউজার ম্যানেজমেন্ট ও কাস্টম অ্যাডমিন' : 'Users, Moderation & Custom Admins'} ({filteredUsers.length})
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Promote trusted members to Custom Admins/Moderators, assign titles, or ban/restore accounts.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'admin', 'moderator', 'user', 'banned'] as const).map((rFilter) => (
                    <button
                      key={rFilter}
                      type="button"
                      onClick={() => setUserRoleFilter(rFilter)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer"
                      style={{
                        backgroundColor: userRoleFilter === rFilter ? 'var(--accent-primary)' : 'var(--accent-soft)',
                        color: userRoleFilter === rFilter ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                      }}
                    >
                      {rFilter}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3.5 opacity-55" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, Gmail, Account ID, or custom admin title..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const draft = roleDrafts[u.uid] || {
                    role: (u.role === 'admin' || u.role === 'moderator' ? u.role : 'user') as 'user' | 'moderator' | 'admin',
                    customTitle: u.custom_title || '',
                  };
                  return (
                    <div
                      key={u.uid}
                      className="p-4 rounded-2xl border flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {u.photo_url ? (
                          <img
                            src={u.photo_url}
                            alt={u.display_name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover shrink-0 border"
                            style={{ borderColor: 'var(--border-strong)' }}
                          />
                        ) : (
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-secondary)' }}
                          >
                            {(u.display_name || u.email || 'U').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>{u.display_name}</p>
                            <span className="text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-white/5">{u.account_id}</span>
                            {u.is_banned === 1 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-400">BANNED</span>
                            )}
                          </div>
                          <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{u.email}</p>
                          <p className="text-[11px] font-mono-tabular mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                            Balance: {settings.currencySymbol}{Number(u.balance || 0).toFixed(2)} · Spent: {settings.currencySymbol}{Number(u.total_spent || 0).toFixed(2)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={draft.role}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [u.uid]: { ...draft, role: e.target.value as 'user' | 'moderator' | 'admin' },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl text-xs border bg-transparent"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-primary)',
                            backgroundColor: 'var(--bg-surface)',
                          }}
                        >
                          <option value="user">User</option>
                          <option value="moderator">Moderator</option>
                          <option value="admin">Custom Admin</option>
                        </select>

                        <input
                          type="text"
                          value={draft.customTitle}
                          onChange={(e) =>
                            setRoleDrafts((prev) => ({
                              ...prev,
                              [u.uid]: { ...draft, customTitle: e.target.value },
                            }))
                          }
                          placeholder="Custom Title (optional)"
                          className="px-2.5 py-1.5 rounded-xl text-xs border bg-transparent w-36"
                          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                        />

                        <button
                          type="button"
                          disabled={savingRoleUid === u.uid}
                          onClick={() => void handleSaveUserRole(u.uid)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                        >
                          {savingRoleUid === u.uid ? 'Saving...' : 'Save Role'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAdjUid(u.uid);
                            setTab('wallet');
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                        >
                          Wallet
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/users/${encodeURIComponent(u.uid)}/toggle-ban`, {
                              method: 'POST',
                            });
                            await loadOverview();
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            u.is_banned ? 'bg-emerald-600 text-white' : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {u.is_banned ? 'Unban' : 'Ban User'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 12. WALLET MANAGEMENT */}
          {tab === 'wallet' && (
            <div className="space-y-6">
              <form onSubmit={handleWalletAdjust} className="glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Manual Wallet Adjustment (Audited)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    required
                    value={adjUid}
                    onChange={(e) => setAdjUid(e.target.value)}
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                      backgroundColor: 'var(--bg-surface-solid)',
                    }}
                  >
                    <option value="">Select user account...</option>
                    {(overview?.users || []).map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.email} ({settings.currencySymbol}{Number(u.balance || 0).toFixed(2)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    required
                    step="0.01"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    placeholder="Amount (+100 / -50)"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    required
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    placeholder="Mandatory audit reason"
                    className="px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>
                <RippleButton
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  Apply Wallet Adjustment
                </RippleButton>
              </form>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Platform Wallet Ledger ({overview?.transactions.length ?? 0})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                        <th className="py-2 pr-3">User Email</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 text-right">Balance After</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                      {(overview?.transactions || []).slice(0, 60).map((t) => (
                        <tr key={t.id}>
                          <td className="py-2.5 pr-3" style={{ color: 'var(--text-secondary)' }}>{t.user_email}</td>
                          <td className="py-2.5 pr-3 capitalize">{t.type.replace('_', ' ')}</td>
                          <td className="py-2.5 pr-3" style={{ color: 'var(--text-muted)' }}>{t.description}</td>
                          <td className={`py-2.5 pr-3 text-right font-mono-tabular font-semibold ${t.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {t.amount >= 0 ? '+' : ''}{settings.currencySymbol}{t.amount.toFixed(2)}
                          </td>
                          <td className="py-2.5 text-right font-mono-tabular">{settings.currencySymbol}{t.balance_after.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 13. DEPOSIT MANAGEMENT */}
          {tab === 'deposits' && (
            <div className="space-y-6">
              <div className="glass-panel glass-glow-border rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      Gateway Transaction Dashboard
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Monitor server-verified automated deposits filtered by Pending, Successful, Failed, or Cancelled.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(['all', 'pending', 'successful', 'failed', 'cancelled'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setGwStatusFilter(status)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer"
                        style={{
                          backgroundColor: gwStatusFilter === status ? 'var(--accent-primary)' : 'var(--accent-soft)',
                          color: gwStatusFilter === status ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                        }}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredGwTxs.length === 0 ? (
                  <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>
                    No gateway transactions match the selected status filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                          <th className="py-2 pr-3">Transaction / Ref ID</th>
                          <th className="py-2 pr-3">User ID / Email</th>
                          <th className="py-2 pr-3">Gateway</th>
                          <th className="py-2 pr-3 text-right">Amount</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Verification</th>
                          <th className="py-2 text-right">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {filteredGwTxs.map((g) => (
                          <tr key={g.id}>
                            <td className="py-3 pr-3 font-mono-tabular">
                              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{g.transaction_id || '-'}</p>
                              <p style={{ color: 'var(--text-muted)' }}>{g.reference_id}</p>
                            </td>
                            <td className="py-3 pr-3">
                              <p style={{ color: 'var(--text-primary)' }}>{g.user_email}</p>
                              <p className="font-mono-tabular text-[11px]" style={{ color: 'var(--text-muted)' }}>{g.uid}</p>
                            </td>
                            <td className="py-3 pr-3">{g.gateway}</td>
                            <td className="py-3 pr-3 text-right font-mono-tabular font-semibold">
                              {settings.currencySymbol}{Number(g.amount).toFixed(2)}
                            </td>
                            <td className="py-3 pr-3 capitalize font-semibold">
                              <span
                                className={
                                  g.status === 'successful'
                                    ? 'text-emerald-400'
                                    : g.status === 'pending'
                                      ? 'text-amber-400'
                                      : 'text-rose-400'
                                }
                              >
                                {g.status}
                              </span>
                            </td>
                            <td className="py-3 pr-3 capitalize" style={{ color: 'var(--text-secondary)' }}>
                              {g.verification_status}
                            </td>
                            <td className="py-3 text-right font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                              {g.created_at.slice(0, 16).replace('T', ' ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Manual Deposit Verification Queue ({pendingDeposits.length} Pending)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                        <th className="py-2 pr-3">User</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">TrxID</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                      {(overview?.deposits || []).map((dep) => (
                        <tr key={dep.id}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{dep.user_email}</p>
                            <p className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>{dep.sender_number}</p>
                          </td>
                          <td className="py-3 pr-3">{dep.method_name}</td>
                          <td className="py-3 pr-3 font-mono-tabular">{dep.transaction_id}</td>
                          <td className="py-3 pr-3 text-right font-mono-tabular font-semibold">
                            {settings.currencySymbol}{dep.amount.toFixed(2)}
                          </td>
                          <td className="py-3 pr-3 capitalize">{dep.status}</td>
                          <td className="py-3 text-right">
                            {dep.status === 'pending' && (
                              <div className="inline-flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleReviewDeposit(dep.id, 'approved')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleReviewDeposit(dep.id, 'rejected')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 14. PURCHASE MANAGEMENT */}
          {tab === 'purchases' && (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                Completed Orders & Unlocks ({overview?.purchases.length ?? 0})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                      <th className="py-2 pr-3">Order Code</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Unlock Method</th>
                      <th className="py-2 pr-3 text-right">Paid</th>
                      <th className="py-2 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {(overview?.purchases || []).map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-3 font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>{p.order_code}</td>
                        <td className="py-3 pr-3" style={{ color: 'var(--text-secondary)' }}>{p.user_email}</td>
                        <td className="py-3 pr-3">{p.product_title}</td>
                        <td className="py-3 pr-3 capitalize">{p.unlock_method.replace('_', ' ')}</td>
                        <td className="py-3 pr-3 text-right font-mono-tabular font-semibold">
                          {settings.currencySymbol}{Number(p.amount_paid).toFixed(2)}
                        </td>
                        <td className="py-3 text-right font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          {p.created_at.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 15. REFERRAL SETTINGS */}
          {tab === 'referrals' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSaveReferralSettings} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Referral Rules & Payouts
                </h2>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={refEnabled} onChange={(e) => setRefEnabled(e.target.checked)} />
                  Enable Referral Program
                </label>
                <label className="block space-y-1">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Reward per Qualified Referral (৳)</span>
                  <input
                    type="number"
                    min={0}
                    value={refReward}
                    onChange={(e) => setRefReward(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Minimum Qualifying Purchase (৳)</span>
                  <input
                    type="number"
                    min={0}
                    value={refMinPurchase}
                    onChange={(e) => setRefMinPurchase(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Max Rewards per User</span>
                  <input
                    type="number"
                    min={1}
                    value={refMaxPerUser}
                    onChange={(e) => setRefMaxPerUser(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={refAutoApprove} onChange={(e) => setRefAutoApprove(e.target.checked)} />
                  Auto-Approve Qualified Referral Rewards
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={refWithdrawals} onChange={(e) => setRefWithdrawals(e.target.checked)} />
                  Enable User Wallet Withdrawals
                </label>
                <RippleButton
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  Save Referral Policy
                </RippleButton>
              </form>

              <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Referral Records ({overview?.referrals.length ?? 0})
                </h2>
                <div className="space-y-2.5">
                  {(overview?.referrals || []).map((r) => (
                    <div key={r.id} className="p-3 rounded-xl border flex items-center justify-between gap-3 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div>
                        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {r.referrer_email} invited {r.referred_email}
                        </p>
                        <p style={{ color: 'var(--text-muted)' }}>
                          Reward: {settings.currencySymbol}{r.reward_amount} · Status: {r.status}
                        </p>
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/referrals/${encodeURIComponent(r.id)}/review`, {
                                method: 'POST',
                                body: JSON.stringify({ decision: 'approved' }),
                              });
                              await loadOverview();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/referrals/${encodeURIComponent(r.id)}/review`, {
                                method: 'POST',
                                body: JSON.stringify({ decision: 'rejected' }),
                              });
                              await loadOverview();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 15B. ALL WEBSITE IMAGES STUDIO (UNIVERSAL IMAGE CUSTOMIZER) */}
          {tab === 'website_images' && (
            <div className="space-y-6">
              <div className="glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'bn' ? 'ওয়েবসাইটের সব ছবি কাস্টমাইজ করুন' : 'All Website Images Studio'}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'হোমপেজ হিরো ব্যানার, ওয়েলকাম পপআপ ব্যানার, ক্যাটাগরি ছবি এবং প্রোডাক্ট থাম্বনেইল—সব এক জায়গায় পরিবর্তন করুন।'
                        : 'Customize every image across your marketplace: Hero Banner, Welcome Popup, Category Cards, and Product Cards.'}
                    </p>
                  </div>
                  <RippleButton
                    type="button"
                    onClick={handleSaveSiteSettings}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      color: 'var(--accent-foreground)',
                    }}
                  >
                    {lang === 'bn' ? 'হিরো ও পপআপ ছবি সেভ করুন' : 'Save Banner & Popup Images'}
                  </RippleButton>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <AdminImageControl
                    label={lang === 'bn' ? 'হোমপেজ মেইন হিরো ব্যানার' : 'Homepage Hero Banner Image'}
                    hint={lang === 'bn' ? 'হোমপেজের ডানপাশে বড় শোকেস ছবি' : 'Large hero showcase visual on the homepage'}
                    value={siteForm.heroBannerUrl}
                    onChange={(url) => setSiteForm({ ...siteForm, heroBannerUrl: url })}
                    aspect="banner"
                  />
                  <AdminImageControl
                    label={lang === 'bn' ? 'ওয়েলকাম পপআপ ব্যানার ছবি' : 'Welcome Popup Banner Image'}
                    hint={lang === 'bn' ? 'ওয়েবসাইট ভিজিট করলে পপআপের উপরে দেখাবে' : 'Shown inside the promotional welcome popup modal'}
                    value={siteForm.popupImageUrl}
                    onChange={(url) => setSiteForm({ ...siteForm, popupImageUrl: url })}
                    aspect="banner"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                  <HeroBannerLivePreview
                    siteForm={siteForm}
                    featuredProduct={
                      products.find((p) => p.id === siteForm.featuredProductId) || products[0]
                    }
                  />
                  <PopupLivePreview siteForm={siteForm} />
                </div>
              </div>

              {/* All Category Images */}
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lang === 'bn' ? 'সব ক্যাটাগরির ছবি' : 'Category Card Images'} ({categories.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="p-4 rounded-2xl border space-y-3"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {pickLangText(lang, cat.name, cat.nameBn)}
                        </p>
                        <button
                          type="button"
                          disabled={savingCategoryImageId === cat.id}
                          onClick={async () => {
                            setSavingCategoryImageId(cat.id);
                            try {
                              await saveCategoryToFirestore(cat);
                              await onReloadCatalog();
                              pushToast('Category image updated', 'success');
                            } finally {
                              setSavingCategoryImageId(null);
                            }
                          }}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-secondary)' }}
                        >
                          {savingCategoryImageId === cat.id ? 'Saving...' : 'Sync'}
                        </button>
                      </div>
                      <AdminImageControl
                        label={cat.name}
                        compact
                        value={cat.imageUrl}
                        onChange={async (nextUrl) => {
                          setSavingCategoryImageId(cat.id);
                          try {
                            await saveCategoryToFirestore({ ...cat, imageUrl: nextUrl });
                            await onReloadCatalog();
                            pushToast(
                              lang === 'bn' ? `${cat.name} ছবি আপডেট হয়েছে` : `${cat.name} image updated`,
                              'success'
                            );
                          } catch (err) {
                            pushToast('Failed to update category image', 'error', err instanceof Error ? err.message : undefined);
                          } finally {
                            setSavingCategoryImageId(null);
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* All Product Images Overview */}
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'প্রোডাক্টের থাম্বনেইল ও ব্যানার' : 'Product Thumbnails & Banners'} ({products.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="p-3.5 rounded-2xl border space-y-3"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="aspect-[16/10] rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-hairline)' }}>
                        <ResilientImage src={prod.thumbnailUrl} alt={prod.title} className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {pickLangText(lang, prod.title, prod.titleBn)}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Banner: {prod.bannerImageUrl ? 'Custom ✓' : 'None'} · Gallery: {(prod.galleryImages || []).length}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleSelectProductToEdit(prod, 'add_product')}
                          className="flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                        >
                          {lang === 'bn' ? 'এডিট ও লাইভ প্রিভিউ' : 'Edit & Preview'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSelectProductToEdit(prod, 'media_manager')}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          {lang === 'bn' ? 'ছবি বদলান' : 'Media'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Uploaded Media Library Browser */}
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'bn' ? 'মিডিয়া লাইব্রেরি ফাইল' : 'Uploaded Website Media Library'} ({siteMediaItems.length})
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Upload new images directly to the site server or delete unused uploads.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        color: 'var(--accent-foreground)',
                      }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'নতুন ছবি আপলোড' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          try {
                            const up = await uploadMediaImageFile(f);
                            pushToast('Uploaded', 'success', up.url);
                            await loadSiteMediaLibrary();
                          } catch (err) {
                            pushToast('Upload failed', 'error', err instanceof Error ? err.message : undefined);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void loadSiteMediaLibrary()}
                      className="p-2 rounded-xl border cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingSiteMedia ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {siteMediaItems.map((item) => (
                    <div
                      key={item.url}
                      className="rounded-xl border overflow-hidden flex flex-col"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden">
                        <ResilientImage src={item.url} alt={item.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="p-2 flex items-center justify-between gap-1 text-[10px]">
                        <span className="truncate" title={item.url}>{item.name}</span>
                        {item.source === 'uploaded' && (
                          <button
                            type="button"
                            onClick={async () => {
                              const fname = item.url.split('/').pop() || item.name;
                              await apiRequest(`/api/admin/media/${encodeURIComponent(fname)}`, { method: 'DELETE' });
                              await loadSiteMediaLibrary();
                            }}
                            className="text-rose-400 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 16. BANNER MANAGER (BILINGUAL + IMAGE CUSTOMIZER + LIVE EXAMPLE PREVIEW) */}
          {tab === 'banners' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleSaveSiteSettings} className="xl:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'bn' ? 'হিরো ব্যানার ও অ্যানাউন্সমেন্ট স্টুডিও' : 'Hero Banner & Announcement Bar Studio'}
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'ব্যানারের ছবি ও বাংলা/ইংরেজি লেখা পরিবর্তন করে ডানপাশে এক্সাম্পল প্রিভিউ দেখুন।'
                        : 'Customize hero banner artwork, bilingual copy, and inspect the live storefront preview.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={translatingScope !== null}
                      onClick={() => void handleAutoTranslateBanners('en')}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        color: 'var(--accent-foreground)',
                      }}
                    >
                      {translatingScope === 'banners_en' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      বাংলা → EN
                    </button>
                    <button
                      type="button"
                      disabled={translatingScope !== null}
                      onClick={() => void handleAutoTranslateBanners('bn')}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      {translatingScope === 'banners_bn' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      EN → বাংলা
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                      হিরো হেডলাইন (বাংলা)
                    </span>
                    <input
                      type="text"
                      value={siteForm.heroHeadlineBn || ''}
                      onChange={(e) => setSiteForm({ ...siteForm, heroHeadlineBn: e.target.value })}
                      placeholder="হিরো হেডলাইন বাংলায়"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Hero Headline (English)
                    </span>
                    <input
                      type="text"
                      value={siteForm.heroHeadline}
                      onChange={(e) => setSiteForm({ ...siteForm, heroHeadline: e.target.value })}
                      placeholder="Hero Headline"
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                      হিরো বিবরণ (বাংলা)
                    </span>
                    <textarea
                      rows={3}
                      value={siteForm.heroDescriptionBn || ''}
                      onChange={(e) => setSiteForm({ ...siteForm, heroDescriptionBn: e.target.value })}
                      placeholder="হিরো বিবরণ বাংলায়"
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Hero Description (English)
                    </span>
                    <textarea
                      rows={3}
                      value={siteForm.heroDescription}
                      onChange={(e) => setSiteForm({ ...siteForm, heroDescription: e.target.value })}
                      placeholder="Hero Description"
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>
                </div>

                <AdminImageControl
                  label={lang === 'bn' ? 'হোমপেজ হিরো ব্যানার ইমেজ' : 'Hero Banner Image'}
                  hint={lang === 'bn' ? 'হোমপেজের প্রধান ব্যানার ছবি আপলোড বা পরিবর্তন করুন' : 'Upload or select your homepage hero banner image'}
                  value={siteForm.heroBannerUrl}
                  onChange={(url) => setSiteForm({ ...siteForm, heroBannerUrl: url })}
                  aspect="banner"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={siteForm.heroCtaTextBn || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, heroCtaTextBn: e.target.value })}
                    placeholder="বাটন টেক্সট (বাংলা, যেমন: প্রোডাক্ট দেখুন)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={siteForm.heroCtaText}
                    onChange={(e) => setSiteForm({ ...siteForm, heroCtaText: e.target.value })}
                    placeholder="Primary CTA Text (English)"
                    className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <select
                  value={siteForm.featuredProductId}
                  onChange={(e) => setSiteForm({ ...siteForm, featuredProductId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                    backgroundColor: 'var(--bg-surface-solid)',
                  }}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      Featured Spotlight: {pickLangText(lang, p.title, p.titleBn)}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={siteForm.announcementEnabled}
                    onChange={(e) => setSiteForm({ ...siteForm, announcementEnabled: e.target.checked })}
                  />
                  {lang === 'bn' ? 'উপরের অ্যানাউন্সমেন্ট বার চালু রাখুন' : 'Show Top Announcement Bar'}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={siteForm.announcementTextBn || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, announcementTextBn: e.target.value })}
                    placeholder="অ্যানাউন্সমেন্ট বার টেক্সট (বাংলা)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={siteForm.announcementText}
                    onChange={(e) => setSiteForm({ ...siteForm, announcementText: e.target.value })}
                    placeholder="Top Announcement Bar Text (English)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <RippleButton
                  type="submit"
                  className="px-6 py-3 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {lang === 'bn' ? 'ব্যানার পরিবর্তন পাবলিশ করুন' : 'Publish Banner Changes'}
                </RippleButton>
              </form>

              <div className="xl:col-span-5 xl:sticky xl:top-20">
                <HeroBannerLivePreview
                  siteForm={siteForm}
                  featuredProduct={
                    products.find((p) => p.id === siteForm.featuredProductId) || products[0]
                  }
                />
              </div>
            </div>
          )}

          {/* 17. POPUP MANAGER (BILINGUAL + IMAGE CUSTOMIZER + LIVE EXAMPLE PREVIEW) */}
          {tab === 'popups' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleSaveSiteSettings} className="xl:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'ওয়েলকাম ও প্রোমোশনাল পপআপ ম্যানেজার' : 'Welcome & Promotional Popup Manager'}
                  </h2>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={translatingScope !== null}
                      onClick={() => void handleAutoTranslatePopup('en')}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        color: 'var(--accent-foreground)',
                      }}
                    >
                      বাংলা → EN
                    </button>
                    <button
                      type="button"
                      disabled={translatingScope !== null}
                      onClick={() => void handleAutoTranslatePopup('bn')}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      EN → বাংলা
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={siteForm.popupEnabled}
                    onChange={(e) => setSiteForm({ ...siteForm, popupEnabled: e.target.checked })}
                  />
                  {lang === 'bn' ? 'ওয়েলকাম পপআপ চালু রাখুন' : 'Enable Dwell-Gated Promotional Popup'}
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={siteForm.popupTitleBn || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, popupTitleBn: e.target.value })}
                    placeholder="পপআপ শিরোনাম (বাংলা)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={siteForm.popupTitle}
                    onChange={(e) => setSiteForm({ ...siteForm, popupTitle: e.target.value })}
                    placeholder="Popup Headline (English)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea
                    rows={3}
                    value={siteForm.popupDescriptionBn || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, popupDescriptionBn: e.target.value })}
                    placeholder="পপআপ বিবরণ (বাংলা)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <textarea
                    rows={3}
                    value={siteForm.popupDescription}
                    onChange={(e) => setSiteForm({ ...siteForm, popupDescription: e.target.value })}
                    placeholder="Popup Description (English)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>

                <AdminImageControl
                  label={lang === 'bn' ? 'পপআপ ব্যানার ইমেজ' : 'Popup Banner Image'}
                  value={siteForm.popupImageUrl}
                  onChange={(url) => setSiteForm({ ...siteForm, popupImageUrl: url })}
                  aspect="banner"
                />

                <label className="block space-y-1">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    Cooldown Hours
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={siteForm.popupFrequencyHours}
                    onChange={(e) => setSiteForm({ ...siteForm, popupFrequencyHours: Number(e.target.value || 24) })}
                    placeholder="Cooldown Hours"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent font-mono-tabular"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </label>

                <RippleButton
                  type="submit"
                  className="px-6 py-3 rounded-xl text-xs font-semibold"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {lang === 'bn' ? 'পপআপ সেভ করুন' : 'Save Popup Configuration'}
                </RippleButton>
              </form>

              <div className="xl:col-span-5 xl:sticky xl:top-20">
                <PopupLivePreview siteForm={siteForm} />
              </div>
            </div>
          )}

          {/* 18. 8-THEME UI STUDIO & BRANDING */}
          {tab === 'appearance' && (
            <form onSubmit={handleSaveSiteSettings} className="glass-panel rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Palette className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                  {lang === 'bn' ? '৮টি প্রিমিয়াম UI থিম ও ব্র্যান্ডিং' : '8-Theme Design Studio & Site Branding'}
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  Select the default platform visual theme across 8 curated dark & light luxury aesthetics.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={siteForm.siteName}
                  onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })}
                  placeholder="Site Name"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="text"
                  value={siteForm.domain}
                  onChange={(e) => setSiteForm({ ...siteForm, domain: e.target.value })}
                  placeholder="Domain (dev-mahir.site)"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="text"
                  value={siteForm.currencySymbol}
                  onChange={(e) => setSiteForm({ ...siteForm, currencySymbol: e.target.value })}
                  placeholder="Currency Symbol (৳)"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {THEME_PRESETS.map((preset) => {
                  const selected = siteForm.defaultTheme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSiteForm({ ...siteForm, defaultTheme: preset.id as ThemePreset })}
                      className="p-3 rounded-2xl border text-left space-y-2 transition-all cursor-pointer"
                      style={{
                        borderColor: selected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface-solid)',
                      }}
                    >
                      <div className={`h-8 w-full rounded-xl bg-gradient-to-r ${preset.swatch}`} />
                      <div>
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {lang === 'bn' ? preset.nameBn : preset.nameEn}
                        </p>
                        <p className="text-[10px] uppercase font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          {preset.mode} mode
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Footer Text (বাংলা & English)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleAutoTranslateFooter('en')}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      বাংলা → EN
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAutoTranslateFooter('bn')}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      EN → বাংলা
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={siteForm.footerTextBn || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, footerTextBn: e.target.value })}
                    placeholder="ফুটার কপিরাইট লেখা (বাংলা)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="text"
                    value={siteForm.footerText}
                    onChange={(e) => setSiteForm({ ...siteForm, footerText: e.target.value })}
                    placeholder="Footer Copyright & Legal Copy (English)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <RippleButton
                type="submit"
                className="px-6 py-3 rounded-xl text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
              >
                Save Default Theme & Branding
              </RippleButton>
            </form>
          )}

          {/* 19. SOCIAL MEDIA SETTINGS */}
          {tab === 'social' && (
            <form onSubmit={handleSaveSiteSettings} className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Social Media & Support Channels
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="url"
                  value={siteForm.telegramUrl}
                  onChange={(e) => setSiteForm({ ...siteForm, telegramUrl: e.target.value })}
                  placeholder="Telegram Channel URL"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="url"
                  value={siteForm.supportTelegram}
                  onChange={(e) => setSiteForm({ ...siteForm, supportTelegram: e.target.value })}
                  placeholder="Support Telegram URL"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="url"
                  value={siteForm.tiktokUrl}
                  onChange={(e) => setSiteForm({ ...siteForm, tiktokUrl: e.target.value })}
                  placeholder="TikTok URL"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="url"
                  value={siteForm.youtubeUrl}
                  onChange={(e) => setSiteForm({ ...siteForm, youtubeUrl: e.target.value })}
                  placeholder="YouTube URL"
                  className="px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
                <input
                  type="email"
                  value={siteForm.supportEmail}
                  onChange={(e) => setSiteForm({ ...siteForm, supportEmail: e.target.value })}
                  placeholder="Support Email"
                  className="sm:col-span-2 px-3.5 py-2.5 rounded-xl text-xs border bg-transparent"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                />
              </div>
              <RippleButton
                type="submit"
                className="px-6 py-3 rounded-xl text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
              >
                Save Social Links
              </RippleButton>
            </form>
          )}

          {/* 20. NOTIFICATIONS, SUPPORT TICKETS & SECURITY */}
          {tab === 'security' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form onSubmit={handleBroadcast} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <Bell className="w-4 h-4" />
                    Broadcast Global Notification
                  </h2>
                  <input
                    type="text"
                    required
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    placeholder="Announcement Title"
                    className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <textarea
                    required
                    rows={4}
                    value={broadcastMessage}
                    onChange={(e) => setBroadcastMessage(e.target.value)}
                    placeholder="Message to all registered members..."
                    className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <RippleButton
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                  >
                    Send Global Notification
                  </RippleButton>
                </form>

                <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold inline-flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    Platform Security & Tickets ({overview?.tickets.length ?? 0})
                  </h2>
                  <div className="p-3.5 rounded-xl border text-xs space-y-1.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}>
                    <p className="font-semibold text-emerald-400 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      All Security Controls Verified Active
                    </p>
                    <p style={{ color: 'var(--text-muted)' }}>
                      Gateway credentials encrypted server-side · Atomic deposit bonus crediting · Role-verified Admin actions · Gated private file delivery.
                    </p>
                  </div>

                  <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                    {(overview?.tickets || []).map((t) => (
                      <div key={t.id} className="p-3.5 rounded-xl border space-y-2 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                        <div className="flex justify-between">
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{t.subject} ({t.email})</span>
                          <span className="capitalize" style={{ color: 'var(--accent-secondary)' }}>{t.status}</span>
                        </div>
                        <p style={{ color: 'var(--text-secondary)' }}>{t.message}</p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={replyDrafts[t.id] ?? t.admin_reply ?? ''}
                            onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))}
                            placeholder="Write admin reply..."
                            className="flex-1 px-3 py-1.5 rounded-lg border bg-transparent"
                            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/support/${encodeURIComponent(t.id)}/reply`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  reply: replyDrafts[t.id] ?? '',
                                  status: 'replied',
                                }),
                              });
                              await loadOverview();
                              pushToast('Ticket reply sent', 'success');
                            }}
                            className="px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
