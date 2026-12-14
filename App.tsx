import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ExternalLink, Send, Video, Youtube } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CatalogPage } from './components/CatalogPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { type ActiveRoute, Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { InsufficientBalanceModal } from './components/InsufficientBalanceModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductDetailPage } from './components/ProductDetailPage';
import { PWAInstallModal } from './components/PWAInstallModal';
import { ToastProvider, useToast } from './components/Toast';
import {
  type DashboardTab,
  type UrontopayReturnResult,
  UserDashboard,
} from './components/UserDashboard';
import { WelcomePopup } from './components/WelcomePopup';
import { auth } from './firebase';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { ApiError, apiRequest } from './lib/api';
import {
  loadBroadcastNotifications,
  loadMarketplaceCatalog,
  syncUserProfileToFirestore,
  updateUserPreferences,
} from './lib/firestoreService';
import { pickLangText } from './lib/localize';
import type {
  AdCampaign,
  AdProgressRecord,
  AppNotification,
  AppReleaseInfo,
  Category,
  DepositBonusConfig,
  DepositRecord,
  GatewayTransaction,
  PaymentMethod,
  Product,
  PurchaseRecord,
  ReferralRecord,
  ReferralSettings,
  SiteSettings,
  SupportTicket,
  ThemePreset,
  UserProfile,
  WalletSummary,
  WalletTransaction,
} from './types';

