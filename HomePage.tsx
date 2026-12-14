import { useMemo, useState } from 'react';
import { ArrowRight, Gift, PlayCircle, ShieldCheck, Smartphone, Sparkles, Users } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { THEME_PRESETS } from '../i18n/translations';
import { pickLangText } from '../lib/localize';
import type {
  AdCampaign,
  AdProgressRecord,
  AppReleaseInfo,
  Category,
  DepositBonusConfig,
  Product,
  SiteSettings,
  ThemePreset,
} from '../types';
import { ProductCard } from './ProductCard';
import { ResilientImage } from './ResilientImage';
import { RippleButton } from './RippleButton';
import { WalletStatusBar } from './WalletStatusBar';

interface HomePageProps {
  settings: SiteSettings;
  categories: Category[];
  products: Product[];
  adCampaigns: AdCampaign[];
  adProgress: AdProgressRecord[];
  ownedProductIds: Set<string>;
  buyingProductId: string | null;
  isAuthenticated: boolean;
  walletBalance: number;
  theme: ThemePreset;
  depositBonus: DepositBonusConfig | null;
  appRelease: AppReleaseInfo | null;
  onChangeTheme: (theme: ThemePreset) => void;
  onExploreCatalog: (opts?: { categoryId?: string; filter?: string }) => void;
  onViewProduct: (product: Product) => void;
  onBuyProduct: (product: Product) => void;
  onOpenReferral: () => void;
  onOpenRewards: () => void;
  onOpenDeposit: () => void;
  onOpenHistory: () => void;
  onOpenAuth: () => void;
  onOpenInstallModal: () => void;
}

type CollectionTab =
  | 'featured'
  | 'trending'
  | 'latest'
  | 'bestSeller'
  | 'free'
  | 'offers'
  | 'recommended';

const COLLECTION_TABS: { key: CollectionTab; labelEn: string; labelBn: string }[] = [
  { key: 'featured', labelEn: 'Featured', labelBn: 'ফিচার্ড' },
  { key: 'trending', labelEn: 'Trending', labelBn: 'ট্রেন্ডিং' },
  { key: 'latest', labelEn: 'Latest', labelBn: 'নতুন' },
  { key: 'bestSeller', labelEn: 'Best Sellers', labelBn: 'বেস্ট সেলার' },
  { key: 'free', labelEn: 'Free', labelBn: 'ফ্রি' },
  { key: 'offers', labelEn: 'Special Offers', labelBn: 'বিশেষ অফার' },
  { key: 'recommended', labelEn: 'Recommended', labelBn: 'রেকমেন্ডেড' },
];

