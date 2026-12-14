import fs from 'node:fs';
import path from 'node:path';
import { db, PRIVATE_FILES_DIR } from './db.ts';

export const INITIAL_SITE_SETTINGS = {
  id: 'global',
  siteName: 'DEVELOPER MAHIR',
  domain: 'dev-mahir.site',
  currencySymbol: '৳',
  defaultTheme: 'glass-purple',
  heroHeadline: 'Precision Digital Products for Builders & Creators',
  heroDescription:
    'Verified Android APKs, production AI Studio Master Prompts, glassmorphic HTML templates, and modular source code with instant wallet delivery.',
  heroBannerUrl: '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
  heroCtaText: 'Explore Store',
  featuredProductId: 'prod_ai_studio_architect',
  announcementEnabled: true,
  announcementText: 'Instant Automated Wallet Checkout · Secure Digital Delivery · Earn ৳5 per referral',
  popupEnabled: true,
  popupTitle: 'Welcome to Developer Mahir',
  popupDescription: 'Explore premium digital products, applications, AI prompts and more.',
  popupImageUrl: '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
  popupFrequencyHours: 24,
  telegramUrl: 'https://t.me/developermahir',
  tiktokUrl: 'https://www.tiktok.com/@developermahir',
  youtubeUrl: 'https://www.youtube.com/@developermahir',
  supportEmail: 'support@dev-mahir.site',
  supportTelegram: 'https://t.me/developermahir_support',
  footerText: '© 2026 DEVELOPER MAHIR · dev-mahir.site — Digital Commerce Platform',
};

export const INITIAL_CATEGORIES = [
  {
    id: 'cat_premium_apk',
    name: 'Premium APK',
    slug: 'premium-apk',
    description: 'Verified Android utilities, productivity tools, and companion builds.',
    imageUrl: '/src/assets/images/cat_premium_apk_1797228863422.jpg',
    order: 1,
    isActive: true,
  },
  {
    id: 'cat_ai_prompts',
    name: 'AI Prompts',
    slug: 'ai-prompts',
    description: 'Production-tested AI Studio Master Prompts and multi-agent architectures.',
    imageUrl: '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
    order: 2,
    isActive: true,
  },
  {
    id: 'cat_web_templates',
    name: 'Website Templates',
    slug: 'website-templates',
    description: 'Responsive HTML, CSS, and React landing systems ready for deployment.',
    imageUrl: '/src/assets/images/cat_web_templates_1797228864430.jpg',
    order: 3,
    isActive: true,
  },
  {
    id: 'cat_source_code',
    name: 'Source Code',
    slug: 'source-code',
    description: 'Full-stack TypeScript, Firebase, and SaaS starter codebases.',
    imageUrl: '/src/assets/images/cat_source_code_1797228863143.jpg',
    order: 4,
    isActive: true,
  },
  {
    id: 'cat_scripts',
    name: 'Scripts',
    slug: 'scripts',
    description: 'Automation utilities, build pipelines, and developer CLI scripts.',
    imageUrl: '/src/assets/images/cat_source_code_1797228863143.jpg',
    order: 5,
    isActive: true,
  },
  {
    id: 'cat_digital_tools',
    name: 'Digital Tools',
    slug: 'digital-tools',
    description: 'Standalone software bundles, design tokens, and creator toolkits.',
    imageUrl: '/src/assets/images/cat_digital_tools_1797228864797.jpg',
    order: 6,
    isActive: true,
  },
];

