import { format, isPast, isToday, parseISO } from 'date-fns';
import { AreaUnit } from '../types/domain';
import { convertArea } from './calculations';

export function formatInr(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number, maxDecimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-IN', { maximumFractionDigits: maxDecimals });
}

export function formatArea(sqFt: number, displayUnit: AreaUnit = 'sq.ft'): string {
  const val = convertArea(sqFt, 'sq.ft', displayUnit);
  return `${val.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${displayUnit}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return format(parseISO(iso), 'dd MMM yyyy');
  } catch {
    return iso;
  }
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return format(parseISO(iso), 'dd MMM yyyy, hh:mm a');
  } catch {
    return iso;
  }
}

export function isOverdue(isoDate?: string, isClosed = false): boolean {
  if (!isoDate || isClosed) return false;
  try {
    const parsed = parseISO(isoDate);
    return isPast(parsed) && !isToday(parsed);
  } catch {
    return false;
  }
}

export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function humanizeStatus(status: string): string {
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
