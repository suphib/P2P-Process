import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | null | undefined, currency = 'EUR'): string {
  if (amount === null || amount === undefined) return '-';
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency,
  }).format(amount);
}

export function formatDate(date: string | null | undefined): string {
  if (!date) return '-';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date));
}

export function getConfidenceColor(confidence: number | null | undefined): string {
  if (confidence === null || confidence === undefined) return 'text-muted-foreground';
  if (confidence >= 0.9) return 'text-green-600';
  if (confidence >= 0.7) return 'text-yellow-600';
  return 'text-red-600';
}

export function getConfidenceBg(confidence: number | null | undefined): string {
  if (confidence === null || confidence === undefined) return 'bg-muted';
  if (confidence >= 0.9) return 'bg-green-100';
  if (confidence >= 0.7) return 'bg-yellow-100';
  return 'bg-red-100';
}