export const INITIAL_PRODUCTS = [
  {
    id: 'prod_ai_studio_architect',
    title: 'Premium AI Website Master Prompt',
    projectName: 'MAHIR ECOMMERCE',
    slug: 'premium-ai-website-master-prompt',
    shortDescription: 'Complete system blueprint prompt engineered for production React, TypeScript, and Firebase digital stores.',
    description:
      'A meticulously structured master prompt designed for senior-grade architecture generation in AI Studio. Includes strict security rules, modular folder layouts, responsive layout invariants, and error-boundary patterns. Unlocks immediately with a single-click Copy Prompt viewer.',
    descriptionSections: [
      {
        id: 'sec_1',
        heading: 'Website Features',
        content: 'Includes full glassmorphism design tokens, responsive storefront grids, dynamic category routing, search & filtering, and instant digital delivery views.',
        images: ['/src/assets/images/hero_digital_marketplace_1797228861575.jpg'],
        videoUrl: '',
        order: 1,
      },
      {
        id: 'sec_2',
        heading: 'Admin Panel Details',
        content: 'Covers role-based administrator protection, product & media management, wallet ledger oversight, deposit verification, and analytics charts.',
        images: ['/src/assets/images/cat_web_templates_1797228864430.jpg'],
        videoUrl: '',
        order: 2,
      },
      {
        id: 'sec_3',
        heading: 'Installation Instructions',
        content: 'Purchase to unlock the complete prompt text, click Copy Prompt, and paste it directly into AI Studio system instructions or project brief.',
        images: [],
        videoUrl: '',
        order: 3,
      },
      {
        id: 'sec_4',
        heading: 'Requirements',
        content: 'Compatible with Google AI Studio, Gemini, Claude, and modern TypeScript + React workflows.',
        images: [],
        videoUrl: '',
        order: 4,
      },
    ],
    categoryId: 'cat_ai_prompts',
    categoryName: 'AI Prompts',
    productType: 'ai_prompt',
    thumbnailUrl: '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
    bannerImageUrl: '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
    galleryImages: [
      '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
      '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
    ],
    demoVideoUrl: '',
    version: 'v3.2',
    fileSize: '18 KB Text',
    compatibility: 'AI Studio, Gemini, Claude, GPT',
    instructions: 'Purchase to unlock the complete prompt text and copy it directly into your AI Studio system instructions.',
    regularPrice: 35,
    discountPrice: 20,
    isFree: false,
    adUnlockEnabled: true,
    requiredAdViews: 5,
    status: 'active' as const,
    featured: true,
    trending: true,
    bestSeller: true,
    recommended: true,
    rating: 4.9,
    reviewCount: 42,
    salesCount: 168,
    hasDeliverable: true,
    deliverableLabel: 'Instant Prompt Unlock',
  },
  {
    id: 'prod_mahir_sysmon_apk',
    title: 'Mahir NetGuard Pro APK',
    projectName: 'NETGUARD MOBILE',
    slug: 'mahir-netguard-pro-apk',
    shortDescription: 'Lightweight Android network analyzer, latency inspector, and local firewall companion.',
    description:
      'Signed Android APK utility built for developers and power users to inspect real-time socket throughput, DNS response timing, and per-app bandwidth consumption without root access. Purchase directly for ৳10 or watch verified rewarded ads to unlock free.',
    descriptionSections: [
      {
        id: 'sec_apk_1',
        heading: 'Core Utility Features',
        content: 'Real-time packet throughput gauge, DNS lookup latency profiler, and zero-root local firewall rules.',
        images: ['/src/assets/images/cat_premium_apk_1797228863422.jpg'],
        videoUrl: '',
        order: 1,
      },
      {
        id: 'sec_apk_2',
        heading: 'Installation Instructions',
        content: 'Download the signed APK package after unlocking, allow installation from your browser or file manager, and launch NetGuard Pro.',
        images: [],
        videoUrl: '',
        order: 2,
      },
      {
        id: 'sec_apk_3',
        heading: 'Device Requirements',
        content: 'Android 9.0 or newer, ARM64 / Universal ABI, minimum 45 MB free storage.',
        images: [],
        videoUrl: '',
        order: 3,
      },
    ],
    categoryId: 'cat_premium_apk',
    categoryName: 'Premium APK',
    productType: 'apk',
    thumbnailUrl: '/src/assets/images/cat_premium_apk_1797228863422.jpg',
    bannerImageUrl: '/src/assets/images/cat_premium_apk_1797228863422.jpg',
    galleryImages: [
      '/src/assets/images/cat_premium_apk_1797228863422.jpg',
      '/src/assets/images/cat_digital_tools_1797228864797.jpg',
    ],
    demoVideoUrl: '',
    version: 'v2.4.1',
    fileSize: '14.2 MB',
    compatibility: 'Android 9.0+ (ARM64 / Universal)',
    instructions: 'After unlocking, tap Download APK, enable Install Unknown Apps on Android if prompted, and install.',
    regularPrice: 25,
    discountPrice: 10,
    isFree: false,
    adUnlockEnabled: true,
    requiredAdViews: 3,
    status: 'active' as const,
    featured: true,
    trending: true,
    bestSeller: true,
    recommended: false,
    rating: 4.8,
    reviewCount: 31,
    salesCount: 245,
    hasDeliverable: true,
    deliverableLabel: 'Signed APK Package',
  },
  {
    id: 'prod_obsidian_glass_html',
    title: 'Obsidian Glass SaaS HTML Template',
    projectName: 'OBSIDIAN UI KIT',
    slug: 'obsidian-glass-saas-html-template',
    shortDescription: 'Multi-page responsive HTML5 & Tailwind CSS kit with pricing, docs, and dashboard layouts.',
    description:
      'Clean semantic HTML5 + Tailwind CSS template pack featuring 6 responsive page layouts, zero external bloated frameworks, accessible keyboard navigation, and theme-token CSS variables ready for immediate deployment.',
    descriptionSections: [
      {
        id: 'sec_html_1',
        heading: 'Included Pages & Components',
        content: 'Landing hero, SaaS pricing table, documentation portal, authentication views, and analytics dashboard shell.',
        images: ['/src/assets/images/cat_web_templates_1797228864430.jpg'],
        videoUrl: '',
        order: 1,
      },
      {
        id: 'sec_html_2',
        heading: 'Requirements',
        content: 'Any modern web browser, Node.js 18+ optional for Tailwind CLI compilation.',
        images: [],
        videoUrl: '',
        order: 2,
      },
    ],
    categoryId: 'cat_web_templates',
    categoryName: 'Website Templates',
    productType: 'template',
    thumbnailUrl: '/src/assets/images/cat_web_templates_1797228864430.jpg',
    bannerImageUrl: '/src/assets/images/cat_web_templates_1797228864430.jpg',
    galleryImages: [
      '/src/assets/images/cat_web_templates_1797228864430.jpg',
      '/src/assets/images/hero_digital_marketplace_1797228861575.jpg',
    ],
    demoVideoUrl: '',
    version: 'v1.8',
    fileSize: '4.6 MB ZIP',
    compatibility: 'HTML5, Tailwind v4, Any Static Host',
    instructions: 'Download the ZIP archive, extract files, and open index.html or run npm install && npm run build.',
    regularPrice: 80,
    discountPrice: 50,
    isFree: false,
    adUnlockEnabled: false,
    requiredAdViews: 0,
    status: 'active' as const,
    featured: true,
    trending: false,
    bestSeller: true,
    recommended: true,
    rating: 4.9,
    reviewCount: 19,
    salesCount: 94,
    hasDeliverable: true,
    deliverableLabel: 'HTML/CSS ZIP Bundle',
  },
  {
    id: 'prod_react_commerce_kit',
    title: 'Full-Stack React + Express Auth Boilerplate',
    projectName: 'MAHIR STARTER',
    slug: 'full-stack-react-express-auth-boilerplate',
    shortDescription: 'Production TypeScript starter with role-based access, audit logs, and SQLite ledger.',
    description:
      'Save weeks of backend setup with a modular TypeScript + Express + React starter containing Firebase ID token verification, atomic SQLite ledger transactions, and clean component architecture.',
    descriptionSections: [
      {
        id: 'sec_kit_1',
        heading: 'Backend Architecture',
        content: 'Express REST routes, SQLite WAL mode transactions, audit log table, and rate-limited authentication helpers.',
        images: ['/src/assets/images/cat_source_code_1797228863143.jpg'],
        videoUrl: '',
        order: 1,
      },
    ],
    categoryId: 'cat_source_code',
    categoryName: 'Source Code',
    productType: 'source_code',
    thumbnailUrl: '/src/assets/images/cat_source_code_1797228863143.jpg',
    bannerImageUrl: '/src/assets/images/cat_source_code_1797228863143.jpg',
    galleryImages: ['/src/assets/images/cat_source_code_1797228863143.jpg'],
    demoVideoUrl: '',
    version: 'v4.0',
    fileSize: '8.4 MB ZIP',
    compatibility: 'Node.js 20+, React 19, TypeScript',
    instructions: 'Unzip archive, copy .env.example to .env, run npm install && npm run dev.',
    regularPrice: 180,
    discountPrice: 120,
    isFree: false,
    adUnlockEnabled: false,
    requiredAdViews: 0,
    status: 'active' as const,
    featured: false,
    trending: true,
    bestSeller: false,
    recommended: true,
    rating: 5.0,
    reviewCount: 14,
    salesCount: 58,
    hasDeliverable: true,
    deliverableLabel: 'Full Source ZIP',
  },
  {
    id: 'prod_tailwind_token_script',
    title: 'CSS Theme Token Generator Script',
    projectName: 'TOKEN STUDIO',
    slug: 'css-theme-token-generator-script',
    shortDescription: 'Free developer CLI & prompt pack to generate WCAG-compliant multi-theme CSS variables.',
    description:
      'A free community release from Developer Mahir. Generates light, dark, and glassmorphism color scales with automatic contrast verification.',
    descriptionSections: [
      {
        id: 'sec_scr_1',
        heading: 'Usage Overview',
        content: 'Run the Node CLI or copy the generated CSS custom properties straight into Tailwind v4 global stylesheets.',
        images: [],
        videoUrl: '',
        order: 1,
      },
    ],
    categoryId: 'cat_scripts',
    categoryName: 'Scripts',
    productType: 'script',
    thumbnailUrl: '/src/assets/images/cat_digital_tools_1797228864797.jpg',
    bannerImageUrl: '/src/assets/images/cat_digital_tools_1797228864797.jpg',
    galleryImages: ['/src/assets/images/cat_digital_tools_1797228864797.jpg'],
    demoVideoUrl: '',
    version: 'v1.2',
    fileSize: '64 KB ZIP',
    compatibility: 'Node.js 18+, Browser ESM',
    instructions: 'Claim free access to download the script package or copy the CLI snippet immediately.',
    regularPrice: 0,
    discountPrice: 0,
    isFree: true,
    adUnlockEnabled: false,
    requiredAdViews: 0,
    status: 'active' as const,
    featured: false,
    trending: false,
    bestSeller: false,
    recommended: true,
    rating: 4.7,
    reviewCount: 27,
    salesCount: 312,
    hasDeliverable: true,
    deliverableLabel: 'Free Script Download',
  },
  {
    id: 'prod_ecommerce_ui_prompt',
    title: 'Website Development Prompt — Luxury Storefront',
    projectName: 'STOREFRONT PRO',
    slug: 'website-development-prompt-luxury-storefront',
    shortDescription: 'Focused prompt specification for building high-converting e-commerce storefronts.',
    description:
      'Includes structured layout specs, typography scales, product card rules, checkout validation flows, and mobile sticky thresholds. Watch 2 rewarded ads or purchase directly for ৳15.',
    descriptionSections: [
      {
        id: 'sec_ecom_1',
        heading: 'Prompt Sections Included',
        content: 'Storefront hero layout, tabular pricing cards, checkout validation rules, and responsive drawer navigation.',
        images: ['/src/assets/images/cat_ai_prompts_1797228863445.jpg'],
        videoUrl: '',
        order: 1,
      },
    ],
    categoryId: 'cat_ai_prompts',
    categoryName: 'AI Prompts',
    productType: 'ai_prompt',
    thumbnailUrl: '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
    bannerImageUrl: '/src/assets/images/cat_ai_prompts_1797228863445.jpg',
    galleryImages: ['/src/assets/images/cat_ai_prompts_1797228863445.jpg'],
    demoVideoUrl: '',
    version: 'v2.0',
    fileSize: '12 KB Text',
    compatibility: 'All Major LLMs & AI Builders',
    instructions: 'Unlock via wallet or rewarded ads to copy the complete prompt.',
    regularPrice: 25,
    discountPrice: 15,
    isFree: false,
    adUnlockEnabled: true,
    requiredAdViews: 2,
    status: 'active' as const,
    featured: false,
    trending: true,
    bestSeller: false,
    recommended: false,
    rating: 4.8,
    reviewCount: 16,
    salesCount: 89,
    hasDeliverable: true,
    deliverableLabel: 'Prompt + Ad Unlock',
  },
];

