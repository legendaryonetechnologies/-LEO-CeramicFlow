import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, MessageSquare, Send, X } from 'lucide-react';
import { AppComment } from '../../types/domain';
import { cn, formatDateTime, humanizeStatus } from '../../utils/format';

// -------- Card --------
export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  padded?: boolean;
}> = ({ children, className, padded = true }) => (
  <div
    className={cn(
      'rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(17,28,50,0.04)] print-card',
      padded && 'p-5',
      className
    )}
  >
    {children}
  </div>
);

// -------- Button --------
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'navy' | 'danger' | 'ghost' | 'outline';
  size?: 'xs' | 'sm' | 'md';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}) => {
  const variants = {
    primary: 'bg-[#c2593f] text-white hover:bg-[#a8452e] border border-transparent shadow-xs',
    navy: 'bg-[#14213d] text-white hover:bg-[#1e325c] border border-transparent shadow-xs dark:bg-[#2a4270] dark:hover:bg-[#334f85]',
    secondary: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]',
    outline: 'bg-transparent text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-muted)]',
    danger: 'bg-[#b42318] text-white hover:bg-[#912018] border border-transparent',
    ghost: 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] border border-transparent',
  }[variant];

  const sizes = {
    xs: 'h-7 px-2.5 text-xs rounded-md gap-1.5',
    sm: 'h-8 px-3 text-xs font-medium rounded-lg gap-1.5',
    md: 'h-9 px-3.5 text-sm font-medium rounded-lg gap-2',
  }[size];

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        variants,
        sizes,
        className
      )}
      {...props}
    />
  );
};

// -------- Status Badge --------
const STATUS_STYLES: Record<string, string> = {
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  delivered: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  paid: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  available: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',

  confirmed: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  batch_planned: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  in_production: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  material_issued: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  formed: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  recorded: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  ready_for_dispatch: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  dispatched: 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  posted: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  reserved: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  partially_reserved: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  partially_dispatched: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  partially_delivered: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  partially_paid: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',

  pending: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  pending_review: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  inspection_pending: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  on_hold: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  held: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  rework_required: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  low: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  urgent: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  high: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  normal: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',

  rejected: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  cancelled: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  voided: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  returned: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  credited: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  exhausted: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',

  draft: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  planned: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  archived: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
  depleted: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700',
};

export const StatusBadge: React.FC<{ status: string; label?: string; className?: string }> = ({
  status,
  label,
  className,
}) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap',
      STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200',
      className
    )}
  >
    {label ?? humanizeStatus(status)}
  </span>
);

export const GradeBadge: React.FC<{ grade: string }> = ({ grade }) => {
  const cls = grade.includes('(A)')
    ? 'bg-[#e3f3ee] text-[#1d5c4d] border-[#b7dfd2] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    : grade.includes('(B)')
    ? 'bg-[#fef3dc] text-[#8f5d14] border-[#f2d699] dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    : 'bg-[#f4f1ec] text-[#5e5449] border-[#dcd3c8] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  return (
    <span className={cn('inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', cls)}>
      {grade}
    </span>
  );
};

// -------- Form Controls --------
export const FormField: React.FC<{
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, required, hint, error, children, className }) => (
  <div className={cn('space-y-1.5', className)}>
    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
      {label}
      {required && <span className="ml-0.5 text-[#c2593f]">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
    ) : hint ? (
      <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>
    ) : null}
  </div>
);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#c2593f] transition-colors disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)] focus:border-[#c2593f] transition-colors disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
);
Select.displayName = 'Select';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#c2593f] transition-colors',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

// -------- Page Header --------
export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}> = ({ title, subtitle, actions, badge }) => (
  <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between no-print">
    <div className="min-w-0">
      <div className="flex items-center gap-2.5 flex-wrap">
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        {badge}
      </div>
      {subtitle && (
        <p className="mt-0.5 text-sm text-[var(--text-secondary)] max-w-3xl">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
  </div>
);

// -------- KPI Card --------
export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: 'terracotta' | 'navy' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}> = ({ label, value, sublabel, icon, accent = 'navy', onClick }) => {
  const accentBg = {
    terracotta: 'bg-[#fdf3f0] text-[#c2593f] dark:bg-[#3a1f18] dark:text-[#e58c75]',
    navy: 'bg-[#edf1f7] text-[#14213d] dark:bg-[#1e2f4f] dark:text-[#9cb4e3]',
    emerald: 'bg-[#e3f3ee] text-[#2d7d6a] dark:bg-emerald-950/60 dark:text-emerald-300',
    amber: 'bg-[#fef3dc] text-[#b7791f] dark:bg-amber-950/60 dark:text-amber-300',
    rose: 'bg-[#fee4e2] text-[#b42318] dark:bg-rose-950/60 dark:text-rose-300',
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'text-left w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-all',
        onClick && 'hover:border-[#c2593f]/60 hover:shadow-sm cursor-pointer'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-[var(--text-secondary)] truncate">{label}</div>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
            {value}
          </div>
          {sublabel && (
            <div className="mt-1 text-[11.5px] text-[var(--text-muted)] truncate">{sublabel}</div>
          )}
        </div>
        <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', accentBg)}>
          {icon}
        </div>
      </div>
    </button>
  );
};

// -------- Empty State --------
export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-6 py-12 text-center">
    {icon && (
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
        {icon}
      </div>
    )}
    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
    <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

// -------- Modal --------
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ open, onClose, title, subtitle, size = 'md', children, footer }) => {
  if (!open) return null;
  const maxW = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl flex flex-col max-h-[90vh]',
          maxW
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3 bg-[var(--bg-surface-muted)] rounded-b-2xl">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// -------- Confirm Dialog --------
export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
}> = ({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', danger }) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </>
    }
  >
    <div className="flex items-start gap-3">
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
          danger ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
        )}
      >
        <AlertTriangle className="h-4.5 w-4.5" />
      </div>
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
    </div>
  </Modal>
);

// -------- Demo Notice Banner --------
export const DemoNotice: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div
    className={cn(
      'flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200',
      className
    )}
  >
    <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
    <span>{children}</span>
  </div>
);

// -------- Comments Panel --------
export const CommentsPanel: React.FC<{
  comments: AppComment[];
  onSubmit: (msg: string) => void;
}> = ({ comments, onSubmit }) => {
  const [draft, setDraft] = useState('');
  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSubmit(draft.trim());
    setDraft('');
  };
  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <MessageSquare className="h-4 w-4 text-[#c2593f]" />
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Notes & Internal Comments</h3>
        <span className="text-xs text-[var(--text-muted)]">({comments.length})</span>
      </div>
      <form onSubmit={handleSend} className="flex gap-2 mb-4">
        <Input
          placeholder="Add an operational note or handover comment..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" variant="navy" size="sm" disabled={!draft.trim()}>
          <Send className="h-3.5 w-3.5" /> Post
        </Button>
      </form>
      {comments.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">No comments logged yet for this record.</p>
      ) : (
        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
          {comments.map((c) => (
            <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{c.author}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{formatDateTime(c.timestamp)}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">{c.message}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

// -------- Toast Host helper icon --------
export function toastIcon(type: 'success' | 'error' | 'warning' | 'info') {
  switch (type) {
    case 'success':
      return <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />;
    case 'error':
      return <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />;
    case 'warning':
      return <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />;
    default:
      return <Info className="h-4 w-4 text-blue-600 shrink-0" />;
  }
}
