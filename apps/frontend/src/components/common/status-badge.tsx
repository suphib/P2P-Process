'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type StatusType = string;

function getStatusConfig(status: string): { label: string; className: string } {
  switch (status) {
    // Invoice statuses
    case 'UPLOADED':
      return { label: 'Hochgeladen', className: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800' };
    case 'EXTRACTING':
      return { label: 'Wird extrahiert', className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' };
    case 'EXTRACTED':
      return { label: 'Extrahiert', className: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300 dark:border-indigo-800' };
    case 'VALIDATED':
      return { label: 'Validiert', className: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800' };
    case 'MATCHED':
      return { label: 'Zugeordnet', className: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800' };
    case 'PAID':
      return { label: 'Bezahlt', className: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800' };
    // PO statuses
    case 'ACTIVE':
      return { label: 'Aktiv', className: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800' };
    case 'PARTIALLY_MATCHED':
      return { label: 'Teilweise zugeordnet', className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' };
    case 'FULLY_MATCHED':
      return { label: 'Vollständig zugeordnet', className: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' };
    case 'CLOSED':
      return { label: 'Geschlossen', className: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700' };
    case 'CANCELLED':
      return { label: 'Storniert', className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800' };
    case 'ARCHIVED':
      return { label: 'Archiviert', className: 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700' };
    // Match statuses
    case 'PENDING':
      return { label: 'Ausstehend', className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800' };
    case 'AUTO_APPROVED':
      return { label: 'Auto-genehmigt', className: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' };
    case 'NEEDS_REVIEW':
      return { label: 'Prüfung nötig', className: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800' };
    // Shared statuses
    case 'APPROVED':
      return { label: 'Genehmigt', className: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800' };
    case 'REJECTED':
      return { label: 'Abgelehnt', className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800' };
    default:
      return { label: status, className: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700' };
  }
}

interface StatusBadgeProps {
  status: StatusType;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = getStatusConfig(status);

  return (
    <Badge
      variant="outline"
      className={cn(config.className, 'font-medium', className)}
    >
      {config.label}
    </Badge>
  );
}
