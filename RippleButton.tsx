import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

interface Ripple {
  id: number;
  x: number;
  y: number;
}

interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  success?: boolean;
  loadingText?: string;
  successText?: string;
}

export function RippleButton({
  children,
  loading = false,
  success = false,
  loadingText,
  successText,
  className = '',
  onClick,
  disabled,
  ...rest
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (!disabled && !loading) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, x, y }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 600);
    }
    if (onClick) onClick(e);
  }

  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={handleClick}
      className={`btn-interactive ${className}`}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          className="btn-ripple-wave"
          style={{ left: `${r.x}px`, top: `${r.y}px` }}
          aria-hidden="true"
        />
      ))}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {loading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{loadingText || children}</span>
          </>
        ) : success ? (
          <>
            <Check className="w-3.5 h-3.5" />
            <span>{successText || children}</span>
          </>
        ) : (
          children
        )}
      </span>
    </button>
  );
}