export const INITIAL_PAYMENT_METHODS = [
  {
    id: 'pm_bkash',
    name: 'bKash Personal / Merchant',
    provider: 'bkash',
    mode: 'manual' as const,
    merchantNumber: '01700-000000',
    minDeposit: 10,
    maxDeposit: 25000,
    instructions: 'Send Money or Make Payment to 01700-000000 using bKash App, then enter your exact BDT amount, sender number, and bKash Transaction ID (TrxID) below.',
    isActive: true,
    order: 1,
  },
  {
    id: 'pm_nagad',
    name: 'Nagad',
    provider: 'nagad',
    mode: 'manual' as const,
    merchantNumber: '01800-000000',
    minDeposit: 10,
    maxDeposit: 25000,
    instructions: 'Send Money to 01800-000000 via Nagad, then submit the exact amount and Nagad TxnID for verification.',
    isActive: true,
    order: 2,
  },
  {
    id: 'pm_rocket',
    name: 'Rocket (DBBL)',
    provider: 'rocket',
    mode: 'manual' as const,
    merchantNumber: '01900-000000-1',
    minDeposit: 20,
    maxDeposit: 20000,
    instructions: 'Transfer via Rocket to 01900-000000-1 and submit your transaction reference number.',
    isActive: true,
    order: 3,
  },
];

