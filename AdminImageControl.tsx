import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest } from '../lib/api';
import { ResilientImage } from './ResilientImage';
import { useToast } from './Toast';

export interface MediaLibraryItem {
  name: string;
  url: string;
  source: 'uploaded' | 'builtin';
  createdAt?: string;
}

export async function uploadMediaImageFile(file: File): Promise<{
  url: string;
  fileName: string;
  storedName: string;
  fileSize: string;
}> {
  const token = await auth.currentUser?.getIdToken();
  const fd = new FormData();
  fd.append('image', file);

  const response = await fetch('/api/admin/media/upload', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    url?: string;
    fileName?: string;
    storedName?: string;
    fileSize?: string;
    error?: string;
  };

  if (!response.ok || !payload.url) {
    throw new Error(payload.error || 'Image upload failed.');
  }

  return {
    url: payload.url,
    fileName: payload.fileName || file.name,
    storedName: payload.storedName || file.name,
    fileSize: payload.fileSize || '',
  };
}

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
}

export function MediaPickerModal({ open, onClose, onSelect }: MediaPickerModalProps) {
  const { lang } = useLanguage();
  const { pushToast } = useToast();
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: MediaLibraryItem[] }>('/api/admin/media/list');
      setItems(res.items || []);
    } catch (err) {
      pushToast('Failed to load media library', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (open) {
      void loadList();
    }
  }, [open, loadList]);

  if (!open) return null;

  async function handleModalUpload(file: File) {
    setUploading(true);
    try {
      const uploaded = await uploadMediaImageFile(file);
      pushToast(
        lang === 'bn' ? 'ইমেজ আপলোড হয়েছে' : 'Image uploaded to website library',
        'success',
        `${uploaded.fileName} (${uploaded.fileSize})`
      );
      await loadList();
      onSelect(uploaded.url);
      onClose();
    } catch (err) {
      pushToast('Upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteMedia(item: MediaLibraryItem) {
    if (item.source !== 'uploaded') return;
    const fname = item.url.split('/').pop() || item.name;
    try {
      await apiRequest(`/api/admin/media/${encodeURIComponent(fname)}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((x) => x.url !== item.url));
      pushToast(lang === 'bn' ? 'ইমেজ ডিলিট করা হয়েছে' : 'Image deleted', 'success');
    } catch (err) {
      pushToast('Delete failed', 'error', err instanceof Error ? err.message : undefined);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Website Media Library"
    >
      <div className="glass-panel-elevated glass-glow-border w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div
          className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h3 className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              {lang === 'bn' ? 'ওয়েবসাইট ইমেজ লাইব্রেরি ও আপলোডার' : 'Website Image Library & Uploader'}
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {lang === 'bn'
                ? 'কম্পিউটার বা মোবাইল থেকে নতুন ছবি আপলোড করুন অথবা সংরক্ষিত ছবি বাছুন।'
                : 'Upload a new image directly or select any uploaded or built-in marketplace artwork.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label
              className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                color: 'var(--accent-foreground)',
              }}
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? (lang === 'bn' ? 'আপলোড হচ্ছে...' : 'Uploading...') : (lang === 'bn' ? 'নতুন ছবি আপলোড' : 'Upload New Image')}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleModalUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => void loadList()}
              className="p-2 rounded-xl border cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              title="Refresh Library"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close media picker"
              className="p-2 rounded-xl border cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {loading && items.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="aspect-[4/3] rounded-xl skeleton-box" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-sm text-center py-10" style={{ color: 'var(--text-muted)' }}>
              No media items available yet. Upload an image above!
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {items.map((item) => (
                <div
                  key={item.url}
                  className="rounded-xl border overflow-hidden flex flex-col group"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(item.url);
                      onClose();
                    }}
                    className="aspect-[4/3] w-full overflow-hidden relative cursor-pointer text-left"
                  >
                    <ResilientImage
                      src={item.url}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span
                      className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase"
                      style={{
                        backgroundColor: item.source === 'uploaded' ? 'rgba(16, 185, 129, 0.85)' : 'rgba(15, 23, 42, 0.8)',
                        color: '#ffffff',
                      }}
                    >
                      {item.source === 'uploaded' ? 'Uploaded' : 'Built-in'}
                    </span>
                  </button>
                  <div className="px-2.5 py-2 flex items-center justify-between gap-1.5 text-[11px]">
                    <span className="truncate font-medium" style={{ color: 'var(--text-secondary)' }} title={item.name}>
                      {item.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(item.url);
                          onClose();
                        }}
                        className="px-2 py-1 rounded-md font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-secondary)' }}
                      >
                        {lang === 'bn' ? 'বাছুন' : 'Use'}
                      </button>
                      {item.source === 'uploaded' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteMedia(item)}
                          title="Delete uploaded file"
                          className="p-1 rounded-md text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface AdminImageControlProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  aspect?: 'video' | 'square' | 'banner';
  compact?: boolean;
}

export function AdminImageControl({
  label,
  hint,
  value,
  onChange,
  placeholder = 'https://... or /uploads/media/...',
  aspect = 'video',
  compact = false,
}: AdminImageControlProps) {
  const { lang } = useLanguage();
  const { pushToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  async function handleFileSelect(file: File) {
    setUploading(true);
    try {
      const uploaded = await uploadMediaImageFile(file);
      onChange(uploaded.url);
      pushToast(
        lang === 'bn' ? 'ইমেজ আপলোড এবং সেট করা হয়েছে' : 'Image uploaded & applied',
        'success',
        `${uploaded.fileName} (${uploaded.fileSize})`
      );
    } catch (err) {
      pushToast('Image upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  }

  const previewHeightClass =
    aspect === 'banner'
      ? 'h-24 w-full sm:w-44'
      : aspect === 'square'
        ? 'h-20 w-20'
        : compact
          ? 'h-16 w-24'
          : 'h-24 w-36';

  return (
    <div
      className="p-3.5 rounded-2xl border space-y-2.5"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {label}
          </p>
          {hint && (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {hint}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              color: 'var(--accent-foreground)',
            }}
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? (lang === 'bn' ? 'আপলোড...' : 'Uploading...') : (lang === 'bn' ? 'ইমেজ আপলোড' : 'Upload Image')}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileSelect(f);
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
            <span>{lang === 'bn' ? 'লাইব্রেরি' : 'Library'}</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              title="Clear image"
              className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div
          className={`${previewHeightClass} rounded-xl overflow-hidden border shrink-0 flex items-center justify-center`}
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--accent-soft)' }}
        >
          {value ? (
            <ResilientImage src={value} alt={label} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 opacity-45" />
          )}
        </div>

        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular min-h-[40px]"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        />
      </div>

      <MediaPickerModal open={pickerOpen} onClose={() => setPickerOpen(false)} onSelect={onChange} />
    </div>
  );
}

interface GalleryImagesControlProps {
  label: string;
  hint?: string;
  images: string[];
  onChange: (nextImages: string[]) => void;
  maxImages?: number;
}

export function GalleryImagesControl({
  label,
  hint,
  images,
  onChange,
  maxImages = 12,
}: GalleryImagesControlProps) {
  const { lang } = useLanguage();
  const { pushToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newUrlInput, setNewUrlInput] = useState('');

  async function handleMultiUpload(files: FileList) {
    setUploading(true);
    try {
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, Math.max(1, maxImages - images.length))) {
        const res = await uploadMediaImageFile(file);
        added.push(res.url);
      }
      if (added.length > 0) {
        onChange([...images, ...added].slice(0, maxImages));
        pushToast(
          lang === 'bn' ? `${added.length}টি স্ক্রিনশট যোগ হয়েছে` : `Added ${added.length} image(s)`,
          'success'
        );
      }
    } catch (err) {
      pushToast('Upload failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setUploading(false);
    }
  }

  function moveImg(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    onChange(copy);
  }

  function handleAddUrl() {
    const trimmed = newUrlInput.trim();
    if (!trimmed) return;
    if (images.length >= maxImages) {
      pushToast(`Maximum ${maxImages} images reached`, 'info');
      return;
    }
    onChange([...images, trimmed]);
    setNewUrlInput('');
  }

  return (
    <div
      className="p-3.5 rounded-2xl border space-y-3"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {label} ({images.length}/{maxImages})
          </p>
          {hint && (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {hint}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              color: 'var(--accent-foreground)',
            }}
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span>{uploading ? (lang === 'bn' ? 'আপলোড...' : 'Uploading...') : (lang === 'bn' ? 'স্ক্রিনশট আপলোড' : 'Upload Screenshots')}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={uploading || images.length >= maxImages}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleMultiUpload(e.target.files);
                }
                e.target.value = '';
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            disabled={images.length >= maxImages}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
          >
            <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-secondary)' }} />
            <span>{lang === 'bn' ? 'লাইব্রেরি থেকে নিন' : 'Pick from Library'}</span>
          </button>
        </div>
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {images.map((url, idx) => (
            <div
              key={`${url}_${idx}`}
              className="p-2 rounded-xl border flex items-center gap-2.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0">
                <ResilientImage src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
              </div>
              <input
                type="text"
                value={url}
                onChange={(e) => {
                  const next = [...images];
                  next[idx] = e.target.value;
                  onChange(next);
                }}
                className="flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px] border bg-transparent font-mono-tabular"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
              />
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveImg(idx, -1)}
                  disabled={idx === 0}
                  className="p-1 rounded-md opacity-70 hover:opacity-100 disabled:opacity-25 cursor-pointer"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveImg(idx, 1)}
                  disabled={idx === images.length - 1}
                  className="p-1 rounded-md opacity-70 hover:opacity-100 disabled:opacity-25 cursor-pointer"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(images.filter((_, i) => i !== idx))}
                  className="p-1 rounded-md text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  title="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={newUrlInput}
          onChange={(e) => setNewUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddUrl();
            }
          }}
          placeholder={lang === 'bn' ? 'অথবা ছবির URL পেস্ট করে Add দিন...' : 'Or paste an image URL and click Add...'}
          className="flex-1 px-3 py-2 rounded-xl text-xs border bg-transparent font-mono-tabular"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        />
        <button
          type="button"
          onClick={handleAddUrl}
          className="px-3 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer shrink-0"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Add
        </button>
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(url) => {
          if (images.length < maxImages) {
            onChange([...images, url]);
          }
        }}
      />
    </div>
  );
}
