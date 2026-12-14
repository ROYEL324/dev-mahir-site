import React, { useEffect, useMemo, useState } from 'react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowDownLeft,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Gift,
  HelpCircle,
  Languages,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  Palette,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  User as UserIcon,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import { THEME_PRESETS } from '../i18n/translations';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { updateUserPreferences } from '../lib/firestoreService';
import type {
  AdCampaign,
  AdProgressRecord,
  AppNotification,
  AppReleaseInfo,
  DepositBonusConfig,
  DepositRecord,
  GatewayTransaction,
  PaymentGatewayConfig,
  PaymentMethod,
  Product,
  ProductAccessPayload,
  PurchaseRecord,
  ReferralRecord,
  ReferralSettings,
  SiteSettings,
  SupportTicket,
  ThemePreset,
  UserProfile,
  WalletSummary,
  WalletTransaction,
} from '../types';
import { ResilientImage } from './ResilientImage';
import { RippleButton } from './RippleButton';
import { useToast } from './Toast';

export type DashboardTab =
  | 'overview'
  | 'wallet'
  | 'deposit'
  | 'purchases'
  | 'downloads'
  | 'referrals'
  | 'rewards'
  | 'notifications'
  | 'support'
  | 'profile';

export interface UrontopayReturnResult {
  referenceId: string;
  status: 'pending' | 'successful' | 'failed' | 'cancelled';
  amount: number;
  message: string;
}

interface UserDashboardProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  user: UserProfile;
  settings: SiteSettings;
  wallet: WalletSummary;
  transactions: WalletTransaction[];
  deposits: DepositRecord[];
  gatewayTransactions: GatewayTransaction[];
  purchases: PurchaseRecord[];
  referrals: ReferralRecord[];
  referralSettings: ReferralSettings | null;
  adProgress: AdProgressRecord[];
  adCampaigns: AdCampaign[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  notifications: AppNotification[];
  tickets: SupportTicket[];
  suggestedDepositAmount?: number;
  urontopayResult?: UrontopayReturnResult | null;
  onDismissUrontopayResult?: () => void;
  theme: ThemePreset;
  depositBonus: DepositBonusConfig | null;
  appRelease: AppReleaseInfo | null;
  onChangeTheme: (theme: ThemePreset) => void;
  onRefreshDashboard: () => Promise<void>;
  onViewProduct: (product: Product) => void;
  onProfileUpdated: (next: UserProfile) => void;
  onOpenInstallModal: () => void;
}