export function HomePage({
  settings,
  categories,
  products,
  adCampaigns,
  adProgress,
  ownedProductIds,
  buyingProductId,
  isAuthenticated,
  walletBalance,
  theme,
  depositBonus,
  appRelease,
  onChangeTheme,
  onExploreCatalog,
  onViewProduct,
  onBuyProduct,
  onOpenReferral,
  onOpenRewards,
  onOpenDeposit,
  onOpenHistory,
  onOpenAuth,
  onOpenInstallModal,
}: HomePageProps) {
  const { lang, t } = useLanguage();
  const [activeCollection, setActiveCollection] = useState<CollectionTab>('featured');

  const activeProducts = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );

  const featuredSpotlight = useMemo(() => {
    return (
      activeProducts.find((p) => p.id === settings.featuredProductId) ||
      activeProducts.find((p) => p.featured) ||
      activeProducts[0]
    );
  }, [activeProducts, settings.featuredProductId]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.order - b.order),
    [categories]
  );

  const collectionProducts = useMemo(() => {
    let list: Product[] = [];
    switch (activeCollection) {
      case 'featured':
        list = activeProducts.filter((p) => p.featured);
        break;
      case 'trending':
        list = activeProducts.filter((p) => p.trending);
        break;
      case 'bestSeller':
        list = activeProducts.filter((p) => p.bestSeller);
        break;
      case 'free':
        list = activeProducts.filter((p) => p.isFree);
        break;
      case 'offers':
        list = activeProducts.filter((p) => !p.isFree && p.discountPrice > 0 && p.discountPrice < p.regularPrice);
        break;
      case 'recommended':
        list = activeProducts.filter((p) => p.recommended);
        break;
      case 'latest':
      default:
        list = [...activeProducts];
        break;
    }
    return (list.length > 0 ? list : activeProducts).slice(0, 6);
  }, [activeProducts, activeCollection]);

  const homepageBannerAd = useMemo(
    () => adCampaigns.find((a) => a.isActive && a.placement === 'homepage' && a.adFormat !== 'rewarded'),
    [adCampaigns]
  );

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Hero Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-8 sm:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 glass-panel glass-glow-border rounded-3xl p-7 sm:p-10 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-semibold tracking-wide" style={{ color: 'var(--accent-secondary)' }}>
                {settings.domain || 'dev-mahir.site'} · {lang === 'bn' ? 'তাত্ক্ষণিক অটো চেকআউট' : 'Instant Digital Checkout'} · BDT ({settings.currencySymbol})
              </p>

              <h1
                className="font-display font-bold tracking-tight leading-[1.08] [text-wrap:balance]"
                style={{
                  fontSize: 'clamp(2.15rem, 4vw, 3.5rem)',
                  color: 'var(--text-primary)',
                }}
              >
                {pickLangText(lang, settings.heroHeadline, settings.heroHeadlineBn)}
              </h1>

              <p
                className="text-base leading-relaxed max-w-xl"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pickLangText(lang, settings.heroDescription, settings.heroDescriptionBn)}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <RippleButton
                  type="button"
                  onClick={() => onExploreCatalog()}
                  className="px-6 py-3.5 rounded-xl text-sm font-semibold min-h-[44px] shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  {pickLangText(lang, settings.heroCtaText || 'Explore Products', settings.heroCtaTextBn)}
                  <ArrowRight className="w-4 h-4" />
                </RippleButton>

                <RippleButton
                  type="button"
                  onClick={onOpenRewards}
                  className="px-5 py-3.5 rounded-xl text-sm font-semibold border min-h-[44px]"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface-solid)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <PlayCircle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  {lang === 'bn' ? 'রিওয়ার্ড সেন্টার' : 'Reward Center'}
                </RippleButton>

                <RippleButton
                  type="button"
                  onClick={onOpenReferral}
                  className="px-5 py-3.5 rounded-xl text-sm font-semibold border min-h-[44px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Users className="w-4 h-4" />
                  {lang === 'bn' ? 'রেফার ও আয়' : 'Refer & Earn'}
                </RippleButton>

                {appRelease?.enabled !== false && (
                  <RippleButton
                    type="button"
                    onClick={onOpenInstallModal}
                    className="px-5 py-3.5 rounded-xl text-sm font-semibold border min-h-[44px]"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Smartphone className="w-4 h-4" style={{ color: 'var(--accent-secondary)' }} />
                    {t('installApp')}
                  </RippleButton>
                )}
              </div>

              {depositBonus?.enabled && depositBonus.bonusPercent > 0 && (
                <div
                  className="mt-3 p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  <div className="flex items-center gap-2.5 text-xs">
                    <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    <div>
                      <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {depositBonus.title} (+{depositBonus.bonusPercent}%)
                      </span>
                      <span className="ml-2" style={{ color: 'var(--text-secondary)' }}>
                        {t('depositBonusRuleText', {
                          min: depositBonus.minDeposit,
                          percent: depositBonus.bonusPercent,
                        })}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="text-xs font-bold underline cursor-pointer shrink-0"
                    style={{ color: 'var(--accent-secondary)' }}
                  >
                    {t('deposit')} →
                  </button>
                </div>
              )}
            </div>

            {featuredSpotlight && (
              <div
                className="pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="space-y-1 min-w-0">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn' ? 'ফিচার্ড রিলিজ' : 'Featured Release'} · {featuredSpotlight.projectName || featuredSpotlight.categoryName}
                  </span>
                  <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {pickLangText(lang, featuredSpotlight.title, featuredSpotlight.titleBn)}
                  </p>
                </div>
                <RippleButton
                  type="button"
                  onClick={() => onViewProduct(featuredSpotlight)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 font-mono-tabular min-h-[40px]"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface-solid)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {lang === 'bn' ? 'দেখুন' : 'View'} · {settings.currencySymbol}
                  {(featuredSpotlight.discountPrice > 0
                    ? featuredSpotlight.discountPrice
                    : featuredSpotlight.regularPrice
                  ).toFixed(0)}
                </RippleButton>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 glass-panel glass-glow-border rounded-3xl overflow-hidden min-h-[280px] lg:min-h-full relative">
            <ResilientImage
              src={settings.heroBannerUrl}
              alt="DEVELOPER MAHIR digital marketplace"
              className="w-full h-full object-cover lg:h-full"
            />
          </div>
        </div>
      </section>

      {/* 2. Categories Grid */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {lang === 'bn' ? 'প্রোডাক্ট ক্যাটাগরি' : 'Product Categories'}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              {lang === 'bn'
                ? 'সাজানো ডিজিটাল সফটওয়্যার, প্রম্পট, টেমপ্লেট এবং ডেভেলপার অ্যাসেট।'
                : 'Organized digital software, prompts, templates, and developer assets.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExploreCatalog()}
            className="text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity self-start sm:self-auto cursor-pointer"
            style={{ color: 'var(--accent-secondary)' }}
          >
            {lang === 'bn' ? 'সব প্রোডাক্ট দেখুন' : 'Browse All Products'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {activeCategories.map((cat) => {
            const count = activeProducts.filter((p) => p.categoryId === cat.id).length;
            const catDisplayName = pickLangText(lang, cat.name, cat.nameBn);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onExploreCatalog({ categoryId: cat.id })}
                className="glass-panel glass-glow-border rounded-2xl overflow-hidden text-left group transition-transform duration-200 hover:-translate-y-1 flex flex-col cursor-pointer"
              >
                <div className="aspect-[4/3] w-full overflow-hidden">
                  <ResilientImage
                    src={cat.imageUrl}
                    alt={catDisplayName}
                    fallbackLabel={catDisplayName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]"
                  />
                </div>
                <div className="p-3.5 space-y-1">
                  <h3 className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {catDisplayName}
                  </h3>
                  <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {lang === 'bn' ? `${count}টি আইটেম` : `${count} ${count === 1 ? 'item' : 'items'}`}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Prominent MY WALLET Bar + Curated Products Collection */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <WalletStatusBar
          isAuthenticated={isAuthenticated}
          walletBalance={walletBalance}
          currencySymbol={settings.currencySymbol}
          onDeposit={onOpenDeposit}
          onHistory={onOpenHistory}
          onSignIn={onOpenAuth}
        />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {lang === 'bn' ? 'নির্বাচিত মার্কেটপ্লেস' : 'Curated Marketplace'}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              {lang === 'bn'
                ? 'ফিচার্ড রিলিজ, ফ্রি টুলস বা বিশেষ অফার দেখতে ট্যাব পরিবর্তন করুন।'
                : 'Switch collections to inspect featured releases, free tools, or special offers.'}
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1.5 rounded-xl overflow-x-auto max-w-full border"
            style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-hairline)' }}
          >
            {COLLECTION_TABS.map((tab) => {
              const active = activeCollection === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveCollection(tab.key)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[36px] cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface-solid)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}
                >
                  {lang === 'bn' ? tab.labelBn : tab.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {collectionProducts.map((prod) => {
            const cat = categories.find((c) => c.id === prod.categoryId);
            return (
              <ProductCard
                key={prod.id}
                product={prod}
                localizedCategoryName={pickLangText(lang, cat?.name || prod.categoryName, cat?.nameBn)}
                currencySymbol={settings.currencySymbol}
                walletBalance={walletBalance}
                isAuthenticated={isAuthenticated}
                adProgress={adProgress.find((a) => a.product_id === prod.id)}
                isOwned={ownedProductIds.has(prod.id)}
                isBuying={buyingProductId === prod.id}
                onViewDetails={onViewProduct}
                onBuyNow={onBuyProduct}
              />
            );
          })}
        </div>
      </section>

      {/* Optional Non-Incentivized Ad Placement */}
      {homepageBannerAd && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div
            className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <div className="space-y-1">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Sponsored Display · {homepageBannerAd.providerName} ({homepageBannerAd.adFormat})
              </p>
              <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                Unit ID: <span className="font-mono-tabular">{homepageBannerAd.adUnitId || 'default-slot'}</span> — Standard non-incentivized placement.
              </p>
            </div>
            <RippleButton
              type="button"
              onClick={onOpenRewards}
              className="px-4 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
            >
              Visit Rewarded Unlock Center
            </RippleButton>
          </div>
        </section>
      )}

      {/* 4. Platform Architecture & Theme Switcher */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="glass-panel glass-glow-border rounded-3xl p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h2 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Built for Secure Digital Delivery
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-2">
                <ShieldCheck className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {lang === 'bn' ? 'ভেরিফায়েড ওয়ালেট ও চেকআউট' : 'Verified Wallet & Checkout'}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {lang === 'bn'
                    ? 'প্রতিটি ডিপোজিট, কেনাকাটা ও রেফারেল বোনাস সার্ভার-সাইডে যাচাই করে যুক্ত করা হয়।'
                    : 'Every online deposit, purchase, and referral payout is server-side verified and idempotent.'}
                </p>
              </div>
              <div className="space-y-2">
                <Sparkles className="w-5 h-5" style={{ color: 'var(--accent-secondary)' }} />
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Gated Private Assets
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  APKs, ZIP bundles, and Master Prompts remain private until ownership is verified.
                </p>
              </div>
              <div className="space-y-2">
                <Gift className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Rewarded Ad Unlocks
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Eligible releases can be unlocked cleanly through verified rewarded ad completions.
                </p>
              </div>
            </div>
          </div>

          <div
            className="lg:col-span-5 space-y-3 pt-6 lg:pt-0 lg:pl-8 border-t lg:border-t-0 lg:border-l"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {t('themeGalleryTitle')}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {lang === 'bn'
                ? '৮টি প্রিমিয়াম ইউআই থিমের মধ্যে যেকোনো ডিজাইন বেছে নিন।'
                : 'Switch instantly across 8 curated studio palettes anytime.'}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {THEME_PRESETS.map((preset) => (
                <RippleButton
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeTheme(preset.id)}
                  className="px-3 py-2.5 rounded-xl text-xs font-semibold border text-left justify-between min-h-[40px] w-full"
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
                  {theme === preset.id && (
                    <span className="text-[10px] font-bold shrink-0" style={{ color: 'var(--accent-secondary)' }}>
                      ✓
                    </span>
                  )}
                </RippleButton>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
