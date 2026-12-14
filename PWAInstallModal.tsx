import { CheckCircle2, Download, ExternalLink, Smartphone, Sparkles, X } from 'lucide-react';
import { RippleButton } from './RippleButton';
import { useLanguage } from '../i18n/LanguageContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { AppReleaseInfo } from '../types';

interface PWAInstallModalProps {
  open: boolean;
  onClose: () => void;
  appRelease: AppReleaseInfo | null;
}

export function PWAInstallModal({ open, onClose, appRelease }: PWAInstallModalProps) {
  const { t, lang } = useLanguage();
  const { canNativeInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();

  if (!open) return null;

  const hasApk = Boolean(appRelease?.enabled && appRelease?.hasFile);
  const hasExternalUrl = Boolean(appRelease?.enabled && appRelease?.externalUrl);

  const handleInstallPWA = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
    >
      <div className="glass-panel-elevated relative w-full max-w-lg rounded-3xl p-6 md:p-7">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5 flex items-center gap-3.5">
          <img
            src="/pwa-192x192.png"
            alt="Developer Mahir App"
            className="h-14 w-14 rounded-2xl border border-[var(--border-strong)] shadow-lg"
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {appRelease?.appName || 'DEVELOPER MAHIR App'}
              </h3>
              <span className="rounded-lg bg-[var(--accent-soft)] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--accent-primary)]">
                {appRelease?.version || 'v1.0.0'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {lang === 'bn'
                ? 'অফিশিয়াল ওয়েব অ্যাপ এবং Android APK এক ক্লিকেই ইনস্টল করুন।'
                : 'Install the official app experience on Android, iOS, or Desktop in one click.'}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {/* Option 1: Admin-uploaded Official APK */}
          {(hasApk || hasExternalUrl) && (
            <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-soft)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                    <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" />
                    {t('downloadOfficialApk')}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {hasApk
                      ? `${appRelease?.fileName} · ${appRelease?.fileSize || 'APK'} · ${appRelease?.downloadCount || 0} downloads`
                      : appRelease?.changelog || 'Official Android package ready for installation.'}
                  </p>
                </div>
              </div>
              {appRelease?.changelog && (
                <p className="mt-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/60 px-3 py-2 text-xs text-[var(--text-muted)]">
                  {appRelease.changelog}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {hasApk && (
                  <a
                    href="/api/app/download"
                    download={appRelease?.fileName || 'DeveloperMahir.apk'}
                    className="btn-interactive inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    <Download className="h-4 w-4" />
                    {t('downloadOfficialApk')}
                  </a>
                )}
                {hasExternalUrl && (
                  <a
                    href={appRelease?.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {lang === 'bn' ? 'ডাউনলোড লিংক' : 'Direct Mirror'}
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Option 2: Native PWA 1-click Install */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  <Sparkles className="h-4 w-4 text-[var(--accent-secondary)]" />
                  {isInstalled ? t('appInstalled') : t('installWebApp')}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {isInstalled
                    ? lang === 'bn'
                      ? 'আপনি ইতিমধ্যে ইনস্টল করা অ্যাপ হিসেবে ব্যবহার করছেন।'
                      : 'Running in standalone app mode with offline cache.'
                    : lang === 'bn'
                      ? 'ব্রাউজার থেকেই ফাস্ট স্ট্যান্ডঅ্যালোন অ্যাপ ইনস্টল করুন।'
                      : 'Lightweight instant install directly from Chrome, Edge, or Android browser.'}
                </p>
              </div>
              {isInstalled ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Active
                </span>
              ) : canNativeInstall ? (
                <RippleButton
                  onClick={handleInstallPWA}
                  className="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
                >
                  <Download className="h-4 w-4" />
                  {t('installApp')}
                </RippleButton>
              ) : null}
            </div>

            {!canNativeInstall && !isInstalled && (
              <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/50 px-3 py-2 text-xs text-[var(--text-secondary)]">
                {isIOS
                  ? t('iosInstallGuide')
                  : lang === 'bn'
                    ? 'ব্রাউজার মেনু (⋮) থেকে "Install App" অথবা "Add to Home Screen" নির্বাচন করুন।'
                    : 'Open your browser menu (⋮) and select "Install App" or "Add to Home Screen".'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
