import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  Languages,
  PlayCircle,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Video,
  Wallet,
  X,
  Youtube,
} from 'lucide-react';
import { pickLangText } from '../lib/localize';
import type { AppLanguage, Category, Product, SiteSettings } from '../types';
import { ResilientImage } from './ResilientImage';

interface PreviewHeaderBarProps {
  titleEn: string;
  titleBn: string;
  previewLang: AppLanguage;
  onToggleLang: (lang: AppLanguage) => void;
  extraTabs?: { id: string; label: string }[];
  activeExtraTab?: string;
  onSelectExtraTab?: (id: string) => void;
}

function PreviewHeaderBar({
  titleEn,
  titleBn,
  previewLang,
  onToggleLang,
  extraTabs,
  activeExtraTab,
  onSelectExtraTab,
}: PreviewHeaderBarProps) {
  return (
    <div
      className="pb-3 border-b flex flex-wrap items-center justify-between gap-2"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex items-center gap-2">
        <span
          className="w-7 h-7 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <Eye className="w-4 h-4" />
        </span>
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {previewLang === 'bn' ? titleBn : titleEn}
          </p>
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {previewLang === 'bn'
              ? 'এক্সাম্পল লাইভ প্রিভিউ — সেভ করার আগেই দেখে নিন'
              : 'Live Storefront Example Preview — Updates as you edit'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {extraTabs &&
          extraTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectExtraTab?.(tab.id)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer"
              style={{
                borderColor:
                  activeExtraTab === tab.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                backgroundColor:
                  activeExtraTab === tab.id ? 'var(--accent-soft)' : 'transparent',
                color: activeExtraTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {tab.label}
            </button>
          ))}

        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
        >
          <button
            type="button"
            onClick={() => onToggleLang('bn')}
            className="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer"
            style={{
              backgroundColor: previewLang === 'bn' ? 'var(--accent-primary)' : 'transparent',
              color: previewLang === 'bn' ? 'var(--accent-foreground)' : 'var(--text-muted)',
            }}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onToggleLang('en')}
            className="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer"
            style={{
              backgroundColor: previewLang === 'en' ? 'var(--accent-primary)' : 'transparent',
              color: previewLang === 'en' ? 'var(--accent-foreground)' : 'var(--text-muted)',
            }}
          >
            EN
          </button>
        </div>
      </div>
    </div>
  );
}

interface ProductLivePreviewProps {
  product: Partial<Product>;
  currencySymbol: string;
  category?: Category;
  initialView?: 'card' | 'detail';
}

