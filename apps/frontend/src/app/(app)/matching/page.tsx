'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { cn, formatDate } from '@/lib/utils';
import type { MatchResult, PaginatedResponse } from '@p2p/shared';
import { MatchStatus } from '@p2p/shared';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/common/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, MoreHorizontal, Eye } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function getScoreColor(score: number): string {
  if (score >= 0.9) return 'text-green-600';
  if (score >= 0.7) return 'text-yellow-600';
  return 'text-red-600';
}

function getScoreBg(score: number): string {
  if (score >= 0.9) return 'bg-green-100';
  if (score >= 0.7) return 'bg-yellow-100';
  return 'bg-red-100';
}

const columns: ColumnDef<MatchResult, unknown>[] = [
  {
    accessorKey: 'invoice',
    header: 'Rechnung',
    cell: ({ row }) => (
      <span className="font-medium">
        {row.original.invoice?.invoiceNumber || row.original.invoiceId.slice(0, 8)}
      </span>
    ),
  },
  {
    accessorKey: 'purchaseOrder',
    header: 'Bestellung',
    cell: ({ row }) => (
      <span className="font-medium">
        {row.original.purchaseOrder?.poNumber || row.original.purchaseOrderId.slice(0, 8)}
      </span>
    ),
  },
  {
    accessorKey: 'overallScore',
    header: 'Score',
    cell: ({ row }) => {
      const score = row.original.overallScore;
      return (
        <span
          className={cn(
            'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-mono font-semibold',
            getScoreBg(score),
            getScoreColor(score)
          )}
        >
          {(score * 100).toFixed(0)}%
        </span>
      );
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: 'createdAt',
    header: 'Datum',
    cell: ({ row }) => formatDate(row.original.createdAt),
  },
  {
    id: 'flags',
    header: 'Hinweise',
    cell: ({ row }) => {
      const flags: string[] = [];
      if (row.original.toleranceExceeded) flags.push('Toleranz');
      if (row.original.taxMismatch) flags.push('Steuer');
      if (row.original.discountMismatch) flags.push('Rabatt');
      if (flags.length === 0) return <span className="text-muted-foreground">-</span>;
      return (
        <div className="flex flex-wrap gap-1">
          {flags.map((flag) => (
            <span
              key={flag}
              className="inline-flex items-center rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-medium text-orange-800"
            >
              {flag}
            </span>
          ))}
        </div>
      );
    },
  },
  {
    id: 'actions',
    header: '',
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              window.location.href = `/matching/${row.original.id}`;
            }}
          >
            <Eye className="mr-2 h-4 w-4" />
            Details anzeigen
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
];

export default function MatchingPage() {
  const router = useRouter();
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchMatches = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
      });
      if (statusFilter !== 'ALL') {
        params.set('status', statusFilter);
      }
      const res = await api<PaginatedResponse<MatchResult>>(
        `/matching?${params.toString()}`
      );
      setMatches(res.data);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Laden der Matching-Ergebnisse'
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  if (error && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => fetchMatches()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold">Matching</h2>
        <p className="text-sm text-muted-foreground">
          Ergebnisse des automatischen Rechnungs-Bestellungs-Abgleichs
        </p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-[200px]">
            <SelectValue placeholder="Status filtern" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Alle Status</SelectItem>
            {Object.values(MatchStatus).map((status) => (
              <SelectItem key={status} value={status}>
                <StatusBadge status={status} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={matches}
        isLoading={isLoading}
        page={page}
        pageCount={totalPages}
        onPageChange={setPage}
        onRowClick={(match) => router.push(`/matching/${match.id}`)}
        emptyMessage="Keine Matching-Ergebnisse vorhanden."
      />
    </div>
  );
}
