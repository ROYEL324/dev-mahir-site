import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { pickLangText } from '../lib/localize';
import type { AdProgressRecord, Category, Product } from '../types';
import { ProductCard } from './ProductCard';
import { RippleButton } from './RippleButton';
import { WalletStatusBar } from './WalletStatusBar';

interface CatalogPageProps {
  products: Product[];
  categories: Category[];
  currencySymbol: string;
  initialCategoryId?: string;
  initialFilter?: string;
  ownedProductIds: Set<string>;
  buyingProductId: string | null;
  isAuthenticated: boolean;
  walletBalance: number;
  adProgress: AdProgressRecord[];
  onViewProduct: (product: Product) => void;
  onBuyProduct: (product: Product) => void;
  onOpenDeposit: () => void;
  onOpenHistory: () => void;
  onOpenAuth: () => void;
}

type DiscoveryFilter = 'all' | 'popular' | 'latest' | 'rated' | 'discounted' | 'free' | 'rewarded';
type SortOption = 'latest' | 'price-asc' | 'price-desc' | 'rating' | 'popular';

const PAGE_SIZE = 9;

export function CatalogPage({
  products,
  categories,
  currencySymbol,
  initialCategoryId = 'all',
  initialFilter = 'all',
  ownedProductIds,
  buyingProductId,
  isAuthenticated,
  walletBalance,
  adProgress,
  onViewProduct,
  onBuyProduct,
  onOpenDeposit,
  onOpenHistory,
  onOpenAuth,
}: CatalogPageProps) {
  const { lang } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategoryId || 'all');
  const [discovery, setDiscovery] = useState<DiscoveryFilter>(
    (initialFilter as DiscoveryFilter) || 'all'
  );
  const [sortBy, setSortBy] = useState<SortOption>('latest');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [page, setPage] = useState(1);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive).sort((a, b) => a.order - b.order),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxP = maxPrice.trim() ? Number(maxPrice) : null;

    let list = products.filter((p) => p.status === 'active');

    if (categoryId !== 'all') {
      list = list.filter((p) => p.categoryId === categoryId);
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.titleBn || '').toLowerCase().includes(q) ||
          (p.projectName || '').toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q) ||
          (p.shortDescriptionBn || '').toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.productType.toLowerCase().includes(q)
      );
    }

    if (discovery === 'free') {
      list = list.filter((p) => p.isFree);
    } else if (discovery === 'discounted') {
      list = list.filter((p) => !p.isFree && p.discountPrice > 0 && p.discountPrice < p.regularPrice);
    } else if (discovery === 'rewarded') {
      list = list.filter((p) => p.adUnlockEnabled);
    } else if (discovery === 'popular') {
      list = list.filter((p) => p.bestSeller || p.salesCount > 50);
    } else if (discovery === 'rated') {
      list = list.filter((p) => p.rating >= 4.5);
    }

    if (maxP !== null && Number.isFinite(maxP)) {
      list = list.filter((p) => {
        const eff = p.isFree
          ? 0
          : p.discountPrice > 0 && p.discountPrice < p.regularPrice
            ? p.discountPrice
            : p.regularPrice;
        return eff <= maxP;
      });
    }

    const getEff = (p: Product) =>
      p.isFree
        ? 0
        : p.discountPrice > 0 && p.discountPrice < p.regularPrice
          ? p.discountPrice
          : p.regularPrice;

    const sorted = [...list];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => getEff(a) - getEff(b));
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => getEff(b) - getEff(a));
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (sortBy === 'popular') {
      sorted.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
    }
    return sorted;
  }, [products, categoryId, searchQuery, discovery, maxPrice, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-7">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            {lang === 'bn' ? 'মার্কেটপ্লেস দেখুন' : 'Explore Marketplace'}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {lang === 'bn'
              ? 'প্রিমিয়াম APK, মাস্টার প্রম্পট, HTML টেমপ্লেট, সোর্স কোড ও ডিজিটাল টুলস খুঁজুন।'
              : 'Search across APKs, Master Prompts, HTML templates, source code, scripts, and tools.'}
          </p>
        </div>
        <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
          {lang === 'bn'
            ? `মোট ${filtered.length}টির মধ্যে ${paginated.length}টি প্রোডাক্ট`
            : `Showing ${paginated.length} of ${filtered.length} products`}
        </p>
      </div>

      <WalletStatusBar
        isAuthenticated={isAuthenticated}
        walletBalance={walletBalance}
        currencySymbol={currencySymbol}
        onDeposit={onOpenDeposit}
        onHistory={onOpenHistory}
        onSignIn={onOpenAuth}
      />

      {/* Filter Toolbar */}
      <div className="glass-panel glass-glow-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 opacity-55" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={
                lang === 'bn'
                  ? 'প্রোডাক্ট, প্রজেক্ট নাম, প্রম্পট বা APK খুঁজুন...'
                  : 'Search products, project name, prompts, APK...'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none min-h-[44px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="number"
              min={0}
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder={`Max Price (${currencySymbol})`}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent font-mono-tabular focus:outline-none min-h-[44px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 shrink-0 opacity-60" />
            <select
              value={discovery}
              onChange={(e) => {
                setDiscovery(e.target.value as DiscoveryFilter);
                setPage(1);
              }}
              aria-label="Filter collection"
              className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none min-h-[44px]"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg-surface-solid)',
              }}
            >
              <option value="all">{lang === 'bn' ? 'সব রিলিজ' : 'All Releases'}</option>
              <option value="popular">{lang === 'bn' ? 'জনপ্রিয় ও বেস্ট সেলার' : 'Popular & Best Sellers'}</option>
              <option value="latest">{lang === 'bn' ? 'সর্বশেষ যুক্ত' : 'Latest Additions'}</option>
              <option value="rated">{lang === 'bn' ? 'সেরা রেটিং (৪.৫+)' : 'Highest Rated (4.5+)'}</option>
              <option value="discounted">{lang === 'bn' ? 'ডিসকাউন্ট অফার' : 'Discounted Offers'}</option>
              <option value="free">{lang === 'bn' ? 'ফ্রি প্রোডাক্ট' : 'Free Products'}</option>
              <option value="rewarded">{lang === 'bn' ? 'বিজ্ঞাপন দেখে আনলক' : 'Watch Ads & Unlock'}</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent focus:outline-none min-h-[44px]"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg-surface-solid)',
              }}
            >
              <option value="latest">{lang === 'bn' ? 'ক্রম: সর্বশেষ' : 'Sort: Latest'}</option>
              <option value="popular">{lang === 'bn' ? 'ক্রম: জনপ্রিয়' : 'Sort: Popular'}</option>
              <option value="rating">{lang === 'bn' ? 'ক্রম: সেরা রেটিং' : 'Sort: Highest Rated'}</option>
              <option value="price-asc">{lang === 'bn' ? 'দাম: কম থেকে বেশি' : 'Price: Low to High'}</option>
              <option value="price-desc">{lang === 'bn' ? 'দাম: বেশি থেকে কম' : 'Price: High to Low'}</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setCategoryId('all');
              setPage(1);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[36px] cursor-pointer"
            style={{
              backgroundColor: categoryId === 'all' ? 'var(--accent-primary)' : 'var(--accent-soft)',
              color: categoryId === 'all' ? 'var(--accent-foreground)' : 'var(--text-secondary)',
            }}
          >
            {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setCategoryId(cat.id);
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[36px] cursor-pointer"
              style={{
                backgroundColor: categoryId === cat.id ? 'var(--accent-primary)' : 'var(--accent-soft)',
                color: categoryId === cat.id ? 'var(--accent-foreground)' : 'var(--text-secondary)',
              }}
            >
              {pickLangText(lang, cat.name, cat.nameBn)}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {paginated.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center space-y-3">
          <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            {lang === 'bn' ? 'কোনো ডিজিটাল প্রোডাক্ট পাওয়া যায়নি' : 'No matching digital products found'}
          </p>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {lang === 'bn'
              ? 'সার্চ টেক্সট পরিবর্তন করুন বা অন্য ক্যাটাগরি বেছে নিন।'
              : 'Try clearing your search terms or selecting a different category.'}
          </p>
          <RippleButton
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategoryId('all');
              setDiscovery('all');
              setMaxPrice('');
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold border"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            {lang === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
          </RippleButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {paginated.map((prod) => {
            const cat = categories.find((c) => c.id === prod.categoryId);
            return (
              <ProductCard
                key={prod.id}
                product={prod}
                localizedCategoryName={pickLangText(lang, cat?.name || prod.categoryName, cat?.nameBn)}
                currencySymbol={currencySymbol}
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
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <RippleButton
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 min-h-[40px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </RippleButton>
          <span className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
            Page {safePage} of {totalPages}
          </span>
          <RippleButton
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 min-h-[40px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </RippleButton>
        </div>
      )}
    </div>
  );
}