export function ProductLivePreview({
  product,
  currencySymbol,
  category,
  initialView = 'card',
}: ProductLivePreviewProps) {
  const [previewLang, setPreviewLang] = useState<AppLanguage>('bn');
  const [viewMode, setViewMode] = useState<'card' | 'detail'>(initialView);

  const title = pickLangText(previewLang, product.title, product.titleBn) || 'Untitled Product';
  const shortDesc =
    pickLangText(previewLang, product.shortDescription, product.shortDescriptionBn) ||
    'Short summary will appear here.';
  const fullDesc =
    pickLangText(previewLang, product.description, product.descriptionBn) || shortDesc;
  const catLabel =
    pickLangText(previewLang, category?.name || product.categoryName, category?.nameBn) ||
    'Digital Asset';

  const regularPrice = Number(product.regularPrice || 0);
  const discountPrice = Number(product.discountPrice || 0);
  const effectivePrice = product.isFree
    ? 0
    : discountPrice > 0 && discountPrice < regularPrice
      ? discountPrice
      : regularPrice;
  const hasDiscount = !product.isFree && discountPrice > 0 && discountPrice < regularPrice;

  const gallery = [
    product.thumbnailUrl || '',
    product.bannerImageUrl || '',
    ...(product.galleryImages || []),
  ].filter(Boolean);

  return (
    <div className="glass-panel glass-glow-border rounded-2xl p-4 sm:p-5 space-y-4">
      <PreviewHeaderBar
        titleEn="Live Product Preview"
        titleBn="প্রোডাক্ট লাইভ এক্সাম্পল প্রিভিউ"
        previewLang={previewLang}
        onToggleLang={setPreviewLang}
        extraTabs={[
          { id: 'card', label: previewLang === 'bn' ? 'কার্ড' : 'Card' },
          { id: 'detail', label: previewLang === 'bn' ? 'ব্যানার ও গ্যালারি' : 'Banner & Detail' },
        ]}
        activeExtraTab={viewMode}
        onSelectExtraTab={(id) => setViewMode(id as 'card' | 'detail')}
      />

      {viewMode === 'card' ? (
        <article className="glass-panel glass-glow-border rounded-2xl overflow-hidden flex flex-col max-w-sm mx-auto">
          <div className="relative aspect-[4/3] w-full overflow-hidden">
            <ResilientImage
              src={product.thumbnailUrl || ''}
              alt={title}
              fallbackLabel={title}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="p-4 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center flex-wrap gap-x-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {catLabel}
                </span>
                {product.version && (
                  <>
                    <span>·</span>
                    <span className="font-mono-tabular">{product.version}</span>
                  </>
                )}
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  5.0
                </span>
              </div>

              <h4 className="text-sm font-bold leading-snug line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                {title}
              </h4>
              <p className="text-[11px] font-medium truncate" style={{ color: 'var(--accent-secondary)' }}>
                {product.projectName || 'DEVELOPER MAHIR'}
              </p>
              <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                {shortDesc}
              </p>
            </div>

            <div className="space-y-2.5 pt-2.5 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center justify-between text-xs font-mono-tabular">
                <div className="flex items-baseline gap-1.5">
                  {product.isFree ? (
                    <span className="text-base font-bold text-emerald-400">
                      {previewLang === 'bn' ? 'ফ্রি' : 'Free'}
                    </span>
                  ) : (
                    <>
                      <span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                        {currencySymbol}{effectivePrice.toFixed(0)}
                      </span>
                      {hasDiscount && (
                        <span className="text-[11px] line-through" style={{ color: 'var(--text-muted)' }}>
                          {currencySymbol}{regularPrice.toFixed(0)}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-semibold">
                  <Wallet className="w-3 h-3" />
                  {currencySymbol}500
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <span
                  className="px-2.5 py-2 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                >
                  {previewLang === 'bn' ? 'বিস্তারিত' : 'Details'}
                  <ArrowUpRight className="w-3 h-3" />
                </span>
                <span
                  className="px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                    color: 'var(--accent-foreground)',
                  }}
                >
                  <ShoppingBag className="w-3 h-3" />
                  {product.isFree
                    ? (previewLang === 'bn' ? 'ফ্রি নিন' : 'Free')
                    : `${previewLang === 'bn' ? 'কিনুন' : 'Buy'} · ${currencySymbol}${effectivePrice.toFixed(0)}`}
                </span>
              </div>

              {product.adUnlockEnabled && !product.isFree && (
                <div
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center justify-between"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="inline-flex items-center gap-1">
                    <PlayCircle className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
                    {previewLang === 'bn' ? 'অ্যাড দেখে ফ্রি আনলক' : 'Watch Ads & Unlock'}
                  </span>
                  <span className="font-mono-tabular" style={{ color: 'var(--accent-secondary)' }}>
                    0/{Math.max(1, Number(product.requiredAdViews || 1))}
                  </span>
                </div>
              )}
            </div>
          </div>
        </article>
      ) : (
        <div className="space-y-3">
          {product.bannerImageUrl ? (
            <div className="rounded-2xl overflow-hidden relative h-32 border" style={{ borderColor: 'var(--border-hairline)' }}>
              <ResilientImage
                src={product.bannerImageUrl}
                alt={title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-3.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    {product.projectName || 'DEVELOPER MAHIR'}
                  </p>
                  <p className="text-sm font-bold text-white line-clamp-1">{title}</p>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="rounded-xl p-3 border text-[11px] text-center"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              {previewLang === 'bn'
                ? 'টপ ব্যানার সেট করলে প্রোডাক্ট পেজের উপরে এমন ফুল-উইডথ ব্যানার দেখাবে।'
                : 'Add a Product Banner URL above to display a full-width header banner.'}
            </div>
          )}

          {gallery.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {gallery.slice(0, 6).map((url, idx) => (
                <div
                  key={`${url}_${idx}`}
                  className="w-16 h-12 rounded-lg overflow-hidden border shrink-0"
                  style={{ borderColor: idx === 0 ? 'var(--accent-primary)' : 'var(--border-hairline)' }}
                >
                  <ResilientImage src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                </div>
              ))}
            </div>
          )}

          <div
            className="p-3.5 rounded-xl border space-y-1.5"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
          >
            <p className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
              {previewLang === 'bn' ? 'বিস্তারিত বিবরণ প্রিভিউ' : 'Description Preview'}
            </p>
            <p className="text-xs leading-relaxed line-clamp-4 whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
              {fullDesc}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] pt-1" style={{ color: 'var(--text-muted)' }}>
        <span className="inline-flex items-center gap-1">
          <Languages className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
          {product.titleBn ? 'বাংলা ✓' : 'বাংলা নেই'} · {product.title ? 'English ✓' : 'English নেই'}
        </span>
        <span>
          {(product.galleryImages || []).length} {previewLang === 'bn' ? 'টি গ্যালারি ছবি' : 'gallery imgs'}
        </span>
      </div>
    </div>
  );
}

interface HeroBannerLivePreviewProps {
  siteForm: SiteSettings;
  featuredProduct?: Product;
}

export function HeroBannerLivePreview({ siteForm, featuredProduct }: HeroBannerLivePreviewProps) {
  const [previewLang, setPreviewLang] = useState<AppLanguage>('bn');

  const announcement = pickLangText(previewLang, siteForm.announcementText, siteForm.announcementTextBn);
  const headline =
    pickLangText(previewLang, siteForm.heroHeadline, siteForm.heroHeadlineBn) ||
    'Hero Headline Preview';
  const desc =
    pickLangText(previewLang, siteForm.heroDescription, siteForm.heroDescriptionBn) ||
    'Hero description appears here.';
  const ctaText =
    pickLangText(previewLang, siteForm.heroCtaText, siteForm.heroCtaTextBn) || 'Explore Products';
  const spotTitle = featuredProduct
    ? pickLangText(previewLang, featuredProduct.title, featuredProduct.titleBn)
    : '';

  return (
    <div className="glass-panel glass-glow-border rounded-2xl p-4 sm:p-5 space-y-4">
      <PreviewHeaderBar
        titleEn="Live Website Hero & Announcement Preview"
        titleBn="ওয়েবসাইট হিরো ব্যানার এক্সাম্পল প্রিভিউ"
        previewLang={previewLang}
        onToggleLang={setPreviewLang}
      />

      {siteForm.announcementEnabled && announcement && (
        <div
          className="px-3 py-1.5 rounded-lg border text-[11px] font-medium flex items-center justify-between gap-2"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface-solid)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="truncate">{announcement}</span>
          <X className="w-3 h-3 shrink-0 opacity-60" />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
        <div
          className="sm:col-span-7 p-4 rounded-2xl border flex flex-col justify-between gap-4"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
        >
          <div className="space-y-2">
            <p className="text-[10px] font-semibold" style={{ color: 'var(--accent-secondary)' }}>
              {siteForm.domain || 'dev-mahir.site'} · Instant Digital Checkout
            </p>
            <h3 className="font-display text-lg font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
              {headline}
            </h3>
            <p className="text-xs leading-relaxed line-clamp-3" style={{ color: 'var(--text-secondary)' }}>
              {desc}
            </p>
            <div className="pt-1 flex flex-wrap gap-2">
              <span
                className="px-3.5 py-2 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  color: 'var(--accent-foreground)',
                }}
              >
                {ctaText}
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>
          </div>

          {featuredProduct && (
            <div
              className="pt-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                <Sparkles className="w-3 h-3 inline mr-1" style={{ color: 'var(--accent-primary)' }} />
                {spotTitle}
              </span>
              <span className="font-mono-tabular shrink-0" style={{ color: 'var(--accent-secondary)' }}>
                {siteForm.currencySymbol}
                {(featuredProduct.discountPrice > 0
                  ? featuredProduct.discountPrice
                  : featuredProduct.regularPrice
                ).toFixed(0)}
              </span>
            </div>
          )}
        </div>

        <div
          className="sm:col-span-5 rounded-2xl overflow-hidden border min-h-[160px]"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <ResilientImage
            src={siteForm.heroBannerUrl}
            alt={headline}
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}

interface PopupLivePreviewProps {
  siteForm: SiteSettings;
}

export function PopupLivePreview({ siteForm }: PopupLivePreviewProps) {
  const [previewLang, setPreviewLang] = useState<AppLanguage>('bn');
  const title =
    pickLangText(previewLang, siteForm.popupTitle, siteForm.popupTitleBn) ||
    'Welcome to Developer Mahir';
  const desc =
    pickLangText(previewLang, siteForm.popupDescription, siteForm.popupDescriptionBn) ||
    'Explore premium digital products.';

  return (
    <div className="glass-panel glass-glow-border rounded-2xl p-4 sm:p-5 space-y-4">
      <PreviewHeaderBar
        titleEn="Live Welcome Popup Preview"
        titleBn="ওয়েলকাম পপআপ লাইভ এক্সাম্পল প্রিভিউ"
        previewLang={previewLang}
        onToggleLang={setPreviewLang}
      />

      <div
        className="rounded-2xl overflow-hidden border max-w-md mx-auto relative shadow-xl"
        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface-solid)' }}
      >
        <span className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-black/50 text-white">
          <X className="w-3.5 h-3.5" />
        </span>
        {siteForm.popupImageUrl && (
          <div className="aspect-[16/9] w-full overflow-hidden">
            <ResilientImage
              src={siteForm.popupImageUrl}
              alt={title}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="p-4 space-y-3">
          <div className="space-y-1">
            <h4 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h4>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {desc}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold">
            {siteForm.telegramUrl && (
              <span
                className="px-3 py-2 rounded-xl border flex items-center justify-center gap-1.5"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Send className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
                Telegram
              </span>
            )}
            {siteForm.tiktokUrl && (
              <span
                className="px-3 py-2 rounded-xl border flex items-center justify-center gap-1.5"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Video className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
                TikTok
              </span>
            )}
            {siteForm.youtubeUrl && (
              <span
                className="px-3 py-2 rounded-xl border flex items-center justify-center gap-1.5"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Youtube className="w-3 h-3 text-rose-500" />
                YouTube
              </span>
            )}
            <span
              className="px-3 py-2 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
            >
              {previewLang === 'bn' ? 'স্টোর দেখুন' : 'Explore Store'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CategoryLivePreviewProps {
  name: string;
  nameBn?: string;
  description: string;
  descriptionBn?: string;
  imageUrl: string;
}

export function CategoryLivePreview({
  name,
  nameBn,
  description,
  descriptionBn,
  imageUrl,
}: CategoryLivePreviewProps) {
  const [previewLang, setPreviewLang] = useState<AppLanguage>('bn');
  const displayName = pickLangText(previewLang, name, nameBn) || 'Category Title';
  const displayDesc = pickLangText(previewLang, description, descriptionBn);

  return (
    <div className="glass-panel rounded-2xl p-4 space-y-3">
      <PreviewHeaderBar
        titleEn="Category Card Preview"
        titleBn="ক্যাটাগরি কার্ড এক্সাম্পল প্রিভিউ"
        previewLang={previewLang}
        onToggleLang={setPreviewLang}
      />
      <div
        className="rounded-2xl overflow-hidden border max-w-[220px] mx-auto"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
      >
        <div className="aspect-[4/3] w-full overflow-hidden">
          <ResilientImage src={imageUrl} alt={displayName} className="w-full h-full object-cover" />
        </div>
        <div className="p-3 space-y-0.5">
          <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
            {displayName}
          </p>
          <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
            {displayDesc || '8 items'}
          </p>
        </div>
      </div>
    </div>
  );
}