export const INITIAL_AD_CAMPAIGNS = [
  {
    id: 'ad_monetag_rewarded',
    providerName: 'Monetag',
    placement: 'reward_center' as const,
    adFormat: 'rewarded' as const,
    adUnitId: 'monetag-rewarded-zone-01',
    supportsRewarded: true,
    isActive: true,
    dailyUserLimit: 50,
    rewardAmountBdt: 0,
    frequencySeconds: 15,
    eligibleProductIds: ['prod_ai_studio_architect', 'prod_mahir_sysmon_apk', 'prod_ecommerce_ui_prompt'],
    startDate: '2026-01-01',
    endDate: '2027-12-31',
  },
  {
    id: 'ad_adsterra_rewarded',
    providerName: 'Adsterra',
    placement: 'details' as const,
    adFormat: 'rewarded' as const,
    adUnitId: 'adsterra-rewarded-slot-02',
    supportsRewarded: true,
    isActive: true,
    dailyUserLimit: 50,
    rewardAmountBdt: 0,
    frequencySeconds: 15,
    eligibleProductIds: ['prod_ai_studio_architect', 'prod_mahir_sysmon_apk', 'prod_ecommerce_ui_prompt'],
    startDate: '2026-01-01',
    endDate: '2027-12-31',
  },
  {
    id: 'ad_adsense_banner',
    providerName: 'Google AdSense',
    placement: 'homepage' as const,
    adFormat: 'banner' as const,
    adUnitId: 'ca-pub-display-banner',
    supportsRewarded: false,
    isActive: true,
    dailyUserLimit: 0,
    rewardAmountBdt: 0,
    frequencySeconds: 0,
    eligibleProductIds: [],
    startDate: '2026-01-01',
    endDate: '2027-12-31',
  },
];

