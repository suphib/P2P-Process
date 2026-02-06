'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type StatusType = string;

function getStatusConfig(status: string): { label: string; className: string } {
  switch (status) {
    // Invoice statuses
    case 'UPLOADED':
      return { label: 'Hochgeladen', className: 'bg-blue-100 text-blue-800 border-blue-200' };
    case 'EXTRACTING':
      return { label: 'Wird extrahiert', className: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'EXTRACTED':
      return { label: 'Extrahiert', className: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
    case 'VALIDATED':
      return { label: 'Validiert', className: 'bg-cyan-100 text-cyan-800 border-cyan-200' };
    case 'MATCHED':
      return { label: 'Zugeordnet', className: 'bg-purple-100 text-purple-800 border-purple-200' };
    case 'PAID':
      return { label: 'Bezahlt', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    // PO statuses
    case 'ACTIVE':
      return { label: 'Aktiv', className: 'bg-blue-100 text-blue-800 border-blue-200' };
    case 'PARTIALLY_MATCHED':
      return { label: 'Teilweise zugeordnet', className: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'FULLY_MATCHED':
      return { label: 'Vollständig zugeordnet', className: 'bg-green-100 text-green-800 border-green-200' };
    case 'CLOSED':
      return { label: 'Geschlossen', className: 'bg-gray-100 text-gray-800 border-gray-200' };
    case 'CANCELLED':
      return { label: 'Storniert', className: 'bg-red-100 text-red-800 border-red-200' };
    // Match statuses
    case 'PENDING':
      return { label: 'Ausstehend', className: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'AUTO_APPROVED':
      return { label: 'Auto-genehmigt', className: 'bg-green-100 text-green-800 border-green-200' };
    case 'NEEDS_REVIEW':
      return { label: 'Prüfung nötig', className: 'bg-orange-100 text-orange-800 border-orange-200' };
    // Shared statuses
    case 'APPROVED':
      return { label: 'Genehmigt', className: 'bg-green-100 text-green-800 border-green-200' };
    case 'REJECTED':
      return { label: 'Abgelehnt', className: 'bg-red-100 text-red-800 border-red-200' };
    default:
      return { label: status, className: 'bg-gray-100 text-gray-800 border-gray-200' };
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