export function UserDashboard({
  activeTab,
  onTabChange,
  user,
  settings,
  wallet,
  transactions,
  deposits,
  gatewayTransactions,
  purchases,
  referrals,
  referralSettings,
  adProgress,
  adCampaigns,
  products,
  paymentMethods,
  notifications,
  tickets,
  suggestedDepositAmount,
  urontopayResult,
  onDismissUrontopayResult,
  theme,
  depositBonus,
  appRelease,
  onChangeTheme,
  onRefreshDashboard,
  onViewProduct,
  onProfileUpdated,
  onOpenInstallModal,
}: UserDashboardProps) {
  const { pushToast } = useToast();
  const { lang, setLang, toggleLang, t } = useLanguage();
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Automated Multi-Gateway Status & Checkout Form (only shows gateways configured & enabled by admin)
  const [activeGateways, setActiveGateways] = useState<PaymentGatewayConfig[]>([]);
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>('');
  const [urontoAmount, setUrontoAmount] = useState(
    suggestedDepositAmount ? String(Math.max(10, Math.ceil(suggestedDepositAmount))) : '100'
  );
  const [creatingUronto, setCreatingUronto] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);
  const [depositModeChoice, setDepositModeChoice] = useState<'auto' | 'manual'>('auto');

  // History Ledger Filters
  const [historyFilter, setHistoryFilter] = useState<'all' | 'deposit' | 'deposit_bonus' | 'purchase' | 'referral' | 'withdrawal'>('all');
  const [historySearch, setHistorySearch] = useState('');

  // Manual Deposit Form
  const activePaymentMethods = useMemo(
    () => paymentMethods.filter((m) => m.isActive).sort((a, b) => a.order - b.order),
    [paymentMethods]
  );
  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    activePaymentMethods[0]?.id || 'pm_bkash'
  );
  const selectedMethod = useMemo(
    () => activePaymentMethods.find((m) => m.id === selectedMethodId) || activePaymentMethods[0],
    [activePaymentMethods, selectedMethodId]
  );
  const [depositAmount, setDepositAmount] = useState(
    suggestedDepositAmount ? String(suggestedDepositAmount) : '100'
  );
  const [depositTxId, setDepositTxId] = useState('');
  const [depositSender, setDepositSender] = useState('');
  const [depositNote, setDepositNote] = useState('');
  const [submittingDeposit, setSubmittingDeposit] = useState(false);

  // Withdrawal Form
  const [withdrawMethod, setWithdrawMethod] = useState('bKash');
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  // Deliverable Preview in My Purchases / My Downloads
  const [openedPurchaseId, setOpenedPurchaseId] = useState<string | null>(null);
  const [openedAccessMap, setOpenedAccessMap] = useState<Record<string, ProductAccessPayload>>({});
  const [loadingAccessFor, setLoadingAccessFor] = useState<string | null>(null);
  const [downloadingProductId, setDownloadingProductId] = useState<string | null>(null);

  // Profile Editor
  const [editName, setEditName] = useState(user.displayName);
  const [editPhoto, setEditPhoto] = useState(user.photoURL || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Support Ticket
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  // Referral Copy
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (suggestedDepositAmount) {
      const val = String(Math.max(10, Math.ceil(suggestedDepositAmount)));
      setUrontoAmount(val);
      setDepositAmount(val);
    }
  }, [suggestedDepositAmount]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user.photoURL]);

  useEffect(() => {
    apiRequest<{ gateways: PaymentGatewayConfig[] }>('/api/payments/gateways')
      .then((res) => {
        const list = (res.gateways || []).filter((g) => g.enabled && g.configured);
        setActiveGateways(list);
        if (list.length > 0) {
          setSelectedGatewayId((prev) => (list.some((g) => g.id === prev) ? prev : list[0].id));
        } else {
          setSelectedGatewayId('');
        }
      })
      .catch(() => setActiveGateways([]));
  }, [activeTab]);

  const configuredAutoGateways = useMemo(
    () => activeGateways.filter((g) => g.enabled && g.configured),
    [activeGateways]
  );

  const selectedGateway = useMemo(
    () =>
      configuredAutoGateways.find((g) => g.id === selectedGatewayId) ||
      configuredAutoGateways[0] ||
      null,
    [configuredAutoGateways, selectedGatewayId]
  );

  const hasAutoGateway = configuredAutoGateways.length > 0;
  const hasManualMethods = activePaymentMethods.length > 0;
  const activeDepositMode: 'auto' | 'manual' | 'none' =
    hasAutoGateway && hasManualMethods
      ? depositModeChoice
      : hasAutoGateway
        ? 'auto'
        : hasManualMethods
          ? 'manual'
          : 'none';

  const totalBonusEarned = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === 'deposit_bonus')
        .reduce((acc, tx) => acc + Math.max(0, Number(tx.amount || 0)), 0),
    [transactions]
  );

  const filteredTransactions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (historyFilter !== 'all' && tx.type !== historyFilter) return false;
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.reference_id.toLowerCase().includes(q) ||
        tx.type.toLowerCase().includes(q)
      );
    });
  }, [transactions, historyFilter, historySearch]);

  const previewBonus = useMemo(() => {
    const amt = Number(urontoAmount || 0);
    if (!depositBonus?.enabled || !Number.isFinite(amt) || amt < depositBonus.minDeposit || depositBonus.bonusPercent <= 0) {
      return 0;
    }
    let calc = Number(((amt * depositBonus.bonusPercent) / 100).toFixed(2));
    if (depositBonus.maxBonus > 0 && calc > depositBonus.maxBonus) {
      calc = depositBonus.maxBonus;
    }
    return calc;
  }, [urontoAmount, depositBonus]);

  const referralUrl = `https://${settings.domain || 'dev-mahir.site'}/register?ref=${user.referralCode}`;
  const previewRefUrl = `${window.location.origin}/?ref=${user.referralCode}`;

  const sidebarItems: { id: DashboardTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t('myProfile'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'wallet', label: t('allHistory'), icon: <Wallet className="w-4 h-4" /> },
    { id: 'deposit', label: t('deposit'), icon: <ArrowDownLeft className="w-4 h-4" /> },
    { id: 'purchases', label: t('myPurchases'), icon: <PackageCheck className="w-4 h-4" /> },
    { id: 'downloads', label: lang === 'bn' ? 'ডাউনলোডস' : 'My Downloads', icon: <Download className="w-4 h-4" /> },
    { id: 'referrals', label: t('referrals'), icon: <Users className="w-4 h-4" /> },
    { id: 'rewards', label: lang === 'bn' ? 'রিওয়ার্ড সেন্টার' : 'Reward Center', icon: <Gift className="w-4 h-4" /> },
    { id: 'notifications', label: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'support', label: t('support'), icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'profile', label: lang === 'bn' ? 'থিম ও সেটিংস' : 'Themes & Settings', icon: <UserIcon className="w-4 h-4" /> },
  ];

  async function handleResendVerification() {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast('Verification email sent', 'success', 'Check your inbox and click the verification link.');
    } catch (err) {
      pushToast('Could not send email', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleRefreshVerification() {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await onRefreshDashboard();
    if (auth.currentUser.emailVerified) {
      pushToast('Email verified', 'success', 'All wallet and purchase actions are now unlocked.');
    } else {
      pushToast('Still awaiting verification', 'info', 'Click the link in your inbox first.');
    }
  }

  async function handleUrontopayCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGateway) {
      pushToast(
        lang === 'bn' ? 'কোনো অটো গেটওয়ে সক্রিয় নেই' : 'No automated gateway active',
        'error'
      );
      return;
    }
    const amt = Number(urontoAmount);
    const min = selectedGateway.minDeposit || 10;
    const max = selectedGateway.maxDeposit || 50000;
    if (!Number.isFinite(amt) || amt < min || amt > max) {
      pushToast(
        'Invalid deposit amount',
        'error',
        `Enter an amount between ${settings.currencySymbol}${min} and ${settings.currencySymbol}${max}.`
      );
      return;
    }

    setCreatingUronto(true);
    try {
      const useCustom = selectedGateway.id !== 'urontopay';
      const endpoint = useCustom ? '/api/payments/gateway/create' : '/api/payments/urontopay/create';
      const res = await apiRequest<{
        referenceId: string;
        paymentUrl: string;
        amount: number;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(useCustom ? { gatewayId: selectedGateway.id, amount: amt } : { amount: amt }),
      });
      pushToast(
        lang === 'bn'
          ? `${selectedGateway.gatewayName} চেকআউটে যাওয়া হচ্ছে`
          : `Redirecting to ${selectedGateway.gatewayName}`,
        'info',
        `Order ${res.referenceId} initialized.`
      );
      window.location.href = res.paymentUrl;
    } catch (err) {
      pushToast('Payment Gateway Checkout Error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCreatingUronto(false);
    }
  }

  async function handleReVerifyGatewayTx(referenceId: string, existingTxId?: string) {
    setVerifyingRef(referenceId);
    try {
      const res = await apiRequest<{
        status: 'pending' | 'successful' | 'failed' | 'cancelled';
        message: string;
        amount: number;
      }>('/api/payments/urontopay/verify', {
        method: 'POST',
        body: JSON.stringify({
          referenceId,
          transactionId: existingTxId || '',
        }),
      });
      await onRefreshDashboard();
      if (res.status === 'successful') {
        pushToast('Payment Successful', 'success', res.message);
      } else if (res.status === 'pending') {
        pushToast('Payment Still Pending', 'info', res.message);
      } else {
        pushToast(`Payment ${res.status}`, 'error', res.message);
      }
    } catch (err) {
      pushToast('Verification failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setVerifyingRef(null);
    }
  }

  async function handleSubmitDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMethod) return;
    const amt = Number(depositAmount);
    if (!Number.isFinite(amt) || amt < selectedMethod.minDeposit || amt > selectedMethod.maxDeposit) {
      pushToast(
        'Invalid deposit amount',
        'error',
        `Allowed range for ${selectedMethod.name}: ${settings.currencySymbol}${selectedMethod.minDeposit} - ${settings.currencySymbol}${selectedMethod.maxDeposit}`
      );
      return;
    }

    setSubmittingDeposit(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/deposits', {
        method: 'POST',
        body: JSON.stringify({
          methodId: selectedMethod.id,
          methodName: selectedMethod.name,
          provider: selectedMethod.provider,
          amount: amt,
          transactionId: depositTxId.trim(),
          senderNumber: depositSender.trim(),
          note: depositNote.trim(),
        }),
      });
      setDepositTxId('');
      setDepositSender('');
      setDepositNote('');
      await onRefreshDashboard();
      pushToast('Deposit Submitted', 'success', res.message);
    } catch (err) {
      pushToast('Deposit rejected', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingDeposit(false);
    }
  }

  async function handleSubmitWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingWithdraw(true);
    try {
      await apiRequest('/api/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          methodName: withdrawMethod,
          accountNumber: withdrawAccount.trim(),
          amount: Number(withdrawAmount),
        }),
      });
      setWithdrawAccount('');
      setWithdrawAmount('');
      await onRefreshDashboard();
      pushToast('Withdrawal requested', 'success', 'Your request is pending admin review.');
    } catch (err) {
      pushToast('Withdrawal error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmittingWithdraw(false);
    }
  }

  async function ensureAccessPayload(purchase: PurchaseRecord): Promise<ProductAccessPayload | null> {
    if (openedAccessMap[purchase.product_id]) {
      return openedAccessMap[purchase.product_id];
    }
    setLoadingAccessFor(purchase.product_id);
    try {
      const data = await apiRequest<ProductAccessPayload>(
        `/api/products/${encodeURIComponent(purchase.product_id)}/access`
      );
      setOpenedAccessMap((prev) => ({ ...prev, [purchase.product_id]: data }));
      return data;
    } catch (err) {
      pushToast('Unable to unlock asset', 'error', err instanceof Error ? err.message : undefined);
      return null;
    } finally {
      setLoadingAccessFor(null);
    }
  }

  async function handleTogglePurchaseDeliverable(purchase: PurchaseRecord) {
    if (openedPurchaseId === purchase.id) {
      setOpenedPurchaseId(null);
      return;
    }
    setOpenedPurchaseId(purchase.id);
    await ensureAccessPayload(purchase);
  }

  async function handleDirectCopyPrompt(purchase: PurchaseRecord) {
    const access = await ensureAccessPayload(purchase);
    if (!access?.promptContent) {
      pushToast('No text prompt attached', 'info', 'This deliverable uses a downloadable package instead.');
      return;
    }
    await navigator.clipboard.writeText(access.promptContent);
    pushToast('Prompt copied to clipboard', 'success');
  }

  async function handleDirectDownload(purchase: PurchaseRecord) {
    setDownloadingProductId(purchase.product_id);
    try {
      const access = await ensureAccessPayload(purchase);
      if (!access?.hasFile) {
        pushToast('No file attachment', 'info', 'Open the prompt deliverable instead.');
        return;
      }
      await downloadProtectedFile(purchase.product_id, access.fileName || `${purchase.order_code}.zip`);
      pushToast('Download started', 'success');
    } catch (err) {
      pushToast('Download failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloadingProductId(null);
    }
  }

  async function handleCopyReferral(link: string) {
    await navigator.clipboard.writeText(link);
    setCopiedRef(true);
    pushToast('Referral link copied', 'success');
    window.setTimeout(() => setCopiedRef(false), 2000);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserPreferences(user.uid, {
        displayName: editName.trim() || user.displayName,
        photoURL: editPhoto.trim(),
        preferredTheme: theme,
      });
      onProfileUpdated({
        ...user,
        displayName: editName.trim() || user.displayName,
        photoURL: editPhoto.trim(),
        preferredTheme: theme,
      });
      pushToast('Profile saved', 'success');
    } catch (err) {
      pushToast('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSendTicket(e: React.FormEvent) {
    e.preventDefault();
    setSendingTicket(true);
    try {
      await apiRequest('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject: ticketSubject, message: ticketMsg }),
      });
      setTicketSubject('');
      setTicketMsg('');
      await onRefreshDashboard();
      pushToast('Support ticket submitted', 'success');
    } catch (err) {
      pushToast('Could not submit ticket', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingTicket(false);
    }
  }

  async function handleMarkNotificationRead(id: string) {
    await apiRequest(`/api/me/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }).catch(
      () => undefined
    );
    await onRefreshDashboard();
  }

  const adEligibleProducts = useMemo(
    () => products.filter((p) => p.status === 'active' && p.adUnlockEnabled),
    [products]
  );

  const activeRewardedCampaign = useMemo(
    () => adCampaigns.find((c) => c.isActive && c.supportsRewarded && c.adFormat === 'rewarded'),
    [adCampaigns]
  );

  const downloadItems = useMemo(
    () => purchases.filter((p) => p.product_type !== 'ai_prompt' || Boolean(openedAccessMap[p.product_id]?.hasFile)),
    [purchases, openedAccessMap]
  );

  const displayedPurchases = activeTab === 'downloads' ? (downloadItems.length > 0 ? downloadItems : purchases) : purchases;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10">
      {!user.emailVerified && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-amber-300">Verify Your Email Address</p>
            <p className="text-xs text-amber-200/80">
              Email verification is required before making deposits, purchasing products, or posting reviews.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <RippleButton
              type="button"
              onClick={handleResendVerification}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500 text-slate-950"
            >
              Resend Email
            </RippleButton>
            <RippleButton
              type="button"
              onClick={handleRefreshVerification}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-amber-400/40 text-amber-200"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </RippleButton>
          </div>
        </div>
      )}

      {urontopayResult && (
        <div
          className={`mb-6 p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            urontopayResult.status === 'successful'
              ? 'bg-emerald-500/15 border-emerald-500/40'
              : urontopayResult.status === 'pending'
                ? 'bg-amber-500/15 border-amber-500/40'
                : 'bg-rose-500/15 border-rose-500/40'
          }`}
        >
          <div className="flex items-start gap-3">
            {urontopayResult.status === 'successful' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            ) : urontopayResult.status === 'pending' ? (
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="text-sm font-bold capitalize" style={{ color: 'var(--text-primary)' }}>
                {lang === 'bn' ? 'পেমেন্ট স্ট্যাটাস' : 'Payment'} {urontopayResult.status} · {urontopayResult.referenceId}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Deposit Amount: <span className="font-mono-tabular font-semibold">{settings.currencySymbol}{urontopayResult.amount.toFixed(2)}</span>
                {' · '}
                Payment Status: <strong className="capitalize">{urontopayResult.status}</strong>
                {urontopayResult.status === 'successful' && (
                  <>
                    {' · '}
                    Wallet Credit: <span className="font-mono-tabular font-semibold text-emerald-400">{settings.currencySymbol}{urontopayResult.amount.toFixed(2)}</span>
                  </>
                )}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {urontopayResult.message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {urontopayResult.status === 'pending' && (
              <RippleButton
                type="button"
                loading={verifyingRef === urontopayResult.referenceId}
                onClick={() => void handleReVerifyGatewayTx(urontopayResult.referenceId)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500 text-slate-950"
              >
                Re-verify Now
              </RippleButton>
            )}
            {onDismissUrontopayResult && (
              <button
                type="button"
                onClick={onDismissUrontopayResult}
                className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar & Mobile Tabs */}
        <aside className="lg:col-span-3 glass-panel glass-glow-border rounded-2xl p-3 space-y-1">
          <div className="px-3 py-3 border-b mb-2 flex items-center gap-3" style={{ borderColor: 'var(--border-hairline)' }}>
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-11 h-11 rounded-2xl object-cover border border-[var(--border-strong)] shrink-0 shadow"
              />
            ) : (
              <span className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center text-base font-bold text-[var(--accent-primary)] shrink-0">
                {user.displayName?.slice(0, 1).toUpperCase() || 'M'}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {user.displayName}
              </p>
              <p className="text-[11px] font-mono-tabular truncate" style={{ color: 'var(--text-muted)' }}>
                {user.accountId} · {user.isAdmin ? t('roleAdmin') : user.role === 'moderator' ? t('roleModerator') : t('roleMember')}
              </p>
            </div>
          </div>

          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {sidebarItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[40px] cursor-pointer"
                  style={{
                    background: active
                      ? 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))'
                      : 'transparent',
                    color: active ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                  }}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={toggleLang}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[40px] cursor-pointer hover:bg-white/5"
              style={{ color: 'var(--accent-secondary)' }}
            >
              <Languages className="w-4 h-4" />
              {lang === 'en' ? 'বাংলা ভাষা (BN)' : 'English Language'}
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 text-rose-400 hover:bg-rose-500/10 transition-colors min-h-[40px] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t('signOut')}
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="lg:col-span-9 space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Gmail Profile Greeting Hero */}
              <div className="glass-panel glass-glow-border rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="flex items-center gap-4 min-w-0">
                  {user.photoURL && !avatarFailed ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[var(--accent-primary)] shadow-lg shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[var(--accent-primary)] to-[var(--accent-secondary)] flex items-center justify-center text-2xl font-bold text-white shadow-lg shrink-0">
                      {user.displayName?.slice(0, 1).toUpperCase() || 'M'}
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-secondary)' }}>
                      {t('myProfileTitle')}
                    </p>
                    <h1 className="font-display text-2xl font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {t('welcomeBack')}, {user.displayName}!
                    </h1>
                    <p className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                      {user.email} · {t('memberId')}: <span className="font-mono-tabular font-semibold">{user.accountId}</span>
                    </p>
                    <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                      Referral: {user.referralCode} · {user.emailVerified ? t('emailVerified') : t('emailUnverified')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {appRelease?.enabled !== false && (
                    <RippleButton
                      type="button"
                      onClick={onOpenInstallModal}
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold border whitespace-nowrap min-h-[42px]"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Smartphone className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                      {t('installApp')}
                    </RippleButton>
                  )}
                  <RippleButton
                    type="button"
                    onClick={() => onTabChange('deposit')}
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap min-h-[42px]"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      color: 'var(--accent-foreground)',
                    }}
                  >
                    {t('deposit')}
                  </RippleButton>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('walletBalance')}</p>
                  <p className="text-xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                    {settings.currencySymbol}
                    {wallet.balance.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('totalDeposited')}</p>
                  <p className="text-xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                    {settings.currencySymbol}
                    {wallet.totalDeposited.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('depositBonuses')}</p>
                  <p className="text-xl font-bold font-mono-tabular text-amber-400">
                    {settings.currencySymbol}
                    {totalBonusEarned.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('referralIncome')}</p>
                  <p className="text-xl font-bold font-mono-tabular text-emerald-400">
                    {settings.currencySymbol}
                    {wallet.totalReferralEarned.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {t('myPurchases')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onTabChange('purchases')}
                    className="text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    {lang === 'bn' ? 'সব দেখুন' : 'View All'}
                  </button>
                </div>
                {purchases.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn'
                      ? 'এখনও কোনো প্রোডাক্ট কেনা হয়নি।'
                      : 'No purchases yet. Explore the marketplace to unlock APKs, prompts, or templates.'}
                  </p>
                ) : (
                  <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {purchases.slice(0, 4).map((p) => (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {p.product_title}
                          </p>
                          <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                            {p.order_code} · {p.unlock_method.replace('_', ' ')}
                          </p>
                        </div>
                        <RippleButton
                          type="button"
                          onClick={() => {
                            onTabChange('purchases');
                            void handleTogglePurchaseDeliverable(p);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border shrink-0"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        >
                          Access
                        </RippleButton>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'wallet' && (
            <div className="space-y-6">
              <div className="glass-panel glass-glow-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    {t('walletBalance')}
                  </p>
                  <p className="text-3xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                    {settings.currencySymbol}
                    {wallet.balance.toFixed(2)}
                  </p>
                  <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {t('totalSpent')}: {settings.currencySymbol}{wallet.totalSpent.toFixed(2)} · {t('totalDeposited')}: {settings.currencySymbol}{wallet.totalDeposited.toFixed(2)} · {t('depositBonuses')}: {settings.currencySymbol}{totalBonusEarned.toFixed(2)}
                  </p>
                </div>
                <RippleButton
                  type="button"
                  onClick={() => onTabChange('deposit')}
                  className="px-5 py-3 rounded-xl text-xs font-semibold min-h-[42px]"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {t('deposit')}
                </RippleButton>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('totalDeposited')}</p>
                  <p className="text-lg font-bold font-mono-tabular text-emerald-400">
                    {settings.currencySymbol}{wallet.totalDeposited.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('depositBonuses')}</p>
                  <p className="text-lg font-bold font-mono-tabular text-amber-400">
                    {settings.currencySymbol}{totalBonusEarned.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('totalSpent')}</p>
                  <p className="text-lg font-bold font-mono-tabular text-rose-400">
                    {settings.currencySymbol}{wallet.totalSpent.toFixed(2)}
                  </p>
                </div>
                <div className="glass-panel rounded-2xl p-4 space-y-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('referralIncome')}</p>
                  <p className="text-lg font-bold font-mono-tabular" style={{ color: 'var(--accent-secondary)' }}>
                    {settings.currencySymbol}{wallet.totalReferralEarned.toFixed(2)}
                  </p>
                </div>
              </div>

              {referralSettings?.withdrawalEnabled && (
                <form onSubmit={handleSubmitWithdrawal} className="glass-panel rounded-2xl p-6 space-y-4">
                  <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Request Wallet Withdrawal
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select
                      value={withdrawMethod}
                      onChange={(e) => setWithdrawMethod(e.target.value)}
                      className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                        backgroundColor: 'var(--bg-surface-solid)',
                      }}
                    >
                      <option value="bKash">bKash</option>
                      <option value="Nagad">Nagad</option>
                      <option value="Rocket">Rocket</option>
                    </select>
                    <input
                      type="text"
                      required
                      value={withdrawAccount}
                      onChange={(e) => setWithdrawAccount(e.target.value)}
                      placeholder="Receiver Account Number"
                      className="px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="number"
                      required
                      min={50}
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Amount (min ৳50)"
                      className="px-3 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <RippleButton
                    type="submit"
                    loading={submittingWithdraw}
                    loadingText="Submitting..."
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                  >
                    Submit Withdrawal Request
                  </RippleButton>
                </form>
              )}

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {t('allHistory')}
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder={lang === 'bn' ? 'রেফারেন্স বা বিবরণ খুঁজুন...' : 'Search reference or description...'}
                      className="w-full pl-8 pr-3 py-2 rounded-xl text-xs border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: t('filterAll') },
                      { id: 'deposit', label: t('filterDeposits') },
                      { id: 'deposit_bonus', label: t('filterBonuses') },
                      { id: 'purchase', label: t('filterPurchases') },
                      { id: 'referral', label: t('filterReferrals') },
                      { id: 'withdrawal', label: t('filterWithdrawals') },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer"
                      style={{
                        borderColor: historyFilter === f.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        backgroundColor: historyFilter === f.id ? 'var(--accent-soft)' : 'transparent',
                        color: historyFilter === f.id ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredTransactions.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    {t('noTransactions')}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 pr-4">Type</th>
                          <th className="py-2.5 pr-4">Description</th>
                          <th className="py-2.5 pr-4">Reference</th>
                          <th className="py-2.5 pr-4 text-right">Amount</th>
                          <th className="py-2.5 text-right">Balance After</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {filteredTransactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-3 pr-4 font-mono-tabular whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                              {new Date(tx.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-3 pr-4 capitalize font-medium whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                              {tx.type.replace('_', ' ')}
                            </td>
                            <td className="py-3 pr-4" style={{ color: 'var(--text-secondary)' }}>
                              {tx.description}
                            </td>
                            <td className="py-3 pr-4 font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                              {tx.reference_id}
                            </td>
                            <td
                              className={`py-3 pr-4 text-right font-mono-tabular font-semibold ${
                                tx.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {tx.amount >= 0 ? '+' : ''}
                              {settings.currencySymbol}
                              {tx.amount.toFixed(2)}
                            </td>
                            <td className="py-3 text-right font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                              {settings.currencySymbol}
                              {tx.balance_after.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'deposit' && (
            <div className="space-y-6">
              {/* Active Deposit Bonus Promotional Banner */}
              {depositBonus?.enabled && depositBonus.bonusPercent > 0 && (
                <div
                  className="rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  <div className="flex items-start gap-3">
                    <Sparkles className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
                    <div>
                      <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        {depositBonus.title} (+{depositBonus.bonusPercent}%)
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {t('depositBonusRuleText', {
                          min: depositBonus.minDeposit,
                          percent: depositBonus.bonusPercent,
                        })}
                        {depositBonus.maxBonus > 0 ? ` (Max bonus: ${settings.currencySymbol}${depositBonus.maxBonus})` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 shrink-0">
                    +{depositBonus.bonusPercent}% BONUS
                  </span>
                </div>
              )}

              {/* Deposit Mode Switcher (shown ONLY when admin has BOTH Auto Gateway & Manual Methods active) */}
              {hasAutoGateway && hasManualMethods && (
                <div
                  className="inline-flex p-1 rounded-2xl border gap-1"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                >
                  <button
                    type="button"
                    onClick={() => setDepositModeChoice('auto')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: activeDepositMode === 'auto' ? 'var(--accent-primary)' : 'transparent',
                      color: activeDepositMode === 'auto' ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                    }}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    {configuredAutoGateways.length === 1
                      ? configuredAutoGateways[0].gatewayName
                      : lang === 'bn'
                        ? 'অটো পেমেন্ট গেটওয়ে'
                        : 'Instant Auto Payment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDepositModeChoice('manual')}
                    className="px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
                    style={{
                      backgroundColor: activeDepositMode === 'manual' ? 'var(--accent-primary)' : 'transparent',
                      color: activeDepositMode === 'manual' ? 'var(--accent-foreground)' : 'var(--text-secondary)',
                    }}
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    {lang === 'bn' ? 'ম্যানুয়াল পেমেন্ট' : 'Manual Transfer'}
                  </button>
                </div>
              )}

              {/* Automated Gateway Checkout Box (only shown when admin has configured & enabled a gateway) */}
              {activeDepositMode === 'auto' && selectedGateway && (
                <div className="glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                        <CreditCard className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                        {selectedGateway.gatewayName}
                      </h2>
                      <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                        {selectedGateway.instructions ||
                          (lang === 'bn'
                            ? 'স্বয়ংক্রিয় ভেরিফিকেশনসহ দ্রুত ওয়ালেট ডিপোজিট।'
                            : 'Instant BDT wallet deposit with automatic server-side verification.')}
                      </p>
                    </div>
                    <div className="text-xs font-mono-tabular shrink-0">
                      <span className="font-semibold text-emerald-400">
                        Active · {(selectedGateway.mode || 'live').toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {configuredAutoGateways.length > 1 && (
                    <div className="space-y-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {t('selectGateway')}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {configuredAutoGateways.map((gw) => (
                          <button
                            key={gw.id}
                            type="button"
                            onClick={() => setSelectedGatewayId(gw.id)}
                            className="p-3 rounded-xl border text-left transition cursor-pointer"
                            style={{
                              borderColor: selectedGateway.id === gw.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                              backgroundColor: selectedGateway.id === gw.id ? 'var(--accent-soft)' : 'transparent',
                            }}
                          >
                            <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                              {gw.gatewayName}
                            </p>
                            <p className="text-[11px] font-mono-tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              {settings.currencySymbol}{gw.minDeposit} – {settings.currencySymbol}{gw.maxDeposit}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleUrontopayCreate} className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {[50, 100, 250, 500, 1000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setUrontoAmount(String(preset))}
                          className="px-3.5 py-2 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors cursor-pointer"
                          style={{
                            borderColor:
                              Number(urontoAmount) === preset
                                ? 'var(--accent-primary)'
                                : 'var(--border-hairline)',
                            backgroundColor:
                              Number(urontoAmount) === preset
                                ? 'var(--accent-soft)'
                                : 'transparent',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {settings.currencySymbol}
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {t('depositAmountLabel')} — Min{' '}
                          {settings.currencySymbol}{selectedGateway.minDeposit} / Max{' '}
                          {settings.currencySymbol}{selectedGateway.maxDeposit}
                        </span>
                        <input
                          type="number"
                          required
                          min={selectedGateway.minDeposit}
                          max={selectedGateway.maxDeposit}
                          step="0.01"
                          value={urontoAmount}
                          onChange={(e) => setUrontoAmount(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl text-base border bg-transparent font-mono-tabular font-bold min-h-[48px]"
                          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                        />
                      </label>

                      <div
                        className="p-3.5 rounded-xl border space-y-1.5 text-xs"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                      >
                        <div className="flex justify-between">
                          <span style={{ color: 'var(--text-muted)' }}>{t('depositAmountLabel')}:</span>
                          <span className="font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {settings.currencySymbol}{Number(urontoAmount || 0).toFixed(2)}
                          </span>
                        </div>
                        {previewBonus > 0 && (
                          <div className="flex justify-between text-amber-400 font-semibold">
                            <span>{t('estimatedBonus')} (+{depositBonus?.bonusPercent}%):</span>
                            <span className="font-mono-tabular">
                              +{settings.currencySymbol}{previewBonus.toFixed(2)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                          <span style={{ color: 'var(--text-muted)' }}>{t('totalWalletCredit')}:</span>
                          <span className="font-mono-tabular font-bold text-emerald-400">
                            {settings.currencySymbol}{(Number(urontoAmount || 0) + previewBonus).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <RippleButton
                      type="submit"
                      loading={creatingUronto}
                      loadingText={lang === 'bn' ? 'চেকআউট তৈরি হচ্ছে...' : 'Creating Checkout Session...'}
                      className="w-full sm:w-auto px-6 py-3.5 rounded-xl text-xs font-semibold min-h-[46px] disabled:opacity-50"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                        color: 'var(--accent-foreground)',
                      }}
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {t('continueToPayment')}
                    </RippleButton>
                  </form>
                </div>
              )}

              {/* Manual Deposit Form (shown automatically when no auto gateway is configured, OR when user selects Manual) */}
              {activeDepositMode === 'manual' && (
                <div className="glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {lang === 'bn' ? 'ম্যানুয়াল ডিপোজিট ভেরিফিকেশন' : 'Manual Deposit Verification'}
                    </h2>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'নিচের যেকোনো পেমেন্ট মাধ্যমে টাকা পাঠিয়ে Transaction ID সাবমিট করুন।'
                        : 'Select a payment method below, send funds, and submit your Transaction ID.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {activePaymentMethods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMethodId(m.id)}
                        className="p-4 rounded-xl border text-left transition-colors cursor-pointer"
                        style={{
                          borderColor:
                            selectedMethod?.id === m.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                          backgroundColor:
                            selectedMethod?.id === m.id ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {m.name}
                        </p>
                        <p className="text-xs font-mono-tabular mt-1" style={{ color: 'var(--text-muted)' }}>
                          Min {settings.currencySymbol}{m.minDeposit} · Max {settings.currencySymbol}{m.maxDeposit}
                        </p>
                      </button>
                    ))}
                  </div>

                  {selectedMethod && (
                    <div
                      className="p-4 rounded-xl border space-y-1.5"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {selectedMethod.name} {lang === 'bn' ? 'নির্দেশনা' : 'Payment Instructions'}
                        {selectedMethod.merchantNumber ? ` · ${selectedMethod.merchantNumber}` : ''}
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {selectedMethod.instructions}
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleSubmitDeposit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'পরিমাণ' : 'Amount'} ({settings.currencySymbol} BDT)
                      </span>
                      <input
                        type="number"
                        required
                        min={selectedMethod?.minDeposit || 1}
                        max={selectedMethod?.maxDeposit || 100000}
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular min-h-[44px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Transaction ID (TrxID)
                      </span>
                      <input
                        type="text"
                        required
                        value={depositTxId}
                        onChange={(e) => setDepositTxId(e.target.value.toUpperCase())}
                        placeholder="e.g. TRX849201AX"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular min-h-[44px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'প্রেরকের নম্বর' : 'Sender Number'}
                      </span>
                      <input
                        type="text"
                        required
                        value={depositSender}
                        onChange={(e) => setDepositSender(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular min-h-[44px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {lang === 'bn' ? 'রেফারেন্স নোট (ঐচ্ছিক)' : 'Optional Reference Note'}
                      </span>
                      <input
                        type="text"
                        value={depositNote}
                        onChange={(e) => setDepositNote(e.target.value)}
                        placeholder={lang === 'bn' ? 'ঐচ্ছিক নোট' : 'Optional reference'}
                        className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                      />
                    </label>

                    <div className="sm:col-span-2">
                      <RippleButton
                        type="submit"
                        loading={submittingDeposit}
                        loadingText={lang === 'bn' ? 'সাবমিট হচ্ছে...' : 'Submitting Verification...'}
                        className="px-6 py-3 rounded-xl text-xs font-semibold min-h-[44px]"
                        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                      >
                        {lang === 'bn' ? 'ম্যানুয়াল ডিপোজিট সাবমিট করুন' : 'Submit Manual Deposit'}
                      </RippleButton>
                    </div>
                  </form>
                </div>
              )}

              {/* No payment methods configured anywhere */}
              {activeDepositMode === 'none' && (
                <div className="glass-panel rounded-2xl p-8 text-center space-y-2">
                  <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn'
                      ? 'এই মুহূর্তে কোনো পেমেন্ট মাধ্যম সক্রিয় নেই'
                      : 'No payment methods are currently enabled'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn'
                      ? 'অ্যাডমিন প্যানেল থেকে অটো গেটওয়ে অথবা ম্যানুয়াল পেমেন্ট মাধ্যম যুক্ত করলে এখানে প্রদর্শিত হবে।'
                      : 'Once the administrator enables an automated gateway or manual payment method, it will appear here.'}
                  </p>
                </div>
              )}

              {/* Automated Gateway Deposits Table (shown only when auto gateway is active or user has gateway tx history) */}
              {(hasAutoGateway || gatewayTransactions.length > 0) && (
                <div className="glass-panel rounded-2xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'bn' ? 'অনলাইন গেটওয়ে ডিপোজিট ইতিহাস' : 'Online Gateway Deposits'}
                  </h3>
                  {gatewayTransactions.length === 0 ? (
                    <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      {lang === 'bn'
                        ? 'এখনো কোনো অনলাইন গেটওয়ে লেনদেন শুরু হয়নি।'
                        : 'No online checkout transactions initiated yet.'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                            <th className="py-2 pr-4">Reference ID</th>
                            <th className="py-2 pr-4">Gateway</th>
                            <th className="py-2 pr-4">TrxID</th>
                            <th className="py-2 pr-4">Verification</th>
                            <th className="py-2 pr-4 text-right">Amount</th>
                            <th className="py-2 pr-4 text-right">Status</th>
                            <th className="py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                          {gatewayTransactions.map((g) => (
                            <tr key={g.id}>
                              <td className="py-3 pr-4 font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                                {g.reference_id}
                              </td>
                              <td className="py-3 pr-4 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                {g.gateway === 'Urontopay' ? (selectedGateway?.gatewayName || 'Instant Auto Pay') : (g.gateway || 'Auto Pay')}
                              </td>
                              <td className="py-3 pr-4 font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>
                                {g.transaction_id || 'Awaiting return'}
                              </td>
                              <td className="py-3 pr-4 capitalize" style={{ color: 'var(--text-muted)' }}>
                                {g.verification_status}
                              </td>
                              <td className="py-3 pr-4 text-right font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {settings.currencySymbol}{g.amount.toFixed(2)}
                              </td>
                              <td className="py-3 pr-4 text-right capitalize font-semibold">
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
                              <td className="py-3 text-right">
                                {g.status === 'pending' && (
                                  <RippleButton
                                    type="button"
                                    loading={verifyingRef === g.reference_id}
                                    onClick={() => void handleReVerifyGatewayTx(g.reference_id, g.transaction_id)}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border"
                                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                                  >
                                    Verify
                                  </RippleButton>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Manual Deposit History */}
              {deposits.length > 0 && (
                <div className="glass-panel rounded-2xl p-6 space-y-4">
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Manual Deposit Submissions
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                          <th className="py-2 pr-4">Method</th>
                          <th className="py-2 pr-4">TrxID</th>
                          <th className="py-2 pr-4">Sender</th>
                          <th className="py-2 pr-4 text-right">Amount</th>
                          <th className="py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {deposits.map((dep) => (
                          <tr key={dep.id}>
                            <td className="py-3 pr-4" style={{ color: 'var(--text-primary)' }}>{dep.method_name}</td>
                            <td className="py-3 pr-4 font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>{dep.transaction_id}</td>
                            <td className="py-3 pr-4 font-mono-tabular" style={{ color: 'var(--text-muted)' }}>{dep.sender_number || '-'}</td>
                            <td className="py-3 pr-4 text-right font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {settings.currencySymbol}{dep.amount.toFixed(2)}
                            </td>
                            <td className="py-3 text-right capitalize font-semibold">
                              <span
                                className={
                                  dep.status === 'approved'
                                    ? 'text-emerald-400'
                                    : dep.status === 'rejected'
                                      ? 'text-rose-400'
                                      : 'text-amber-400'
                                }
                              >
                                {dep.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {(activeTab === 'purchases' || activeTab === 'downloads') && (
            <div className="glass-panel glass-glow-border rounded-2xl p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                    {activeTab === 'downloads' ? 'My Downloads' : 'My Purchases & Instant Delivery'}
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Permanent access to every digital product you purchased or unlocked via rewarded ads.
                  </p>
                </div>
                <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                  {displayedPurchases.length} {displayedPurchases.length === 1 ? 'item' : 'items'}
                </span>
              </div>

              {displayedPurchases.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  You have not purchased or unlocked any digital products yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {displayedPurchases.map((pur) => {
                    const matchedProduct = products.find((p) => p.id === pur.product_id);
                    const thumb = pur.thumbnail_url || matchedProduct?.thumbnailUrl || '';
                    const projName = pur.project_name || matchedProduct?.projectName || 'DEVELOPER MAHIR';
                    const isOpen = openedPurchaseId === pur.id;
                    const cachedAccess = openedAccessMap[pur.product_id];

                    return (
                      <div
                        key={pur.id}
                        className="rounded-2xl border p-4 space-y-4"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-20 h-16 rounded-xl overflow-hidden shrink-0 border" style={{ borderColor: 'var(--border-hairline)' }}>
                              <ResilientImage
                                src={thumb}
                                alt={pur.product_title}
                                fallbackLabel={pur.product_title}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="space-y-1 min-w-0">
                              <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                {pur.product_title}
                              </p>
                              <p className="text-xs font-medium truncate" style={{ color: 'var(--accent-secondary)' }}>
                                {projName} · {pur.product_type.replace('_', ' ')}
                              </p>
                              <p className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                                ID: {pur.order_code} · Price: {settings.currencySymbol}{pur.amount_paid.toFixed(2)} · {pur.created_at.slice(0, 10)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {matchedProduct && (
                              <RippleButton
                                type="button"
                                onClick={() => onViewProduct(matchedProduct)}
                                className="px-3 py-2 rounded-xl text-xs font-semibold border min-h-[38px]"
                                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View Details
                              </RippleButton>
                            )}

                            <RippleButton
                              type="button"
                              onClick={() => void handleTogglePurchaseDeliverable(pur)}
                              className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px]"
                              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }}
                            >
                              {isOpen ? 'Hide Deliverable' : 'Open Deliverable'}
                            </RippleButton>

                            {pur.product_type === 'ai_prompt' || pur.product_type === 'website_prompt' ? (
                              <RippleButton
                                type="button"
                                onClick={() => void handleDirectCopyPrompt(pur)}
                                className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px]"
                                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                              >
                                <Copy className="w-3.5 h-3.5" />
                                Copy Prompt
                              </RippleButton>
                            ) : (
                              <RippleButton
                                type="button"
                                loading={downloadingProductId === pur.product_id}
                                onClick={() => void handleDirectDownload(pur)}
                                className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] bg-emerald-600 text-white"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Download
                              </RippleButton>
                            )}
                          </div>
                        </div>

                        {isOpen && (
                          <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border-hairline)' }}>
                            {loadingAccessFor === pur.product_id && !cachedAccess ? (
                              <div className="h-20 rounded-xl skeleton-box" />
                            ) : cachedAccess ? (
                              <>
                                {cachedAccess.licenseKey && (
                                  <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-secondary)' }}>
                                    License Key: <strong>{cachedAccess.licenseKey}</strong>
                                  </p>
                                )}
                                {cachedAccess.promptContent && (
                                  <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                      <span className="text-xs font-semibold">Prompt Content</span>
                                      <RippleButton
                                        type="button"
                                        onClick={async () => {
                                          await navigator.clipboard.writeText(cachedAccess.promptContent || '');
                                          pushToast('Prompt copied', 'success');
                                        }}
                                        className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }}
                                      >
                                        <Copy className="w-3.5 h-3.5" />
                                        Copy Prompt
                                      </RippleButton>
                                    </div>
                                    <pre
                                      className="p-3 rounded-xl text-xs font-mono-tabular whitespace-pre-wrap border max-h-56 overflow-y-auto"
                                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                                    >
                                      {cachedAccess.promptContent}
                                    </pre>
                                  </div>
                                )}
                                {cachedAccess.hasFile && (
                                  <RippleButton
                                    type="button"
                                    onClick={() =>
                                      downloadProtectedFile(pur.product_id, cachedAccess.fileName || 'download.zip')
                                    }
                                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white"
                                  >
                                    <Download className="w-4 h-4" />
                                    Download {cachedAccess.fileName} ({cachedAccess.fileSize})
                                  </RippleButton>
                                )}
                              </>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'referrals' && (
            <div className="space-y-6">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      Referral & Partner Earnings
                    </h2>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                      Earn{' '}
                      <span className="font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {settings.currencySymbol}{referralSettings?.rewardAmount ?? 5}
                      </span>{' '}
                      whenever an invited user makes a qualifying purchase of at least{' '}
                      <span className="font-mono-tabular">
                        {settings.currencySymbol}{referralSettings?.minQualifyingPurchase ?? 10}
                      </span>.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Your Official Referral Link
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={referralUrl}
                      className="flex-1 px-3.5 py-2.5 rounded-xl text-xs font-mono-tabular border bg-transparent"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                    <RippleButton
                      type="button"
                      onClick={() => handleCopyReferral(previewRefUrl)}
                      success={copiedRef}
                      successText="Copied Link"
                      className="px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px]"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                    >
                      {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      Copy Referral Link
                    </RippleButton>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div className="p-3.5 rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Referrals</p>
                    <p className="text-lg font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                      {referrals.length}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Approved</p>
                    <p className="text-lg font-bold font-mono-tabular text-emerald-400">
                      {referrals.filter((r) => r.status === 'approved').length}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Earned</p>
                    <p className="text-lg font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                      {settings.currencySymbol}{wallet.totalReferralEarned.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Referral History
                </h3>
                {referrals.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    No referred members yet. Share your link to start earning wallet credits.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
                          <th className="py-2 pr-4">Invited User</th>
                          <th className="py-2 pr-4">Status</th>
                          <th className="py-2 text-right">Reward</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {referrals.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3 pr-4" style={{ color: 'var(--text-primary)' }}>
                              {r.referred_name || r.referred_email || r.referred_uid}
                            </td>
                            <td className="py-3 pr-4 capitalize font-semibold">
                              <span
                                className={
                                  r.status === 'approved'
                                    ? 'text-emerald-400'
                                    : r.status === 'rejected'
                                      ? 'text-rose-400'
                                      : 'text-amber-400'
                                }
                              >
                                {r.status}
                              </span>
                            </td>
                            <td className="py-3 text-right font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {settings.currencySymbol}{Number(r.reward_amount).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'rewards' && (
            <div className="glass-panel rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  Rewarded Ad Unlock Center
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                  Unlock eligible products by completing verified rewarded ad views{' '}
                  {activeRewardedCampaign ? `(${activeRewardedCampaign.providerName} active)` : '(no active campaign)'}.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {adEligibleProducts.map((prod) => {
                  const prog = adProgress.find((a) => a.product_id === prod.id);
                  const completed = prog?.views_completed ?? 0;
                  const req = Math.max(1, prod.requiredAdViews || 3);
                  const unlocked = prog?.unlocked === 1 || purchases.some((p) => p.product_id === prod.id);
                  return (
                    <div
                      key={prod.id}
                      className="rounded-2xl border p-4 space-y-3"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {prod.title}
                          </p>
                          <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                            Direct Price: {settings.currencySymbol}{prod.discountPrice || prod.regularPrice} · Progress: {completed}/{req}
                          </p>
                        </div>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden bg-black/20">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.min(100, (completed / req) * 100)}%`,
                            background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                          }}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <RippleButton
                          type="button"
                          onClick={() => onViewProduct(prod)}
                          className="flex-1 py-2 rounded-xl text-xs font-semibold"
                          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                        >
                          {unlocked ? <ShoppingBag className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                          {unlocked ? 'Open Product' : 'Watch Rewarded Ad'}
                        </RippleButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Notifications & Announcements
              </h2>
              {notifications.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  You are all caught up.
                </p>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {notifications.map((n) => (
                    <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {n.title} {!n.isRead && <span className="text-xs text-sky-400">· New</span>}
                        </p>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {n.message}
                        </p>
                      </div>
                      {!n.isRead && n.userId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="text-xs font-semibold shrink-0 cursor-pointer"
                          style={{ color: 'var(--accent-secondary)' }}
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'support' && (
            <div className="space-y-6">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      Customer Support
                    </h2>
                    <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                      Contact {settings.supportEmail} or open a tracked ticket below.
                    </p>
                  </div>
                  {settings.supportTelegram && (
                    <a
                      href={settings.supportTelegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-interactive px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                    >
                      Telegram Support
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <form onSubmit={handleSendTicket} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Subject (e.g. Deposit verification inquiry)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <textarea
                    required
                    rows={3}
                    value={ticketMsg}
                    onChange={(e) => setTicketMsg(e.target.value)}
                    placeholder="Describe your issue or order reference..."
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                  />
                  <RippleButton
                    type="submit"
                    loading={sendingTicket}
                    loadingText="Sending..."
                    className="px-5 py-2.5 rounded-xl text-xs font-semibold min-h-[42px]"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                  >
                    Submit Ticket
                  </RippleButton>
                </form>
              </div>

              {tickets.length > 0 && (
                <div className="glass-panel rounded-2xl p-6 space-y-3">
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Your Tickets
                  </h3>
                  {tickets.map((t) => (
                    <div key={t.id} className="p-4 rounded-xl border space-y-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{t.subject}</span>
                        <span className="capitalize" style={{ color: 'var(--accent-secondary)' }}>{t.status}</span>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{t.message}</p>
                      {t.admin_reply && (
                        <p className="text-xs pt-2 border-t text-emerald-400" style={{ borderColor: 'var(--border-hairline)' }}>
                          Admin Reply: {t.admin_reply}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="glass-panel rounded-2xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-4">
                  {user.photoURL && !avatarFailed ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="w-16 h-16 rounded-2xl object-cover border-2 border-[var(--accent-primary)] shadow"
                    />
                  ) : (
                    <span className="w-16 h-16 rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center text-xl font-bold text-[var(--accent-primary)]">
                      {user.displayName?.slice(0, 1).toUpperCase() || 'M'}
                    </span>
                  )}
                  <div>
                    <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {user.displayName}
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {user.email} · {user.accountId}
                    </p>
                  </div>
                </div>

                {/* 1-Click Language Switch */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{
                      borderColor: lang === 'en' ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      backgroundColor: lang === 'en' ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('bn')}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                    style={{
                      borderColor: lang === 'bn' ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      backgroundColor: lang === 'bn' ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    বাংলা (Bangla)
                  </button>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-5 max-w-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Display Name
                    </span>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Profile Photo URL (Gmail photo synced automatically)
                    </span>
                    <input
                      type="url"
                      value={editPhoto}
                      onChange={(e) => setEditPhoto(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
                      style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                    />
                  </label>
                </div>

                <div className="space-y-2.5 pt-2">
                  <span className="text-xs font-semibold inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <Palette className="w-3.5 h-3.5" />
                    {t('themeGalleryTitle')} (8 Studio Themes)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {THEME_PRESETS.map((preset) => (
                      <RippleButton
                        key={preset.id}
                        type="button"
                        onClick={() => onChangeTheme(preset.id)}
                        className="px-3 py-2.5 rounded-xl text-xs font-semibold border justify-between"
                        style={{
                          borderColor:
                            theme === preset.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                          backgroundColor:
                            theme === preset.id ? 'var(--accent-soft)' : 'transparent',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span className={`w-3 h-3 rounded-full bg-gradient-to-br ${preset.swatch} shrink-0`} />
                          <span className="truncate">{lang === 'bn' ? preset.nameBn : preset.nameEn}</span>
                        </span>
                      </RippleButton>
                    ))}
                  </div>
                </div>

                <RippleButton
                  type="submit"
                  loading={savingProfile}
                  loadingText="Saving..."
                  className="px-6 py-3 rounded-xl text-xs font-semibold min-h-[44px]"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  Save Profile Settings
                </RippleButton>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
