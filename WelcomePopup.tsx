import { ExternalLink, Send, Video, X, Youtube } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { pickLangText } from '../lib/localize';
import type { SiteSettings } from '../types';
import { ResilientImage } from './ResilientImage';

interface WelcomePopupProps {
  open: boolean;
  settings: SiteSettings;
  onClose: () => void;
  onExploreStore: () => void;
}

export function WelcomePopup({ open, settings, onClose, onExploreStore }: WelcomePopupProps) {
  const { lang } = useLanguage();
  if (!open) return null;

  const popupTitle = pickLangText(
    lang,
    settings.popupTitle || 'Welcome to Developer Mahir',
    settings.popupTitleBn
  );
  const popupDesc = pickLangText(
    lang,
    settings.popupDescription ||
      'Explore premium digital products, applications, AI prompts and more.',
    settings.popupDescriptionBn
  );

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={popupTitle}
    >
      <div className="glass-panel-elevated w-full max-w-lg rounded-2xl overflow-hidden relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome dialog"
          className="absolute top-3 right-3 z-10 p-2 rounded-xl bg-black/45 text-white hover:bg-black/65 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {settings.popupImageUrl && (
          <div className="aspect-[16/9] w-full overflow-hidden">
            <ResilientImage
              src={settings.popupImageUrl}
              alt={popupTitle}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-6 space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {popupTitle}
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {popupDesc}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {settings.telegramUrl && (
              <a
                href={settings.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 min-h-[42px]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Send className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                {lang === 'bn' ? 'টেলিগ্রামে যুক্ত হোন' : 'Join Telegram'}
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            )}

            {settings.tiktokUrl && (
              <a
                href={settings.tiktokUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 min-h-[42px]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Video className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                {lang === 'bn' ? 'টিকটক ফলো করুন' : 'Follow TikTok'}
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            )}

            {settings.youtubeUrl && (
              <a
                href={settings.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 min-h-[42px]"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                <Youtube className="w-3.5 h-3.5 text-rose-500" />
                {lang === 'bn' ? 'ইউটিউব সাবস্ক্রাইব' : 'Subscribe YouTube'}
                <ExternalLink className="w-3 h-3 opacity-60" />
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onExploreStore();
              }}
              className="btn-interactive px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 min-h-[42px] cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-foreground)',
              }}
            >
              {lang === 'bn' ? 'স্টোর দেখুন' : 'Explore Store'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
