import { useState } from 'react';
import { Layers } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackLabel }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 p-4 text-center select-none ${className}`}
        style={{
          background:
            'linear-gradient(135deg, var(--bg-surface-solid) 0%, var(--accent-soft) 100%)',
        }}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-7 h-7 opacity-60" style={{ color: 'var(--accent-primary)' }} />
        <span className="text-xs font-medium opacity-75 line-clamp-2 max-w-[16rem]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