export function ensureServerSeedData(): void {
  const now = new Date().toISOString();

  // Default primary automated gateway slot (disabled until admin configures credentials & enables it)
  const existingGateway = db
    .prepare('SELECT id, gateway_name, client_id_enc, secret_key_enc, brand_key_enc FROM gateway_configs WHERE id = ?')
    .get('urontopay') as
    | { id: string; gateway_name: string; client_id_enc: string; secret_key_enc: string; brand_key_enc: string }
    | undefined;
  if (!existingGateway) {
    db.prepare(`
      INSERT INTO gateway_configs (
        id, gateway_name, provider_type, enabled, mode, min_deposit, max_deposit, is_default, instructions, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'urontopay',
      'Instant Auto Pay',
      'urontopay',
      0,
      'live',
      10,
      50000,
      1,
      'Instant bKash, Nagad, Rocket & Card checkout verified automatically.',
      now
    );
  } else {
    if (existingGateway.gateway_name === 'Urontopay') {
      db.prepare('UPDATE gateway_configs SET gateway_name = ? WHERE id = ?').run('Instant Auto Pay', 'urontopay');
    }
    const hasDbCreds = Boolean(
      existingGateway.client_id_enc && existingGateway.secret_key_enc && existingGateway.brand_key_enc
    );
    const hasEnvCreds = Boolean(
      process.env.URONTOPAY_CLIENT_ID && process.env.URONTOPAY_SECRET_KEY && process.env.URONTOPAY_BRAND_KEY
    );
    if (!hasDbCreds && !hasEnvCreds) {
      db.prepare('UPDATE gateway_configs SET enabled = 0 WHERE id = ?').run('urontopay');
    }
  }

  // Default deposit bonus configuration (admin can enable/adjust anytime)
  const existingBonus = db.prepare('SELECT id FROM deposit_bonus_rules WHERE id = ?').get('default');
  if (!existingBonus) {
    db.prepare(`
      INSERT INTO deposit_bonus_rules (
        id, enabled, title, description, bonus_percent, min_deposit, max_bonus, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'default',
      0,
      'Special Deposit Bonus',
      'Get extra wallet balance automatically on qualifying deposits.',
      10,
      100,
      5000,
      now
    );
  }

  // Default official website app release record
  const existingApp = db.prepare('SELECT id FROM app_releases WHERE id = ?').get('official_app');
  if (!existingApp) {
    db.prepare(`
      INSERT INTO app_releases (
        id, app_name, version, changelog, enabled, download_count, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'official_app',
      'DEVELOPER MAHIR App',
      'v1.0.0',
      'Official mobile web app & Android APK companion for fast access to your wallet and downloads.',
      1,
      0,
      now
    );
  }

  // Default referral settings
  const refSettings = db.prepare('SELECT id FROM referral_settings WHERE id = ?').get('default');
  if (!refSettings) {
    db.prepare(`
      INSERT INTO referral_settings (
        id, enabled, reward_amount, min_qualifying_purchase,
        max_rewards_per_user, auto_approve, withdrawal_enabled,
        campaign_start, campaign_end, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('default', 1, 5, 10, 100, 1, 0, '2026-01-01', '2027-12-31', now);
  }

  const sampleFiles: Record<string, { name: string; content: string; mime: string; size: string; prompt?: string }> = {
    prod_ai_studio_architect: {
      name: 'ai-studio-master-prompt-v3.2.txt',
      mime: 'text/plain',
      size: '18 KB',
      prompt: `ROLE: Senior Full-Stack Architect & Product Designer\n\nOBJECTIVE:\nDesign and implement a modular, production-ready web application with strict client/server separation, atomic state transactions, and accessible typography.\n\nARCHITECTURE RULES:\n1. Separate public catalog metadata from private deliverables.\n2. Enforce server-side authorization on all mutations (wallets, orders, referrals, rewards).\n3. Maintain 60-30-10 color balance, tabular numerals for all prices, and 44px minimum touch targets.\n4. Validate every payload with strict allowlists and never expose secrets to client bundles.\n\nDELIVERABLE CHECKLIST:\n- Responsive storefront + detail view\n- Authenticated dashboard + ledger\n- Admin control panel with audit trail`,
      content: 'DEVELOPER MAHIR — AI Studio Master Prompt v3.2\nCopy the prompt from your My Purchases dashboard or use this archived text file.',
    },
    prod_mahir_sysmon_apk: {
      name: 'Mahir-NetGuard-Pro-v2.4.1.apk',
      mime: 'application/vnd.android.package-archive',
      size: '14.2 MB',
      content: 'DEVELOPER MAHIR SIGNED APK PACKAGE PLACEHOLDER BINARY (Replace with production APK upload from Admin Panel -> Product Management).',
    },
    prod_obsidian_glass_html: {
      name: 'obsidian-glass-html-template-v1.8.zip',
      mime: 'application/zip',
      size: '4.6 MB',
      content: 'PK\x03\x04 DEVELOPER MAHIR Obsidian Glass HTML Template Archive (Upload custom ZIP anytime via Admin Panel).',
    },
    prod_react_commerce_kit: {
      name: 'react-express-auth-boilerplate-v4.0.zip',
      mime: 'application/zip',
      size: '8.4 MB',
      content: 'PK\x03\x04 DEVELOPER MAHIR React + Express Boilerplate Archive (Upload custom ZIP anytime via Admin Panel).',
    },
    prod_tailwind_token_script: {
      name: 'css-theme-token-generator-v1.2.zip',
      mime: 'application/zip',
      size: '64 KB',
      prompt: `#!/usr/bin/env node\n// DEVELOPER MAHIR — CSS Theme Token Generator\nconst themes = ['glass-purple', 'luxury-silver', 'midnight-blue'];\nconsole.log('Generated accessible theme tokens for:', themes.join(', '));`,
      content: 'PK\x03\x04 DEVELOPER MAHIR Theme Token Generator Script Bundle.',
    },
    prod_ecommerce_ui_prompt: {
      name: 'luxury-storefront-prompt-v2.0.txt',
      mime: 'text/plain',
      size: '12 KB',
      prompt: `ROLE: Luxury E-Commerce UI/UX Lead\n\nBuild a clean storefront with:\n- Single 3-zone top bar (Wordmark, 4-5 nav links, 1 primary CTA)\n- Uniform product grid cards with tabular pricing\n- Contiguous product detail module with sticky gallery\n- Wallet-verified checkout with instant delivery state.`,
      content: 'DEVELOPER MAHIR — Luxury Storefront Development Prompt v2.0',
    },
  };

  for (const prod of INITIAL_PRODUCTS) {
    const existingSync = db.prepare('SELECT product_id FROM product_catalog_sync WHERE product_id = ?').get(prod.id);
    if (!existingSync) {
      db.prepare(`
        INSERT INTO product_catalog_sync (
          product_id, title, project_name, product_type, thumbnail_url, regular_price, discount_price,
          is_free, ad_unlock_enabled, required_ad_views, status, repeat_purchase_allowed, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        prod.id,
        prod.title,
        prod.projectName || 'DEVELOPER MAHIR',
        prod.productType,
        prod.thumbnailUrl,
        prod.regularPrice,
        prod.discountPrice,
        prod.isFree ? 1 : 0,
        prod.adUnlockEnabled ? 1 : 0,
        prod.requiredAdViews,
        prod.status,
        0,
        now
      );
    }

    const existingSecret = db.prepare('SELECT product_id FROM product_secrets WHERE product_id = ?').get(prod.id);
    if (!existingSecret && sampleFiles[prod.id]) {
      const sample = sampleFiles[prod.id];
      const safeFilePath = path.resolve(PRIVATE_FILES_DIR, `${prod.id}_${sample.name}`);
      if (!fs.existsSync(safeFilePath)) {
        fs.writeFileSync(safeFilePath, sample.content, 'utf8');
      }
      db.prepare(`
        INSERT INTO product_secrets (
          product_id, prompt_content, license_key_template, private_file_name,
          private_file_path, private_file_size, private_mime_type, instructions, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        prod.id,
        sample.prompt ?? '',
        `DM-${prod.id.slice(5, 11).toUpperCase()}-LICENSE`,
        sample.name,
        safeFilePath,
        sample.size,
        sample.mime,
        prod.instructions,
        now
      );
    }
  }
}
