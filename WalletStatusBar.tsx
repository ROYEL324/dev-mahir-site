import { ArrowDownLeft, History, LogIn, Wallet } from 'lucide-react';
import { RippleButton } from './RippleButton';

interface WalletStatusBarProps {
  isAuthenticated: boolean;
  walletBalance: number;
  currencySymbol: string;
  onDeposit: () => void;
  onHistory: () => void;
  onSignIn: () => void;
}

export function WalletStatusBar({
  isAuthenticated,
  walletBalance,
  currencySymbol,
  onDeposit,
  onHistory,
  onSignIn,
}: WalletStatusBarProps) {
  return (
    <div className="glass-panel-elevated glass-glow-border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-inner"
          style={{
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            color: 'var(--accent-foreground)',
          }}
        >
          <Wallet className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
            MY WALLET
          </p>
          {isAuthenticated ? (
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-xl sm:text-2xl font-bold font-mono-tabular" style={{ color: 'var(--text-primary)' }}>
                {currencySymbol}
                {walletBalance.toFixed(2)}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Available Balance
              </span>
            </div>
          ) : (
            <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Sign in to view your BDT wallet balance & instant unlocks
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5 flex-wrap shrink-0">
        {isAuthenticated ? (
          <>
            <RippleButton
              type="button"
              onClick={onDeposit}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[40px]"
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
                color: 'var(--accent-foreground)',
              }}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Deposit
            </RippleButton>
            <RippleButton
              type="button"
              onClick={onHistory}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold border min-h-[40px]"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface-solid)',
                color: 'var(--text-primary)',
              }}
            >
              <History className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              Transaction History
            </RippleButton>
          </>
        ) : (
          <RippleButton
            type="button"
            onClick={onSignIn}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[40px]"
            style={{
              background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
              color: 'var(--accent-foreground)',
            }}
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In / Register
          </RippleButton>
        )}
      </div>
    </div>
  );
}
