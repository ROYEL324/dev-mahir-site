import React, { useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Bell,
  ChevronDown,
  Download,
  History,
  Languages,
  LogOut,
  Menu,
  PackageCheck,
  Settings,
  Shield,
  Smartphone,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import { pickLangText } from '../lib/localize';
import type { SiteSettings, UserProfile } from '../types';
import { RippleButton } from './RippleButton';

export type ActiveRoute =
  | 'home'
  | 'catalog'
  | 'product'
  | 'dashboard'
  | 'admin';

interface HeaderProps {
  settings: SiteSettings;
  activeRoute: ActiveRoute;
  activeFilterHint?: string;
  user: UserProfile | null;
  walletBalance: number;
  unreadCount: number;
  onNavigate: (route: ActiveRoute, opts?: { categoryId?: string; filter?: string; dashTab?: string }) => void;
  onOpenAuth: () => void;
  onOpenInstallModal: () => void;
}

export function Header({
  settings,
  activeRoute,
  activeFilterHint,
  user,
  walletBalance,
  unreadCount,
  onNavigate,
  onOpenAuth,
  onOpenInstallModal,
}: HeaderProps) {
  const { lang, toggleLang, t } = useLanguage();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.photoURL]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const navItems: { label: string; route: ActiveRoute; opts?: { categoryId?: string; filter?: string }; active: boolean }[] = [
    { label: t('home'), route: 'home', active: activeRoute === 'home' },
    {
      label: t('catalog'),
      route: 'catalog',
      opts: { filter: 'all' },
      active: activeRoute === 'catalog' && !activeFilterHint,
    },
    {
      label: 'APKs',
      route: 'catalog',
      opts: { categoryId: 'cat_premium_apk' },
      active: activeRoute === 'catalog' && activeFilterHint === 'cat_premium_apk',
    },
    {
      label: 'Prompts',
      route: 'catalog',
      opts: { categoryId: 'cat_ai_prompts' },
      active: activeRoute === 'catalog' && activeFilterHint === 'cat_ai_prompts',
    },
    {
      label: lang === 'bn' ? 'অফার' : 'Offers',
      route: 'catalog',
      opts: { filter: 'discounted' },
      active: activeRoute === 'catalog' && activeFilterHint === 'discounted',
    },
  ];

  const profileMenuItems: {
    label: string;
    dashTab: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { label: t('myProfile'), dashTab: 'overview', icon: <UserIcon className="w-4 h-4" /> },
    { label: t('wallet'), dashTab: 'wallet', icon: <Wallet className="w-4 h-4" /> },
    { label: t('myPurchases'), dashTab: 'purchases', icon: <PackageCheck className="w-4 h-4" /> },
    { label: lang === 'bn' ? 'ডাউনলোডস' : 'My Downloads', dashTab: 'downloads', icon: <Download className="w-4 h-4" /> },
    { label: t('allHistory'), dashTab: 'wallet', icon: <History className="w-4 h-4" /> },
    { label: t('referrals'), dashTab: 'referrals', icon: <Users className="w-4 h-4" /> },
    {
      label: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
      dashTab: 'notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { label: lang === 'bn' ? 'সেটিংস ও থিম' : 'Theme & Settings', dashTab: 'profile', icon: <Settings className="w-4 h-4" /> },
  ];

  function handleSelectDashTab(dashTab: string) {
    setDropdownOpen(false);
    setMobileMenuOpen(false);
    onNavigate('dashboard', { dashTab });
  }

  const showRealAvatar = Boolean(user?.photoURL && !avatarError);
  const announcementMessage = pickLangText(lang, settings.announcementText, settings.announcementTextBn);

  return (
    <div className="sticky top-0 z-50">
      {settings.announcementEnabled && announcementMessage && !bannerDismissed && (
        <div
          className="h-8 px-4 flex items-center justify-between text-xs border-b backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-surface-solid)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="w-5" aria-hidden="true" />
          <p className="truncate font-medium text-center">{announcementMessage}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header
        className="glass-panel border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-left focus-visible:outline-none flex items-center gap-2.5 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shadow-md"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                color: 'var(--accent-foreground)',
              }}
            >
              DM
            </span>
            <span>{settings.siteName || 'DEVELOPER MAHIR'}</span>
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onNavigate(item.route, item.opts)}
                className="relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  color: item.active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {item.label}
                {item.active && (
                  <span
                    className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full"
                    style={{
                      background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                    }}
                  />
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {/* 1-Click Bangla / English Switcher */}
            <button
              type="button"
              onClick={toggleLang}
              title={lang === 'en' ? 'Switch to Bangla (বাংলা)' : 'Switch to English'}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 hover:opacity-90 transition cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface-solid)',
                color: 'var(--text-primary)',
              }}
            >
              <Languages className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>{lang === 'en' ? 'বাংলা' : 'English'}</span>
            </button>

            {/* Install App / Download Official APK Trigger */}
            <button
              type="button"
              onClick={onOpenInstallModal}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 hover:opacity-90 transition cursor-pointer"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--text-primary)',
              }}
            >
              <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>{t('installApp')}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                {user.isAdmin && (
                  <RippleButton
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: activeRoute === 'admin' ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Shield className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                    {t('adminPanel')}
                  </RippleButton>
                )}

                <RippleButton
                  type="button"
                  onClick={() => onNavigate('dashboard', { dashTab: 'wallet' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 font-mono-tabular"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Wallet className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                  {settings.currencySymbol}
                  {walletBalance.toFixed(2)}
                </RippleButton>

                {/* Top-Right Profile Dropdown Trigger with Gmail Photo */}
                <div className="relative" ref={dropdownRef}>
                  <RippleButton
                    type="button"
                    onClick={() => setDropdownOpen((v) => !v)}
                    aria-expanded={dropdownOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 shadow-md min-h-[38px]"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                      color: 'var(--accent-foreground)',
                    }}
                  >
                    {showRealAvatar ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="w-6 h-6 rounded-lg object-cover border border-white/30"
                      />
                    ) : (
                      <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center text-[11px] font-bold">
                        {user.displayName?.slice(0, 1).toUpperCase() || 'M'}
                      </span>
                    )}
                    <span className="hidden sm:inline max-w-[105px] truncate">{user.displayName}</span>
                    {unreadCount > 0 && (
                      <span className="font-mono-tabular text-[11px] bg-white/20 px-1.5 py-0.5 rounded-md">
                        {unreadCount}
                      </span>
                    )}
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
                  </RippleButton>

                  {dropdownOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2.5 w-64 glass-panel-elevated rounded-2xl p-2 z-[70] space-y-1"
                    >
                      <div
                        className="px-3 py-2.5 border-b mb-1 flex items-center gap-2.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {showRealAvatar ? (
                          <img
                            src={user.photoURL}
                            alt={user.displayName}
                            referrerPolicy="no-referrer"
                            onError={() => setAvatarError(true)}
                            className="w-9 h-9 rounded-xl object-cover border border-[var(--border-strong)] shrink-0"
                          />
                        ) : (
                          <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center text-sm font-bold text-[var(--accent-primary)] shrink-0">
                            {user.displayName?.slice(0, 1).toUpperCase() || 'M'}
                          </span>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {user.displayName}
                          </p>
                          <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {user.email}
                          </p>
                          <div className="flex items-center justify-between pt-0.5 text-[11px] font-mono-tabular">
                            <span style={{ color: 'var(--text-muted)' }}>{user.accountId}</span>
                            <span className="font-semibold text-emerald-400">
                              {settings.currencySymbol}{walletBalance.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {profileMenuItems.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectDashTab(item.dashTab)}
                          className="w-full px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between gap-2 transition-colors hover:bg-white/10 cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <span style={{ color: 'var(--accent-primary)' }}>{item.icon}</span>
                            {item.label}
                          </span>
                          {item.badge !== undefined && (
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular font-semibold"
                              style={{
                                backgroundColor: 'var(--accent-primary)',
                                color: 'var(--accent-foreground)',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}

                      {user.isAdmin && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setDropdownOpen(false);
                            onNavigate('admin');
                          }}
                          className="w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors hover:bg-white/10 cursor-pointer border-t pt-2.5 mt-1"
                          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
                        >
                          <Shield className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                          {t('adminPanel')}
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setDropdownOpen(false);
                          void signOut(auth);
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        {t('signOut')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <RippleButton
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px]"
                style={{
                  background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                  color: 'var(--accent-foreground)',
                }}
              >
                {t('signIn')}
              </RippleButton>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl border min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className="lg:hidden px-4 pb-4 pt-2 border-t flex flex-col gap-1"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {navItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  onNavigate(item.route, item.opts);
                  setMobileMenuOpen(false);
                }}
                className="text-left px-3 py-2.5 rounded-xl text-sm font-medium min-h-[44px]"
                style={{
                  backgroundColor: item.active ? 'var(--accent-soft)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenInstallModal();
              }}
              className="text-left px-3 py-2.5 rounded-xl text-sm font-medium min-h-[44px] flex items-center gap-2"
              style={{ color: 'var(--accent-secondary)' }}
            >
              <Smartphone className="w-4 h-4" />
              {t('installApp')}
            </button>
            {user?.isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('admin');
                  setMobileMenuOpen(false);
                }}
                className="text-left px-3 py-2.5 rounded-xl text-sm font-medium min-h-[44px]"
                style={{ color: 'var(--text-primary)' }}
              >
                {t('adminPanel')}
              </button>
            )}
          </div>
        )}
      </header>
    </div>
  );
}
