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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Upload, AlertCircle, MoreHorizontal, Eye, Trash2, Archive } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === invoices.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(invoices.map((i) => i.id)));
    }
  };

  const columns: ColumnDef<Invoice, unknown>[] = [
    {
      id: 'select',
      header: () => (
        <Checkbox
          checked={invoices.length > 0 && selected.size === invoices.length}
          onCheckedChange={toggleAll}
          aria-label="Alle auswählen"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={selected.has(row.original.id)}
          onCheckedChange={() => toggleSelect(row.original.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label="Auswählen"
        />
      ),
      enableSorting: false,
    },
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
                router.push(`/invoices/${row.original.id}`);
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

  useEffect(() => {
    setSelected(new Set());
  }, [page, statusFilter]);

  const handleUpload = async (files: File[]) => {
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv' || file.type === 'application/csv';
      const endpoint = isCsv ? '/invoices/upload-csv' : '/invoices/upload';
      await api(endpoint, {
        method: 'POST',
        body: formData,
      });
    }
    setUploadOpen(false);
    fetchInvoices();
  };

  const handleBulkDelete = async () => {
    await api('/invoices/bulk/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: Array.from(selected) }),
    });
    setSelected(new Set());
    setDeleteOpen(false);
    fetchInvoices();
  };

  const handleBulkArchive = async () => {
    await api('/invoices/bulk/archive', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: Array.from(selected) }),
    });
    setSelected(new Set());
    setArchiveOpen(false);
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
          Datei hochladen
        </Button>
      </div>

      {/* Selection toolbar */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/50 px-4 py-2">
          <span className="text-sm font-medium">{selected.size} ausgewählt</span>
          <div className="flex-1" />
          <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)}>
            <Archive className="mr-2 h-4 w-4" />
            Archivieren
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Löschen
          </Button>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select value={statusFilter} onValueChange={(val) => { setStatusFilter(val); setPage(1); }}>
          <SelectTrigger className="w-full sm:w-[200px]">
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
              Laden Sie PDF-Rechnungen oder CSV-Dateien hoch. PDFs werden automatisch per OCR verarbeitet, CSV-Daten direkt importiert.
            </DialogDescription>
          </DialogHeader>
          <FileUpload
            accept={{
              'application/pdf': ['.pdf'],
              'text/csv': ['.csv'],
              'application/csv': ['.csv'],
            }}
            maxFiles={10}
            onUpload={handleUpload}
          />
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rechnungen löschen</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie {selected.size} Rechnung{selected.size > 1 ? 'en' : ''} unwiderruflich löschen? Alle zugehörigen Positionen werden ebenfalls entfernt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Archive confirmation */}
      <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rechnungen archivieren</AlertDialogTitle>
            <AlertDialogDescription>
              Möchten Sie {selected.size} Rechnung{selected.size > 1 ? 'en' : ''} archivieren? Archivierte Rechnungen werden aus der Standardansicht ausgeblendet, können aber über den Statusfilter angezeigt werden.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkArchive}>
              Archivieren
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
