import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdCampaign,
  AppNotification,
  Category,
  PaymentMethod,
  Product,
  Review,
  SiteSettings,
  ThemePreset,
  UserProfile,
} from '../types';

export interface BootstrapDefaults {
  siteSettings: SiteSettings;
  categories: Category[];
  products: Product[];
  paymentMethods: PaymentMethod[];
  adCampaigns: AdCampaign[];
}

export async function fetchBootstrapDefaults(): Promise<BootstrapDefaults> {
  const res = await fetch('/api/bootstrap-defaults');
  if (!res.ok) throw new Error('Failed to load marketplace defaults.');
  return (await res.json()) as BootstrapDefaults;
}

export async function loadMarketplaceCatalog(): Promise<BootstrapDefaults> {
  const defaults = await fetchBootstrapDefaults();
  try {
    const [settingsSnap, catSnap, prodSnap, pmSnap, adSnap] = await Promise.all([
      getDoc(doc(db, 'siteSettings', 'global')),
      getDocs(query(collection(db, 'categories'), orderBy('order', 'asc'), limit(100))),
      getDocs(query(collection(db, 'products'), limit(200))),
      getDocs(query(collection(db, 'paymentMethods'), orderBy('order', 'asc'), limit(50))),
      getDocs(query(collection(db, 'adCampaigns'), limit(50))),
    ]);

    const rawSiteSettings = settingsSnap.exists()
      ? (settingsSnap.data() as SiteSettings)
      : defaults.siteSettings;
    const siteSettings: SiteSettings =
      rawSiteSettings.announcementText && /urontopay/i.test(rawSiteSettings.announcementText)
        ? { ...rawSiteSettings, announcementText: defaults.siteSettings.announcementText }
        : rawSiteSettings;
    const categories = !catSnap.empty
      ? catSnap.docs.map((d) => d.data() as Category)
      : defaults.categories;
    const products = !prodSnap.empty
      ? prodSnap.docs.map((d) => d.data() as Product)
      : defaults.products;
    const paymentMethods = !pmSnap.empty
      ? pmSnap.docs.map((d) => d.data() as PaymentMethod)
      : defaults.paymentMethods;
    const adCampaigns = !adSnap.empty
      ? adSnap.docs.map((d) => d.data() as AdCampaign)
      : defaults.adCampaigns;

    return { siteSettings, categories, products, paymentMethods, adCampaigns };
  } catch (err) {
    console.warn('Using initial catalog fallback:', err);
    return defaults;
  }
}

