import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  PlayCircle,
  ShoppingBag,
  Star,
  Wallet,
} from 'lucide-react';
import type {
  AdCampaign,
  AdProgressRecord,
  Product,
  ProductAccessPayload,
  Review,
  UserProfile,
} from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { loadProductReviews, submitProductReview } from '../lib/firestoreService';
import { pickLangText } from '../lib/localize';
import { ResilientImage } from './ResilientImage';
import { RippleButton } from './RippleButton';
import { useToast } from './Toast';

interface ProductDetailPageProps {
  product: Product;
  currencySymbol: string;
  user: UserProfile | null;
  walletBalance: number;
  isOwned: boolean;
  adCampaigns: AdCampaign[];
  adProgress?: AdProgressRecord;
  buying: boolean;
  onBack: () => void;
  onBuyNow: (product: Product) => Promise<void>;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onRefreshDashboard: () => Promise<void>;
}

export function ProductDetailPage({
  product,
  currencySymbol,
  user,
  walletBalance,
  isOwned,
  adCampaigns,
  adProgress,
  buying,
  onBack,
  onBuyNow,
  onOpenAuth,
  onOpenDeposit,
  onRefreshDashboard,
}: ProductDetailPageProps) {
  const { pushToast } = useToast();
  const { lang } = useLanguage();
  const displayTitle = pickLangText(lang, product.title, product.titleBn);
  const displayShortDesc = pickLangText(lang, product.shortDescription, product.shortDescriptionBn);
  const displayDescription = pickLangText(lang, product.description, product.descriptionBn);
  const displayCompatibility = pickLangText(
    lang,
    product.compatibility || 'Universal',
    product.compatibilityBn
  );
  const displayInstructions = pickLangText(lang, product.instructions, product.instructionsBn);

  const images = useMemo(() => {
    const sectionImgs = (product.descriptionSections || []).flatMap((s) => s.images || []);
    const arr = [
      product.thumbnailUrl,
      product.bannerImageUrl || '',
      ...(product.galleryImages || []),
      ...sectionImgs,
    ].filter(Boolean);
    return Array.from(new Set(arr));
  }, [product]);

  const sortedSections = useMemo(
    () =>
      [...(product.descriptionSections || [])].sort(
        (a, b) => Number(a.order || 0) - Number(b.order || 0)
      ),
    [product.descriptionSections]
  );

  const [selectedImage, setSelectedImage] = useState(images[0] || '');
  const [openSectionId, setOpenSectionId] = useState<string | null>(
    sortedSections[0]?.id || null
  );
  const [accessPayload, setAccessPayload] = useState<ProductAccessPayload | null>(null);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Reviews
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Rewarded ad modal state
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adSessionToken, setAdSessionToken] = useState<string | null>(null);
  const [adCountdown, setAdCountdown] = useState(0);
  const [adProviderLabel, setAdProviderLabel] = useState('');
  const [completingAd, setCompletingAd] = useState(false);

  useEffect(() => {
    setSelectedImage(images[0] || '');
    setOpenSectionId(sortedSections[0]?.id || null);
  }, [images, sortedSections]);

  useEffect(() => {
    void loadProductReviews(product.id).then(setReviews);
  }, [product.id]);

  useEffect(() => {
    if (!isOwned || !user) {
      setAccessPayload(null);
      return;
    }
    setLoadingAccess(true);
    apiRequest<ProductAccessPayload>(`/api/products/${encodeURIComponent(product.id)}/access`)
      .then(setAccessPayload)
      .catch(() => setAccessPayload(null))
      .finally(() => setLoadingAccess(false));
  }, [isOwned, user, product.id]);

  useEffect(() => {
    if (!adModalOpen || adCountdown <= 0) return;
    const timer = window.setTimeout(() => setAdCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [adModalOpen, adCountdown]);

  const rewardedCampaign = useMemo(() => {
    return adCampaigns.find(
      (c) =>
        c.isActive &&
        c.supportsRewarded &&
        c.adFormat === 'rewarded' &&
        (c.eligibleProductIds.length === 0 || c.eligibleProductIds.includes(product.id))
    );
  }, [adCampaigns, product.id]);

  const effectivePrice = product.isFree
    ? 0
    : product.discountPrice > 0 && product.discountPrice < product.regularPrice
      ? product.discountPrice
      : product.regularPrice;

  const hasDiscount =
    !product.isFree && product.discountPrice > 0 && product.discountPrice < product.regularPrice;

  const currentViews = adProgress?.views_completed ?? 0;
  const requiredViews = Math.max(1, product.requiredAdViews || 3);

  async function handleStartRewardedAd() {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!rewardedCampaign) {
      pushToast('No rewarded ad campaign active', 'error', 'Rewarded ad provider is currently disabled.');
      return;
    }
    try {
      const res = await apiRequest<{ sessionToken: string; minDurationSec: number }>(
        '/api/ads/start-session',
        {
          method: 'POST',
          body: JSON.stringify({
            campaignId: rewardedCampaign.id,
            productId: product.id,
            providerName: rewardedCampaign.providerName,
            supportsRewarded: rewardedCampaign.supportsRewarded,
            adFormat: rewardedCampaign.adFormat,
            dailyUserLimit: rewardedCampaign.dailyUserLimit,
            startDate: rewardedCampaign.startDate,
            endDate: rewardedCampaign.endDate,
          }),
        }
      );
      setAdSessionToken(res.sessionToken);
      setAdCountdown(res.minDurationSec);
      setAdProviderLabel(`${rewardedCampaign.providerName} · ${rewardedCampaign.adUnitId || 'Rewarded'}`);
      setAdModalOpen(true);
    } catch (err) {
      pushToast('Unable to start rewarded ad', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  async function handleCompleteRewardedAd() {
    if (!adSessionToken) return;
    setCompletingAd(true);
    try {
      const res = await apiRequest<{
        viewsCompleted: number;
        requiredViews: number;
        unlocked: boolean;
        orderCode: string | null;
      }>('/api/ads/complete-session', {
        method: 'POST',
        body: JSON.stringify({ sessionToken: adSessionToken }),
      });
      setAdModalOpen(false);
      setAdSessionToken(null);
      await onRefreshDashboard();
      if (res.unlocked) {
        pushToast(
          lang === 'bn' ? 'প্রোডাক্ট আনলক হয়েছে' : 'Product Unlocked',
          'success',
          lang === 'bn'
            ? `${displayTitle} আপনার পারচেজ লাইব্রেরিতে যুক্ত হয়েছে।`
            : `${displayTitle} is ready in My Purchases.`
        );
      } else {
        pushToast(
          lang === 'bn' ? 'ভিউ ভেরিফাইড হয়েছে' : 'Rewarded View Verified',
          'success',
          `Progress updated: ${res.viewsCompleted}/${res.requiredViews} views completed.`
        );
      }
    } catch (err) {
      pushToast('Verification failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCompletingAd(false);
    }
  }

  async function handleDownloadFile() {
    setDownloading(true);
    try {
      await downloadProtectedFile(product.id, accessPayload?.fileName || `${product.slug}.zip`);
      pushToast('Download started', 'success');
    } catch (err) {
      pushToast('Download failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloading(false);
    }
  }

  async function handleCopyPrompt() {
    if (!accessPayload?.promptContent) return;
    await navigator.clipboard.writeText(accessPayload.promptContent);
    setCopiedPrompt(true);
    pushToast('Prompt copied to clipboard', 'success');
    window.setTimeout(() => setCopiedPrompt(false), 2000);
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (commentInput.trim().length < 2) return;
    setSubmittingReview(true);
    try {
      const revId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await submitProductReview({
        id: revId,
        productId: product.id,
        userId: user.uid,
        userName: user.displayName,
        rating: ratingInput,
        comment: commentInput.trim(),
      });
      setCommentInput('');
      const refreshed = await loadProductReviews(product.id);
      setReviews(refreshed);
      pushToast('Review published', 'success');
    } catch (err) {
      pushToast(
        'Could not post review',
        'error',
        err instanceof Error ? err.message : 'Ensure your email is verified.'
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
      >
        <ArrowLeft className="w-4 h-4" />
        {lang === 'bn' ? 'মার্কেটপ্লেসে ফিরে যান' : 'Back to Marketplace'}
      </button>

      {product.bannerImageUrl && (
        <div className="glass-panel glass-glow-border rounded-3xl overflow-hidden max-h-[260px] relative">
          <ResilientImage
            src={product.bannerImageUrl}
            alt={`${displayTitle} banner`}
            fallbackLabel={product.projectName || displayTitle}
            className="w-full h-56 sm:h-64 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                {product.projectName || 'DEVELOPER MAHIR'}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                {displayTitle}
              </h2>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Gallery, Specifications & Expandable Accordion Sections */}
        <div className="lg:col-span-7 space-y-6">
          <div className="glass-panel glass-glow-border rounded-3xl overflow-hidden">
            <div className="aspect-[16/10] w-full overflow-hidden">
              <ResilientImage
                src={selectedImage}
                alt={displayTitle}
                fallbackLabel={displayTitle}
                className="w-full h-full object-cover"
              />
            </div>

            {images.length > 1 && (
              <div
                className="p-4 border-t flex items-center gap-3 overflow-x-auto"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}_${idx}`}
                    type="button"
                    onClick={() => setSelectedImage(imgUrl)}
                    className="w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-opacity cursor-pointer"
                    style={{
                      borderColor:
                        selectedImage === imgUrl ? 'var(--accent-primary)' : 'transparent',
                      opacity: selectedImage === imgUrl ? 1 : 0.68,
                    }}
                  >
                    <ResilientImage
                      src={imgUrl}
                      alt={`${product.title} screenshot ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {lang === 'bn' ? 'প্রোডাক্টের বিস্তারিত বিবরণ' : 'Product Overview'}
            </h2>
            <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
              {displayDescription}
            </p>

            {product.demoVideoUrl && (
              <a
                href={product.demoVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold hover:underline"
                style={{ color: 'var(--accent-secondary)' }}
              >
                {lang === 'bn' ? 'ডেমো প্রিভিউ দেখুন' : 'Watch Demo Preview'}
                <ExternalLink className="w-4 h-4" />
              </a>
            )}

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'bn' ? 'ভার্সন' : 'Version'}
                </p>
                <p className="text-sm font-semibold mt-0.5 font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                  {product.version || 'v1.0'}
                </p>
              </div>
              <div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'bn' ? 'প্যাকেজ সাইজ' : 'Package Size'}
                </p>
                <p className="text-sm font-semibold mt-0.5 font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                  {product.fileSize || 'Digital'}
                </p>
              </div>
              <div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'bn' ? 'ফরম্যাট' : 'Format'}
                </p>
                <p className="text-sm font-semibold mt-0.5 capitalize" style={{ color: 'var(--text-primary)' }}>
                  {product.productType.replace('_', ' ')}
                </p>
              </div>
              <div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'bn' ? 'কম্প্যাটিবিলিটি' : 'Compatibility'}
                </p>
                <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {displayCompatibility}
                </p>
              </div>
            </div>

            {displayInstructions && (
              <div className="pt-4 border-t space-y-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {lang === 'bn' ? 'ইনস্টলেশন ও ব্যবহারের নিয়ম' : 'Installation & Usage Notes'}
                </h3>
                <p className="text-xs leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-muted)' }}>
                  {displayInstructions}
                </p>
              </div>
            )}
          </div>

          {/* Expandable Accordion Description Sections */}
          {sortedSections.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {lang === 'bn' ? 'বিস্তারিত সেকশন ও গাইডলাইন' : 'Architecture & Documentation Sections'}
              </h2>
              <div className="space-y-3">
                {sortedSections.map((sec, idx) => {
                  const isOpen = openSectionId === sec.id;
                  const secHeading = pickLangText(lang, sec.heading, sec.headingBn);
                  const secContent = pickLangText(lang, sec.content, sec.contentBn);
                  return (
                    <div
                      key={sec.id}
                      className="glass-panel glass-glow-border rounded-2xl overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenSectionId(isOpen ? null : sec.id)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono-tabular font-bold shrink-0"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            {idx + 1}
                          </span>
                          <span className="text-sm sm:text-base font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {secHeading}
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                          style={{ color: 'var(--text-muted)' }}
                        />
                      </button>

                      {isOpen && (
                        <div
                          className="px-5 pb-5 pt-3 border-t space-y-4"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                            {secContent}
                          </p>

                          {sec.images && sec.images.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {sec.images.map((img, i) => (
                                <button
                                  key={`${sec.id}_img_${i}`}
                                  type="button"
                                  onClick={() => setSelectedImage(img)}
                                  className="aspect-[16/10] rounded-xl overflow-hidden border hover:opacity-90 transition-opacity cursor-pointer"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                >
                                  <ResilientImage
                                    src={img}
                                    alt={`${secHeading} visual ${i + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          )}

                          {sec.videoUrl && (
                            <a
                              href={sec.videoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-xs font-semibold hover:underline"
                              style={{ color: 'var(--accent-secondary)' }}
                            >
                              <PlayCircle className="w-4 h-4" />
                              Watch Section Walkthrough Video
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Purchase & Instant Delivery Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="glass-panel-elevated glass-glow-border rounded-3xl p-6 sm:p-7 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center flex-wrap gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <span className="font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                  {product.projectName || 'DEVELOPER MAHIR'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{product.categoryName}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {Number(product.rating || 5).toFixed(1)} ({product.reviewCount || reviews.length})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{product.salesCount || 0} unlocks</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                {displayTitle}
              </h1>

              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {displayShortDesc}
              </p>
            </div>

            <div className="py-4 border-y space-y-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5 font-mono-tabular">
                  {product.isFree ? (
                    <span className="text-3xl font-bold text-emerald-400">
                      {lang === 'bn' ? 'ফ্রি' : 'Free'}
                    </span>
                  ) : (
                    <>
                      <span className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
                        {currencySymbol}
                        {effectivePrice.toFixed(0)}
                      </span>
                      {hasDiscount && (
                        <span className="text-base line-through" style={{ color: 'var(--text-muted)' }}>
                          {currencySymbol}
                          {product.regularPrice.toFixed(0)}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {product.deliverableLabel || 'Instant Digital Delivery'}
                </span>
              </div>

              {/* Wallet Balance Indicator */}
              <div
                className="px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
              >
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
                  <Wallet className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                  {user ? 'Your Wallet Balance' : 'Wallet Checkout'}
                </span>
                {user ? (
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono-tabular font-bold ${
                        walletBalance >= effectivePrice ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {currencySymbol}
                      {walletBalance.toFixed(2)}
                    </span>
                    {walletBalance < effectivePrice && !isOwned && !product.isFree && (
                      <button
                        type="button"
                        onClick={onOpenDeposit}
                        className="underline font-semibold cursor-pointer"
                        style={{ color: 'var(--accent-secondary)' }}
                      >
                        Deposit
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="font-semibold underline cursor-pointer"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>

            {/* Instant Delivery View if Purchased / Unlocked */}
            {isOwned ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Unlocked & Verified {accessPayload?.orderCode ? `(${accessPayload.orderCode})` : ''}
                  </span>
                </div>

                {loadingAccess ? (
                  <div className="h-24 rounded-xl skeleton-box" />
                ) : (
                  <>
                    {accessPayload?.licenseKey && (
                      <div
                        className="p-3.5 rounded-xl border flex items-center justify-between gap-2"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            License / Reference Key
                          </p>
                          <p className="text-xs font-mono-tabular font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {accessPayload.licenseKey}
                          </p>
                        </div>
                        <KeyRound className="w-4 h-4 shrink-0 opacity-60" />
                      </div>
                    )}

                    {accessPayload?.promptContent && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                            Unlocked Prompt Content
                          </span>
                          <RippleButton
                            type="button"
                            onClick={handleCopyPrompt}
                            success={copiedPrompt}
                            successText="Copied"
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-foreground)',
                            }}
                          >
                            {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            Copy Prompt
                          </RippleButton>
                        </div>
                        <pre
                          className="p-4 rounded-xl text-xs font-mono-tabular overflow-x-auto max-h-64 whitespace-pre-wrap border leading-relaxed"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface-solid)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {accessPayload.promptContent}
                        </pre>
                      </div>
                    )}

                    {accessPayload?.hasFile && (
                      <RippleButton
                        type="button"
                        loading={downloading}
                        loadingText="Preparing Secure Download..."
                        onClick={handleDownloadFile}
                        className="w-full py-3.5 px-5 rounded-xl text-sm font-semibold min-h-[46px] bg-emerald-600 text-white"
                      >
                        <Download className="w-4 h-4" />
                        Download {product.productType === 'apk' ? 'APK' : 'File'} ({accessPayload.fileSize || product.fileSize})
                      </RippleButton>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <RippleButton
                  type="button"
                  loading={buying}
                  loadingText="Verifying Wallet..."
                  onClick={() => onBuyNow(product)}
                  className="w-full py-3.5 px-5 rounded-xl text-sm font-semibold min-h-[46px] shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  <ShoppingBag className="w-4 h-4" />
                  {product.isFree
                    ? 'Claim Free Instant Access'
                    : `BUY NOW — ${currencySymbol}${effectivePrice.toFixed(0)}`}
                </RippleButton>

                {product.adUnlockEnabled && !product.isFree && (
                  <div
                    className="p-4 rounded-2xl border space-y-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Reward Progress
                      </span>
                      <span className="font-mono-tabular font-semibold" style={{ color: 'var(--accent-secondary)' }}>
                        {currentViews}/{requiredViews} Views
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden bg-black/25">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (currentViews / requiredViews) * 100)}%`,
                          background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                        }}
                      />
                    </div>
                    <RippleButton
                      type="button"
                      disabled={!rewardedCampaign}
                      onClick={handleStartRewardedAd}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold border min-h-[40px] disabled:opacity-50"
                      style={{
                        borderColor: 'var(--border-strong)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <PlayCircle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                      {rewardedCampaign
                        ? `WATCH VIDEO & UNLOCK FREE (${rewardedCampaign.providerName})`
                        : 'No Rewarded Campaign Active'}
                    </RippleButton>
                  </div>
                )}

                <p className="text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                  Advance wallet balance required · Protected server-side checkout
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Customer Reviews ({reviews.length})
          </h2>
        </div>

        <form onSubmit={handleReviewSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <select
            value={ratingInput}
            onChange={(e) => setRatingInput(Number(e.target.value))}
            aria-label="Rating"
            className="md:col-span-2 px-3 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
            style={{
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
              backgroundColor: 'var(--bg-surface-solid)',
            }}
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} Stars
              </option>
            ))}
          </select>
          <input
            type="text"
            value={commentInput}
            onChange={(e) => setCommentInput(e.target.value)}
            placeholder={user ? 'Share your experience with this product...' : 'Sign in to leave a review'}
            className="md:col-span-8 px-4 py-2.5 rounded-xl text-sm border bg-transparent min-h-[44px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
          <RippleButton
            type="submit"
            loading={submittingReview}
            loadingText="Posting..."
            className="md:col-span-2 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[44px]"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
          >
            Post Review
          </RippleButton>
        </form>

        <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
          {reviews.length === 0 ? (
            <p className="text-sm py-4" style={{ color: 'var(--text-muted)' }}>
              No written reviews yet for this release.
            </p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="py-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {rev.userName}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-amber-400" />
                    {rev.rating}/5
                  </span>
                </div>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  {rev.comment}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Rewarded Ad Viewing Modal */}
      {adModalOpen && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Rewarded Advertisement Session"
        >
          <div className="glass-panel-elevated glass-glow-border max-w-md w-full rounded-2xl p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {adProviderLabel}
              </p>
              <h3 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Verified Rewarded Ad Session
              </h3>
            </div>

            <div
              className="rounded-2xl p-6 text-center space-y-3 border"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
            >
              <PlayCircle className="w-10 h-10 mx-auto" style={{ color: 'var(--accent-primary)' }} />
              <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                {adCountdown > 0
                  ? `Viewing rewarded placement — verification unlocks in ${adCountdown}s`
                  : 'Rewarded placement completed. Claim your verified progress credit below.'}
              </p>
              <p className="text-2xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                {adCountdown > 0 ? `00:${String(adCountdown).padStart(2, '0')}` : 'Verified Ready'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setAdModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold border min-h-[42px] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <RippleButton
                type="button"
                disabled={adCountdown > 0}
                loading={completingAd}
                loadingText="Verifying..."
                onClick={handleCompleteRewardedAd}
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
              >
                {adCountdown > 0 ? `Wait ${adCountdown}s` : 'Claim View Credit'}
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
