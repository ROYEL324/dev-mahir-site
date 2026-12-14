import { ArrowUpRight, CheckCircle2, PlayCircle, ShoppingBag, Star, Wallet } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { pickLangText } from '../lib/localize';
import type { AdProgressRecord, Product } from '../types';
import { ResilientImage } from './ResilientImage';
import { RippleButton } from './RippleButton';

interface ProductCardProps {
  product: Product;
  localizedCategoryName?: string;
  currencySymbol: string;
  walletBalance: number;
  isAuthenticated: boolean;
  adProgress?: AdProgressRecord;
  isOwned?: boolean;
  isBuying?: boolean;
  onViewDetails: (product: Product) => void;
  onBuyNow: (product: Product) => void;
}

export function ProductCard({
  product,
  localizedCategoryName,
  currencySymbol,
  walletBalance,
  isAuthenticated,
  adProgress,
  isOwned = false,
  isBuying = false,
  onViewDetails,
  onBuyNow,
}: ProductCardProps) {
  const { t, lang } = useLanguage();
  const displayTitle = pickLangText(lang, product.title, product.titleBn);
  const displayShortDesc = pickLangText(lang, product.shortDescription, product.shortDescriptionBn);
  const displayCategory = localizedCategoryName || product.categoryName;
  const effectivePrice = product.isFree
    ? 0
    : product.discountPrice > 0 && product.discountPrice < product.regularPrice
      ? product.discountPrice
      : product.regularPrice;

  const hasDiscount =
    !product.isFree && product.discountPrice > 0 && product.discountPrice < product.regularPrice;

  const viewsCompleted = adProgress?.views_completed ?? 0;
  const requiredViews = Math.max(1, product.requiredAdViews || 1);
  const canAfford = !isAuthenticated || product.isFree || walletBalance >= effectivePrice;

  return (
    <article className="glass-panel glass-glow-border rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1">
      <button
        type="button"
        onClick={() => onViewDetails(product)}
        className="relative aspect-[4/3] w-full overflow-hidden text-left group focus-visible:outline-none focus-visible:ring-2 cursor-pointer"
      >
        <ResilientImage
          src={product.thumbnailUrl}
          alt={displayTitle}
          fallbackLabel={displayTitle}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </button>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div
            className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {displayCategory}
            </span>
            {product.version && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{product.version}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {Number(product.rating || 5).toFixed(1)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onViewDetails(product)}
            className="text-left block w-full group cursor-pointer space-y-0.5"
          >
            <h3
              className="text-base font-bold leading-snug line-clamp-1 group-hover:opacity-85 transition-opacity"
              style={{ color: 'var(--text-primary)' }}
            >
              {displayTitle}
            </h3>
            <p className="text-xs font-medium truncate" style={{ color: 'var(--accent-secondary)' }}>
              {product.projectName || 'DEVELOPER MAHIR'}
            </p>
          </button>

          <p className="text-sm leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
            {displayShortDesc}
          </p>
        </div>

        <div className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          {/* Price + User Balance Row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-2 font-mono-tabular">
              {product.isFree ? (
                <span className="text-lg font-bold text-emerald-400">{lang === 'bn' ? 'ফ্রি' : 'Free'}</span>
              ) : (
                <>
                  <span className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {currencySymbol}
                    {effectivePrice.toFixed(0)}
                  </span>
                  {hasDiscount && (
                    <span className="text-xs line-through" style={{ color: 'var(--text-muted)' }}>
                      {currencySymbol}
                      {product.regularPrice.toFixed(0)}
                    </span>
                  )}
                </>
              )}
            </div>

            <span
              className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-semibold"
              style={{
                color: isAuthenticated
                  ? canAfford
                    ? '#34d399'
                    : '#fbbf24'
                  : 'var(--text-muted)',
              }}
            >
              <Wallet className="w-3 h-3" />
              {isAuthenticated
                ? `${lang === 'bn' ? 'ব্যালেন্স:' : 'USER BALANCE:'} ${currencySymbol}${walletBalance.toFixed(0)}`
                : lang === 'bn'
                  ? 'সাইন ইন করুন'
                  : 'SIGN IN TO CHECK BALANCE'}
            </span>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <RippleButton
              type="button"
              onClick={() => onViewDetails(product)}
              className="px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[40px]"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg-surface-solid)',
              }}
            >
              {t('viewDetails')}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </RippleButton>

            {isOwned ? (
              <RippleButton
                type="button"
                onClick={() => onViewDetails(product)}
                className="px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[40px] bg-emerald-600 text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t('owned')}
              </RippleButton>
            ) : (
              <RippleButton
                type="button"
                loading={isBuying}
                loadingText={lang === 'bn' ? 'প্রসেসিং...' : 'VERIFYING...'}
                onClick={() => onBuyNow(product)}
                className="px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap min-h-[40px]"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  color: 'var(--accent-foreground)',
                }}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {product.isFree
                  ? t('freeClaim')
                  : `${t('buyNow')} · ${currencySymbol}${effectivePrice.toFixed(0)}`}
              </RippleButton>
            )}
          </div>

          {/* Conditional Rewarded Ad Unlock CTA */}
          {product.adUnlockEnabled && !product.isFree && !isOwned && (
            <RippleButton
              type="button"
              onClick={() => onViewDetails(product)}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-between gap-2 min-h-[38px]"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <PlayCircle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                {t('watchAdsUnlock')}
              </span>
              <span className="font-mono-tabular shrink-0" style={{ color: 'var(--accent-secondary)' }}>
                {viewsCompleted}/{requiredViews}
              </span>
            </RippleButton>
          )}
        </div>
      </div>
    </article>
  );
}