export async function syncUserProfileToFirestore(profile: {
  uid: string;
  accountId: string;
  displayName: string;
  photoURL?: string;
  preferredTheme: ThemePreset;
  referralCode: string;
  email: string;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', profile.uid);
  const privateRef = doc(db, 'users', profile.uid, 'private', 'info');

  try {
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        uid: profile.uid,
        accountId: profile.accountId,
        displayName: profile.displayName.slice(0, 100) || 'Member',
        photoURL: (profile.photoURL || '').slice(0, 1000),
        preferredTheme: ALLOWED_THEMES.includes(profile.preferredTheme) ? profile.preferredTheme : 'glass-purple',
        referralCode: profile.referralCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const privExisting = await getDoc(privateRef);
    if (!privExisting.exists()) {
      await setDoc(privateRef, {
        uid: profile.uid,
        email: profile.email,
        emailVerified: profile.emailVerified,
        phone: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        privateRef,
        {
          uid: profile.uid,
          email: profile.email,
          emailVerified: profile.emailVerified,
          phone: (privExisting.data().phone as string) || '',
          createdAt: privExisting.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    }

    const finalSnap = await getDoc(userRef);
    const data = finalSnap.data() as UserProfile | undefined;
    return {
      uid: profile.uid,
      accountId: data?.accountId || profile.accountId,
      displayName: data?.displayName || profile.displayName,
      photoURL: data?.photoURL || profile.photoURL,
      preferredTheme: data?.preferredTheme || profile.preferredTheme,
      referralCode: data?.referralCode || profile.referralCode,
      email: profile.email,
      emailVerified: profile.emailVerified,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${profile.uid}`);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { displayName?: string; photoURL?: string; preferredTheme?: ThemePreset }
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const current = snap.data();
    const requestedTheme = updates.preferredTheme ?? current.preferredTheme ?? 'glass-purple';
    await setDoc(userRef, {
      uid: current.uid,
      accountId: current.accountId,
      referralCode: current.referralCode,
      createdAt: current.createdAt,
      displayName: (updates.displayName ?? current.displayName ?? 'Member').slice(0, 100),
      photoURL: (updates.photoURL ?? current.photoURL ?? '').slice(0, 1000),
      preferredTheme: ALLOWED_THEMES.includes(requestedTheme) ? requestedTheme : 'glass-purple',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveCategoryToFirestore(category: Category): Promise<void> {
  const ref = doc(db, 'categories', category.id);
  const safeName = (category.name || category.nameBn || 'Category').trim().slice(0, 80);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      id: category.id,
      name: safeName.length >= 2 ? safeName : 'Category',
      nameBn: (category.nameBn || '').trim().slice(0, 120),
      slug: category.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 80) || category.id,
      description: (category.description || '').slice(0, 400),
      descriptionBn: (category.descriptionBn || '').slice(0, 600),
      imageUrl: (category.imageUrl || '').slice(0, 1000),
      order: Number(category.order || 0),
      isActive: Boolean(category.isActive),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${category.id}`);
  }
}

export async function deleteCategoryFromFirestore(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveProductToFirestore(product: Product): Promise<void> {
  const ref = doc(db, 'products', product.id);
  try {
    const existing = await getDoc(ref);
    const cleanGallery = (product.galleryImages || [])
      .filter((u) => typeof u === 'string' && u.trim().length > 0)
      .slice(0, 12);
    const cleanSections = (product.descriptionSections || [])
      .filter((s) => s && (typeof s.heading === 'string' || typeof s.headingBn === 'string') && (s.heading.trim().length > 0 || (s.headingBn || '').trim().length > 0))
      .slice(0, 20)
      .map((s, idx) => ({
        id: s.id || `sec_${idx + 1}`,
        heading: (s.heading || s.headingBn || `Section ${idx + 1}`).trim().slice(0, 120),
        headingBn: (s.headingBn || '').trim().slice(0, 160),
        content: (s.content || s.contentBn || '').slice(0, 4000),
        contentBn: (s.contentBn || '').slice(0, 6000),
        images: (s.images || []).filter(Boolean).slice(0, 6),
        videoUrl: (s.videoUrl || '').slice(0, 500),
        order: Number(s.order ?? idx + 1),
      }));

    const safeTitle = (product.title || product.titleBn || 'Digital Product').trim().slice(0, 140);
    const safeShort = (product.shortDescription || product.shortDescriptionBn || safeTitle).trim().slice(0, 280);
    const safeDesc = (product.description || product.descriptionBn || safeShort).trim().slice(0, 6000);
    const safeSlug =
      product.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-|-$/g, '').slice(0, 140) ||
      product.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-');

    await setDoc(ref, {
      id: product.id,
      title: safeTitle.length >= 2 ? safeTitle : 'Digital Product',
      titleBn: (product.titleBn || '').trim().slice(0, 200),
      projectName: (product.projectName || 'DEVELOPER MAHIR').trim().slice(0, 100),
      slug: safeSlug.length >= 2 ? safeSlug : `prod-${Date.now().toString(36)}`,
      shortDescription: safeShort.length >= 4 ? safeShort : `${safeTitle} release`,
      shortDescriptionBn: (product.shortDescriptionBn || '').trim().slice(0, 400),
      description: safeDesc.length >= 4 ? safeDesc : `${safeTitle} digital package`,
      descriptionBn: (product.descriptionBn || '').trim().slice(0, 8000),
      descriptionSections: cleanSections,
      categoryId: product.categoryId,
      categoryName: product.categoryName.slice(0, 80),
      productType: product.productType.slice(0, 64),
      thumbnailUrl: (product.thumbnailUrl || '').slice(0, 1000),
      bannerImageUrl: (product.bannerImageUrl || '').slice(0, 1000),
      galleryImages: cleanGallery,
      demoVideoUrl: (product.demoVideoUrl || '').slice(0, 1000),
      version: (product.version || 'v1.0').slice(0, 40),
      fileSize: (product.fileSize || '').slice(0, 40),
      compatibility: (product.compatibility || '').slice(0, 200),
      compatibilityBn: (product.compatibilityBn || '').slice(0, 300),
      instructions: (product.instructions || '').slice(0, 3000),
      instructionsBn: (product.instructionsBn || '').slice(0, 4000),
      regularPrice: Math.max(0, Number(product.regularPrice || 0)),
      discountPrice: Math.max(0, Number(product.discountPrice || 0)),
      isFree: Boolean(product.isFree),
      adUnlockEnabled: Boolean(product.adUnlockEnabled),
      requiredAdViews: Math.max(0, Math.min(50, Number(product.requiredAdViews || 0))),
      status: product.status || 'active',
      featured: Boolean(product.featured),
      trending: Boolean(product.trending),
      bestSeller: Boolean(product.bestSeller),
      recommended: Boolean(product.recommended),
      rating: Number(product.rating || 5),
      reviewCount: Number(product.reviewCount || 0),
      salesCount: Number(product.salesCount || 0),
      hasDeliverable: Boolean(product.hasDeliverable),
      deliverableLabel: (product.deliverableLabel || '').slice(0, 120),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function deleteProductFromFirestore(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

const ALLOWED_THEMES: ThemePreset[] = [
  'glass-purple',
  'midnight-blue',
  'luxury-silver',
  'emerald-obsidian',
  'sunset-rose',
  'champagne-gold',
  'arctic-frost',
  'crimson-carbon',
];

export async function saveSiteSettingsToFirestore(settings: SiteSettings): Promise<void> {
  const ref = doc(db, 'siteSettings', 'global');
  const safeTheme: ThemePreset = ALLOWED_THEMES.includes(settings.defaultTheme)
    ? settings.defaultTheme
    : 'glass-purple';
  const freq = Number(settings.popupFrequencyHours ?? 24);
  try {
    await setDoc(ref, {
      id: 'global',
      siteName: (settings.siteName || 'DEVELOPER MAHIR').trim().slice(0, 80) || 'DEVELOPER MAHIR',
      domain: (settings.domain || 'dev-mahir.site').trim().slice(0, 120) || 'dev-mahir.site',
      currencySymbol: (settings.currencySymbol || '৳').trim().slice(0, 8) || '৳',
      defaultTheme: safeTheme,
      heroHeadline: (settings.heroHeadline || 'Precision Digital Products for Builders & Creators').trim().slice(0, 160),
      heroHeadlineBn: (settings.heroHeadlineBn || '').trim().slice(0, 220),
      heroDescription: (settings.heroDescription || '').slice(0, 400),
      heroDescriptionBn: (settings.heroDescriptionBn || '').slice(0, 600),
      heroBannerUrl: (settings.heroBannerUrl || '').slice(0, 1000),
      heroCtaText: (settings.heroCtaText || '').slice(0, 60),
      heroCtaTextBn: (settings.heroCtaTextBn || '').slice(0, 80),
      featuredProductId: (settings.featuredProductId || '').slice(0, 128),
      announcementEnabled: Boolean(settings.announcementEnabled),
      announcementText: (settings.announcementText || '').slice(0, 200),
      announcementTextBn: (settings.announcementTextBn || '').slice(0, 300),
      popupEnabled: Boolean(settings.popupEnabled),
      popupTitle: (settings.popupTitle || '').slice(0, 120),
      popupTitleBn: (settings.popupTitleBn || '').slice(0, 160),
      popupDescription: (settings.popupDescription || '').slice(0, 400),
      popupDescriptionBn: (settings.popupDescriptionBn || '').slice(0, 600),
      popupImageUrl: (settings.popupImageUrl || '').slice(0, 1000),
      popupFrequencyHours: Number.isFinite(freq) ? Math.max(0, Math.min(720, freq)) : 24,
      telegramUrl: (settings.telegramUrl || '').slice(0, 300),
      tiktokUrl: (settings.tiktokUrl || '').slice(0, 300),
      youtubeUrl: (settings.youtubeUrl || '').slice(0, 300),
      supportEmail: (settings.supportEmail || '').slice(0, 200),
      supportTelegram: (settings.supportTelegram || '').slice(0, 300),
      footerText: (settings.footerText || '').slice(0, 300),
      footerTextBn: (settings.footerTextBn || '').slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteSettings/global');
  }
}

export async function savePaymentMethodToFirestore(method: PaymentMethod): Promise<void> {
  const ref = doc(db, 'paymentMethods', method.id);
  try {
    await setDoc(ref, {
      id: method.id,
      name: method.name.slice(0, 80),
      provider: method.provider.slice(0, 40),
      mode: method.mode,
      merchantNumber: (method.merchantNumber || '').slice(0, 80),
      minDeposit: Math.max(1, Number(method.minDeposit || 10)),
      maxDeposit: Math.max(1, Number(method.maxDeposit || 25000)),
      instructions: method.instructions.slice(0, 1000),
      isActive: Boolean(method.isActive),
      order: Number(method.order || 1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentMethods/${method.id}`);
  }
}

export async function deletePaymentMethodFromFirestore(methodId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'paymentMethods', methodId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `paymentMethods/${methodId}`);
  }
}

export async function saveAdCampaignToFirestore(campaign: AdCampaign): Promise<void> {
  const ref = doc(db, 'adCampaigns', campaign.id);
  try {
    await setDoc(ref, {
      id: campaign.id,
      providerName: campaign.providerName.slice(0, 60),
      placement: campaign.placement,
      adFormat: campaign.adFormat,
      adUnitId: (campaign.adUnitId || '').slice(0, 160),
      supportsRewarded: campaign.adFormat === 'rewarded' && Boolean(campaign.supportsRewarded),
      isActive: Boolean(campaign.isActive),
      dailyUserLimit: Math.max(0, Math.min(100, Number(campaign.dailyUserLimit || 0))),
      rewardAmountBdt: Math.max(0, Number(campaign.rewardAmountBdt || 0)),
      frequencySeconds: Math.max(0, Number(campaign.frequencySeconds || 0)),
      eligibleProductIds: (campaign.eligibleProductIds || []).slice(0, 50),
      startDate: campaign.startDate || '',
      endDate: campaign.endDate || '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adCampaigns/${campaign.id}`);
  }
}

export async function deleteAdCampaignFromFirestore(campaignId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adCampaigns', campaignId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `adCampaigns/${campaignId}`);
  }
}

export async function loadProductReviews(productId: string): Promise<Review[]> {
  try {
    const q = query(
      collection(db, 'reviews'),
      where('productId', '==', productId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id as string,
        productId: data.productId as string,
        userId: data.userId as string,
        userName: data.userName as string,
        rating: Number(data.rating),
        comment: data.comment as string,
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export async function submitProductReview(review: {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'reviews', review.id), {
      ...review,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${review.id}`);
  }
}

export async function broadcastNotificationToFirestore(notif: {
  id: string;
  title: string;
  message: string;
  type: AppNotification['type'];
}): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), {
      id: notif.id,
      userId: 'all',
      title: notif.title.slice(0, 120),
      message: notif.message.slice(0, 600),
      type: notif.type,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notif.id}`);
  }
}

export async function loadBroadcastNotifications(): Promise<AppNotification[]> {
  try {
    const q = query(collection(db, 'notifications'), where('userId', '==', 'all'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.id as string,
        userId: data.userId as string,
        title: data.title as string,
        message: data.message as string,
        type: data.type as AppNotification['type'],
        isRead: Boolean(data.isRead),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export async function seedInitialDataToFirestore(defaults: BootstrapDefaults): Promise<void> {
  await saveSiteSettingsToFirestore(defaults.siteSettings);
  for (const cat of defaults.categories) {
    await saveCategoryToFirestore(cat);
  }
  for (const prod of defaults.products) {
    await saveProductToFirestore(prod);
  }
  for (const pm of defaults.paymentMethods) {
    await savePaymentMethodToFirestore(pm);
  }
  for (const ad of defaults.adCampaigns) {
    await saveAdCampaignToFirestore(ad);
  }
}
