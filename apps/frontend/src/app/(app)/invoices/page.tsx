'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { cn, formatCurrency, formatDate, getConfidenceColor } from '@/lib/utils';
import type { Invoice, PaginatedResponse } from '@p2p/shared';
import { InvoiceStatus } from '@p2p/shared';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/common/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import { FileUpload } from '@/components/common/file-upload';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Upload, AlertCircle, MoreHorizontal, Eye, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const columns: ColumnDef<Invoice, unknown>[] = [
  {
    accessorKey: 'invoiceNumber',
    header: 'Rechnungsnr.',
    cell: ({ row }) => (
      <span className="font-medium">
        {row.original.invoiceNumber || '-'}
      </span>
    ),
  },
  {
    accessorKey: 'supplierName',
    header: 'Lieferant',
    cell: ({ row }) => row.original.supplierName || '-',
  },
  {
    accessorKey: 'grossAmount',
    header: 'Betrag',
    cell: ({ row }) => (
      <span className="font-mono">
        {formatCurrency(row.original.grossAmount, row.original.currency)}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
  {
    accessorKey: 'invoiceDate',
    header: 'Datum',
    cell: ({ row }) => formatDate(row.original.invoiceDate),
  },
  {
    accessorKey: 'confidence',
    header: 'Konfidenz',
    cell: ({ row }) => {
      const confidence = row.original.confidence;
      if (confidence === null || confidence === undefined) {
        return <span className="text-muted-foreground">-</span>;
      }
      return (
        <span className={cn('font-mono text-sm', getConfidenceColor(confidence))}>
          {(confidence * 100).toFixed(0)}%
        </span>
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
              window.location.href = `/invoices/${row.original.id}`;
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

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);

  const fetchInvoices = useCallback(async () => {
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
      const res = await api<PaginatedResponse<Invoice>>(
        `/invoices?${params.toString()}`
      );
      setInvoices(res.data);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler beim Laden der Rechnungen'
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const handleUpload = async (files: File[]) => {
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      await api('/invoices/upload', {
        method: 'POST',
        body: formData,
      });
    }
    setUploadOpen(false);
    fetchInvoices();
  };

  if (error && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => fetchInvoices()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Rechnungen</h2>
          <p className="text-sm text-muted-foreground">
            Verwalten und prüfen Sie Ihre Eingangsrechnungen
          </p>
        </div>
        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="mr-2 h-4 w-4" />
          Rechnung hochladen
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select value={statusFilter} onValueChange={(val) => { setStatusFilter(val); setPage(1); }}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Status filtern" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Alle Status</SelectItem>
            {Object.values(InvoiceStatus).map((status) => (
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
        data={invoices}
        isLoading={isLoading}
        page={page}
        pageCount={totalPages}
        onPageChange={setPage}
        onRowClick={(invoice) => router.push(`/invoices/${invoice.id}`)}
        emptyMessage="Keine Rechnungen vorhanden. Laden Sie Ihre erste Rechnung hoch."
      />

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Rechnung hochladen</DialogTitle>
            <DialogDescription>
              Laden Sie PDF-Rechnungen hoch. Diese werden automatisch verarbeitet und die Daten extrahiert.
            </DialogDescription>
          </DialogHeader>
          <FileUpload
            accept={{ 'application/pdf': ['.pdf'] }}
            maxFiles={10}
            onUpload={handleUpload}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
