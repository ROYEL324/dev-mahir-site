import { AlertTriangle, Wallet, X } from 'lucide-react';

interface InsufficientBalanceModalProps {
  open: boolean;
  productTitle: string;
  requiredAmount: number;
  currentBalance: number;
  shortfall: number;
  currencySymbol: string;
  onClose: () => void;
  onDepositNow: (suggestedAmount: number) => void;
}

export function InsufficientBalanceModal({
  open,
  productTitle,
  requiredAmount,
  currentBalance,
  shortfall,
  currencySymbol,
  onClose,
  onDepositNow,
}: InsufficientBalanceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Insufficient wallet balance"
    >
      <div className="glass-panel-elevated w-full max-w-md rounded-2xl p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-xl opacity-70 hover:opacity-100"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Insufficient Wallet Balance
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Advance payment via wallet is required before unlocking <strong style={{ color: 'var(--text-primary)' }}>{productTitle}</strong>.
            </p>
          </div>
        </div>

        <div
          className="rounded-xl p-4 space-y-2 border text-sm"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-solid)' }}
        >
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-muted)' }}>Product Price</span>
            <span className="font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currencySymbol}
              {requiredAmount.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: 'var(--text-muted)' }}>Available Wallet</span>
            <span className="font-mono-tabular font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currencySymbol}
              {currentBalance.toFixed(2)}
            </span>
          </div>
          <div
            className="flex justify-between pt-2 border-t font-semibold"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span className="text-amber-400">Amount Needed</span>
            <span className="font-mono-tabular text-amber-400">
              {currencySymbol}
              {Math.max(1, Math.ceil(shortfall)).toFixed(2)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-xs font-semibold border min-h-[42px]"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onDepositNow(Math.max(10, Math.ceil(shortfall)))}
            className="flex-1 btn-interactive py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 min-h-[42px]"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-foreground)' }}
          >
            <Wallet className="w-4 h-4" />
            Deposit Now
          </button>
        </div>
      </div>
    </div>
  );
}