function MarketplaceApp() {
  const { pushToast } = useToast();
  const { lang } = useLanguage();

  // Catalog & Global Config
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
  const [broadcastNotifs, setBroadcastNotifs] = useState<AppNotification[]>([]);
  const [depositBonus, setDepositBonus] = useState<DepositBonusConfig | null>(null);
  const [appRelease, setAppRelease] = useState<AppReleaseInfo | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  // Theme State (8 curated presets)
  const [theme, setTheme] = useState<ThemePreset>(() => {
    const saved = window.localStorage.getItem('mahir_theme') as ThemePreset | null;
    return saved || 'glass-purple';
  });

  // Navigation State
  const [route, setRoute] = useState<ActiveRoute>('home');
  const [catalogCategory, setCatalogCategory] = useState<string>('all');
  const [catalogFilter, setCatalogFilter] = useState<string>('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [dashTab, setDashTab] = useState<DashboardTab>('overview');
  const [suggestedDeposit, setSuggestedDeposit] = useState<number | undefined>(undefined);

  // Urontopay return URL query snapshot
  const [pendingUrontoReturn] = useState<{
    status: string;
    ref: string;
    transactionId: string;
  } | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get('urontopay_status') || '';
    const ref = params.get('ref') || params.get('order_id') || '';
    const txId =
      params.get('transactionId') ||
      params.get('transaction_id') ||
      params.get('trx_id') ||
      '';
    if (status && ref) {
      return { status, ref, transactionId: txId };
    }
    return null;
  });
  const handledUrontoRef = useRef(false);
  const [urontopayResult, setUrontopayResult] = useState<UrontopayReturnResult | null>(null);

  // Auth & User State
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingRefCode, setPendingRefCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('ref')?.trim().toUpperCase() || '';
  });
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Server Wallet & User Ledger State
  const [wallet, setWallet] = useState<WalletSummary>({
    balance: 0,
    totalDeposited: 0,
    totalSpent: 0,
    totalReferralEarned: 0,
    totalAdEarned: 0,
  });
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [gatewayTransactions, setGatewayTransactions] = useState<GatewayTransaction[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [referralSettings, setReferralSettings] = useState<ReferralSettings | null>(null);
  const [adProgress, setAdProgress] = useState<AdProgressRecord[]>([]);
  const [personalNotifs, setPersonalNotifs] = useState<AppNotification[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Interactive Purchase / Modal States
  const [buyingProductId, setBuyingProductId] = useState<string | null>(null);
  const [insufficientModal, setInsufficientModal] = useState<{
    open: boolean;
    productTitle: string;
    requiredAmount: number;
    currentBalance: number;
    shortfall: number;
  }>({
    open: false,
    productTitle: '',
    requiredAmount: 0,
    currentBalance: 0,
    shortfall: 0,
  });

  // Welcome Popup State
  const [welcomeOpen, setWelcomeOpen] = useState(false);

  // Apply theme attributes to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'luxury-silver' || theme === 'arctic-frost') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
    window.localStorage.setItem('mahir_theme', theme);
  }, [theme]);

  const reloadAppAndBonus = useCallback(async () => {
    const [bonusRes, appRes] = await Promise.all([
      fetch('/api/payments/bonus-active').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/app/latest').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (bonusRes) setDepositBonus(bonusRes as DepositBonusConfig);
    if (appRes) setAppRelease(appRes as AppReleaseInfo);
  }, []);

  const reloadCatalog = useCallback(async () => {
    const data = await loadMarketplaceCatalog();
    setSettings(data.siteSettings);
    setCategories(data.categories);
    setProducts(data.products);
    setPaymentMethods(data.paymentMethods);
    setAdCampaigns(data.adCampaigns);

    const broadcasts = await loadBroadcastNotifications();
    setBroadcastNotifs(broadcasts);

    await reloadAppAndBonus();

    if (!window.localStorage.getItem('mahir_theme') && data.siteSettings.defaultTheme) {
      setTheme(data.siteSettings.defaultTheme);
    }
  }, [reloadAppAndBonus]);

  useEffect(() => {
    reloadCatalog().finally(() => setLoadingCatalog(false));
  }, [reloadCatalog]);

  const loadUserDashboard = useCallback(async () => {
    if (!auth.currentUser) return;
    const data = await apiRequest<{
      wallet: WalletSummary;
      transactions: WalletTransaction[];
      deposits: DepositRecord[];
      gatewayTransactions: GatewayTransaction[];
      purchases: PurchaseRecord[];
      referrals: ReferralRecord[];
      referralSettings: ReferralSettings | null;
      adProgress: AdProgressRecord[];
      notifications: {
        id: string;
        uid: string;
        title: string;
        message: string;
        type: AppNotification['type'];
        is_read: number;
        created_at: string;
      }[];
      tickets: SupportTicket[];
    }>('/api/me/dashboard');

    setWallet(data.wallet);
    setTransactions(data.transactions);
    setDeposits(data.deposits);
    setGatewayTransactions(data.gatewayTransactions || []);
    setPurchases(data.purchases);
    setReferrals(data.referrals);
    setReferralSettings(data.referralSettings);
    setAdProgress(data.adProgress);
    setTickets(data.tickets);
    setPersonalNotifs(
      (data.notifications || []).map((n) => ({
        id: n.id,
        userId: n.uid,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: n.is_read === 1,
        createdAt: n.created_at,
      }))
    );
  }, []);

  const syncSignedInUser = useCallback(
    async (refCodeOverride?: string) => {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        setUserProfile(null);
        setPurchases([]);
        setGatewayTransactions([]);
        setWallet({
          balance: 0,
          totalDeposited: 0,
          totalSpent: 0,
          totalReferralEarned: 0,
          totalAdEarned: 0,
        });
        return;
      }

      const synced = await apiRequest<{
        uid: string;
        accountId: string;
        email: string;
        displayName: string;
        photoURL: string;
        referralCode: string;
        role?: 'user' | 'moderator' | 'admin';
        isAdmin: boolean;
        emailVerified: boolean;
      }>('/api/auth/sync', {
        method: 'POST',
        body: JSON.stringify({
          referralCode: refCodeOverride || pendingRefCode || undefined,
        }),
      });

      const resolvedName = synced.displayName || fbUser.displayName || 'Member';
      const resolvedPhoto = fbUser.photoURL || synced.photoURL || '';

      let fsProfile: UserProfile = {
        uid: synced.uid,
        accountId: synced.accountId,
        displayName: resolvedName,
        photoURL: resolvedPhoto,
        preferredTheme: theme,
        referralCode: synced.referralCode,
        email: synced.email,
        emailVerified: synced.emailVerified,
        role: synced.role,
        isAdmin: synced.isAdmin,
      };

      try {
        const stored = await syncUserProfileToFirestore({
          uid: synced.uid,
          accountId: synced.accountId,
          displayName: resolvedName,
          photoURL: resolvedPhoto,
          preferredTheme: theme,
          referralCode: synced.referralCode,
          email: synced.email,
          emailVerified: synced.emailVerified,
        });
        fsProfile = {
          ...stored,
          displayName: stored.displayName || resolvedName,
          photoURL: resolvedPhoto || stored.photoURL || '',
          role: synced.role,
          isAdmin: synced.isAdmin,
        };
        if (stored.preferredTheme) {
          setTheme(stored.preferredTheme);
        }
      } catch (err) {
        console.warn('Firestore profile sync notice:', err);
      }

      setUserProfile(fsProfile);
      await loadUserDashboard();
    },
    [loadUserDashboard, pendingRefCode, theme]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await syncSignedInUser().catch((err) => console.error('Sync error:', err));
      } else {
        setUserProfile(null);
        setPurchases([]);
        setTransactions([]);
        setDeposits([]);
        setGatewayTransactions([]);
        setReferrals([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncSignedInUser]);

  // Handle Urontopay Checkout Return URL -> Server-side verification
  useEffect(() => {
    if (!authReady || !userProfile || !pendingUrontoReturn || handledUrontoRef.current) return;
    handledUrontoRef.current = true;

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
    setDashTab('deposit');
    setRoute('dashboard');

    apiRequest<{
      status: 'pending' | 'successful' | 'failed' | 'cancelled';
      amount: number;
      message: string;
    }>('/api/payments/urontopay/verify', {
      method: 'POST',
      body: JSON.stringify({
        referenceId: pendingUrontoReturn.ref,
        transactionId: pendingUrontoReturn.transactionId,
        outcomeHint: pendingUrontoReturn.status === 'cancelled' ? 'cancelled' : 'return',
      }),
    })
      .then(async (res) => {
        setUrontopayResult({
          referenceId: pendingUrontoReturn.ref,
          status: res.status,
          amount: Number(res.amount || 0),
          message: res.message,
        });
        await loadUserDashboard();
        if (res.status === 'successful') {
          pushToast(
            lang === 'bn' ? 'ডিপোজিট সফল হয়েছে' : 'Deposit Successful',
            'success',
            res.message
          );
        } else if (res.status === 'cancelled') {
          pushToast(lang === 'bn' ? 'পেমেন্ট বাতিল হয়েছে' : 'Payment Cancelled', 'info', res.message);
        } else if (res.status === 'pending') {
          pushToast(
            lang === 'bn' ? 'পেমেন্ট ভেরিফিকেশন পেন্ডিং' : 'Payment Pending Verification',
            'info',
            res.message
          );
        } else {
          pushToast(lang === 'bn' ? 'পেমেন্ট ব্যর্থ হয়েছে' : 'Payment Failed', 'error', res.message);
        }
      })
      .catch((err) => {
        setUrontopayResult({
          referenceId: pendingUrontoReturn.ref,
          status: 'failed',
          amount: 0,
          message: err instanceof Error ? err.message : 'Unable to verify payment transaction.',
        });
        pushToast('Payment Verification Error', 'error', err instanceof Error ? err.message : undefined);
      });
  }, [authReady, userProfile, pendingUrontoReturn, loadUserDashboard, pushToast, lang]);

  // Dwell-gated Welcome Popup (>= 10s dwell, frequency respected)
  useEffect(() => {
    if (!settings?.popupEnabled) return;
    const freqHours = Math.max(1, settings.popupFrequencyHours || 24);
    const lastShown = Number(window.localStorage.getItem('mahir_popup_seen_at') || 0);
    if (Date.now() - lastShown < freqHours * 3600 * 1000) return;

    const timer = window.setTimeout(() => {
      setWelcomeOpen(true);
      window.localStorage.setItem('mahir_popup_seen_at', String(Date.now()));
    }, 10500);
    return () => window.clearTimeout(timer);
  }, [settings]);

  // Open Auth Modal automatically if ?ref= is present and user is signed out
  useEffect(() => {
    if (authReady && pendingRefCode && !auth.currentUser) {
      setAuthModalOpen(true);
    }
  }, [authReady, pendingRefCode]);

  const activeSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return products.find((p) => p.id === selectedProduct.id) || selectedProduct;
  }, [products, selectedProduct]);

  const ownedProductIds = useMemo(
    () => new Set(purchases.map((p) => p.product_id)),
    [purchases]
  );

  const allNotifications = useMemo(
    () => [...personalNotifs, ...broadcastNotifs],
    [personalNotifs, broadcastNotifs]
  );
  const unreadCount = useMemo(
    () => personalNotifs.filter((n) => !n.isRead).length,
    [personalNotifs]
  );

  function handleChangeTheme(nextTheme: ThemePreset) {
    setTheme(nextTheme);
    if (userProfile) {
      void updateUserPreferences(userProfile.uid, { preferredTheme: nextTheme }).catch(() => undefined);
    }
  }

  function handleNavigate(
    nextRoute: ActiveRoute,
    opts?: { categoryId?: string; filter?: string; dashTab?: string }
  ) {
    if (nextRoute === 'dashboard' && !userProfile) {
      setAuthModalOpen(true);
      return;
    }
    if (nextRoute === 'admin' && !userProfile?.isAdmin) {
      pushToast('Administrator access required', 'error');
      return;
    }
    if (nextRoute === 'catalog') {
      setCatalogCategory(opts?.categoryId || 'all');
      setCatalogFilter(opts?.filter || 'all');
    }
    if (nextRoute === 'dashboard' && opts?.dashTab) {
      setDashTab(opts.dashTab as DashboardTab);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleViewProduct(product: Product) {
    setSelectedProduct(product);
    setRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleBuyProduct(product: Product) {
    if (!userProfile) {
      setAuthModalOpen(true);
      return;
    }
    if (!userProfile.emailVerified) {
      setDashTab('overview');
      setRoute('dashboard');
      pushToast('Email verification required', 'error', 'Verify your email before making purchases.');
      return;
    }

    setBuyingProductId(product.id);
    try {
      const endpoint = product.isFree ? '/api/purchases/claim-free' : '/api/purchases/buy';
      const res = await apiRequest<{
        alreadyOwned: boolean;
        orderCode: string;
        amountPaid?: number;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });

      await loadUserDashboard();
      setSelectedProduct(product);
      setRoute('product');

      if (res.alreadyOwned) {
        pushToast('Already in your library', 'info', `Order ${res.orderCode} opened.`);
      } else {
        const prodTitle = pickLangText(lang, product.title, product.titleBn);
        pushToast(
          lang === 'bn' ? 'প্রোডাক্ট আনলক হয়েছে' : 'Purchase Unlocked',
          'success',
          `${prodTitle} (${res.orderCode})`
        );
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_BALANCE') {
        const d = err.data || {};
        setInsufficientModal({
          open: true,
          productTitle: pickLangText(lang, product.title, product.titleBn),
          requiredAmount: Number(d.requiredAmount || 0),
          currentBalance: Number(d.currentBalance || 0),
          shortfall: Number(d.shortfall || 10),
        });
      } else {
        pushToast('Purchase could not complete', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setBuyingProductId(null);
    }
  }

  if (loadingCatalog || !settings) {
    return (
      <div className="min-h-screen p-6 max-w-[1280px] mx-auto space-y-6">
        <div className="h-16 rounded-2xl skeleton-box" />
        <div className="h-96 rounded-3xl skeleton-box" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-72 rounded-2xl skeleton-box" />
          <div className="h-72 rounded-2xl skeleton-box" />
          <div className="h-72 rounded-2xl skeleton-box" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        settings={settings}
        activeRoute={route}
        activeFilterHint={catalogCategory !== 'all' ? catalogCategory : catalogFilter !== 'all' ? catalogFilter : undefined}
        user={userProfile}
        walletBalance={wallet.balance}
        unreadCount={unreadCount}
        onNavigate={handleNavigate}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenInstallModal={() => setInstallModalOpen(true)}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomePage
            settings={settings}
            categories={categories}
            products={products}
            adCampaigns={adCampaigns}
            adProgress={adProgress}
            ownedProductIds={ownedProductIds}
            buyingProductId={buyingProductId}
            isAuthenticated={Boolean(userProfile)}
            walletBalance={wallet.balance}
            theme={theme}
            depositBonus={depositBonus}
            appRelease={appRelease}
            onChangeTheme={handleChangeTheme}
            onExploreCatalog={(opts) => handleNavigate('catalog', opts)}
            onViewProduct={handleViewProduct}
            onBuyProduct={handleBuyProduct}
            onOpenReferral={() =>
              userProfile ? handleNavigate('dashboard', { dashTab: 'referrals' }) : setAuthModalOpen(true)
            }
            onOpenRewards={() =>
              userProfile ? handleNavigate('dashboard', { dashTab: 'rewards' }) : setAuthModalOpen(true)
            }
            onOpenDeposit={() => handleNavigate('dashboard', { dashTab: 'deposit' })}
            onOpenHistory={() => handleNavigate('dashboard', { dashTab: 'wallet' })}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenInstallModal={() => setInstallModalOpen(true)}
          />
        )}

        {route === 'catalog' && (
          <CatalogPage
            key={`${catalogCategory}_${catalogFilter}`}
            products={products}
            categories={categories}
            currencySymbol={settings.currencySymbol}
            initialCategoryId={catalogCategory}
            initialFilter={catalogFilter}
            ownedProductIds={ownedProductIds}
            buyingProductId={buyingProductId}
            isAuthenticated={Boolean(userProfile)}
            walletBalance={wallet.balance}
            adProgress={adProgress}
            onViewProduct={handleViewProduct}
            onBuyProduct={handleBuyProduct}
            onOpenDeposit={() => handleNavigate('dashboard', { dashTab: 'deposit' })}
            onOpenHistory={() => handleNavigate('dashboard', { dashTab: 'wallet' })}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {route === 'product' && activeSelectedProduct && (
          <ProductDetailPage
            product={activeSelectedProduct}
            currencySymbol={settings.currencySymbol}
            user={userProfile}
            walletBalance={wallet.balance}
            isOwned={ownedProductIds.has(activeSelectedProduct.id)}
            adCampaigns={adCampaigns}
            adProgress={adProgress.find((a) => a.product_id === activeSelectedProduct.id)}
            buying={buyingProductId === activeSelectedProduct.id}
            onBack={() => setRoute('catalog')}
            onBuyNow={handleBuyProduct}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenDeposit={() => handleNavigate('dashboard', { dashTab: 'deposit' })}
            onRefreshDashboard={loadUserDashboard}
          />
        )}

        {route === 'dashboard' && userProfile && (
          <UserDashboard
            activeTab={dashTab}
            onTabChange={setDashTab}
            user={userProfile}
            settings={settings}
            wallet={wallet}
            transactions={transactions}
            deposits={deposits}
            gatewayTransactions={gatewayTransactions}
            purchases={purchases}
            referrals={referrals}
            referralSettings={referralSettings}
            adProgress={adProgress}
            adCampaigns={adCampaigns}
            products={products}
            paymentMethods={paymentMethods}
            notifications={allNotifications}
            tickets={tickets}
            suggestedDepositAmount={suggestedDeposit}
            urontopayResult={urontopayResult}
            onDismissUrontopayResult={() => setUrontopayResult(null)}
            theme={theme}
            depositBonus={depositBonus}
            appRelease={appRelease}
            onChangeTheme={handleChangeTheme}
            onRefreshDashboard={loadUserDashboard}
            onViewProduct={handleViewProduct}
            onProfileUpdated={setUserProfile}
            onOpenInstallModal={() => setInstallModalOpen(true)}
          />
        )}

        {route === 'admin' && userProfile?.isAdmin && (
          <AdminPanel
            settings={settings}
            categories={categories}
            products={products}
            paymentMethods={paymentMethods}
            adCampaigns={adCampaigns}
            onReloadCatalog={reloadCatalog}
          />
        )}
      </main>

      {/* Clean Storefront Footer */}
      <footer
        className="border-t py-8 px-4 sm:px-6 mt-auto"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
      >
        <div className="max-w-[1280px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
          <div className="space-y-1 text-center md:text-left">
            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              {settings.siteName} · {settings.domain}
            </p>
            <p style={{ color: 'var(--text-muted)' }}>
              {pickLangText(lang, settings.footerText, settings.footerTextBn)}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            {settings.telegramUrl && (
              <a
                href={settings.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Send className="w-3.5 h-3.5" />
                Telegram
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            )}
            {settings.tiktokUrl && (
              <a
                href={settings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Video className="w-3.5 h-3.5" />
                TikTok
              </a>
            )}
            {settings.youtubeUrl && (
              <a
                href={settings.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Youtube className="w-3.5 h-3.5" />
                YouTube
              </a>
            )}
            <button
              type="button"
              onClick={() => setWelcomeOpen(true)}
              className="hover:underline cursor-pointer"
              style={{ color: 'var(--accent-secondary)' }}
            >
              Community Channels
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        initialReferralCode={pendingRefCode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(ref) => {
          if (ref) setPendingRefCode(ref);
          void syncSignedInUser(ref);
        }}
      />

      <InsufficientBalanceModal
        open={insufficientModal.open}
        productTitle={insufficientModal.productTitle}
        requiredAmount={insufficientModal.requiredAmount}
        currentBalance={insufficientModal.currentBalance}
        shortfall={insufficientModal.shortfall}
        currencySymbol={settings.currencySymbol}
        onClose={() => setInsufficientModal((prev) => ({ ...prev, open: false }))}
        onDepositNow={(suggested) => {
          setInsufficientModal((prev) => ({ ...prev, open: false }));
          setSuggestedDeposit(suggested);
          setDashTab('deposit');
          setRoute('dashboard');
        }}
      />

      <WelcomePopup
        open={welcomeOpen}
        settings={settings}
        onClose={() => setWelcomeOpen(false)}
        onExploreStore={() => handleNavigate('catalog')}
      />

      <PWAInstallModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        appRelease={appRelease}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ToastProvider>
          <MarketplaceApp />
        </ToastProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
