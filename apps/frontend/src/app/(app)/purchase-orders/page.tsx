'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { PurchaseOrder, PaginatedResponse } from '@p2p/shared';
import { PurchaseOrderStatus } from '@p2p/shared';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Upload,
  AlertCircle,
  MoreHorizontal,
  Eye,
  Trash2,
  Archive,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === purchaseOrders.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(purchaseOrders.map((po) => po.id)));
    }
  };

  const columns: ColumnDef<PurchaseOrder, unknown>[] = [
    {
      id: 'select',
      header: () => (
        <Checkbox
          checked={purchaseOrders.length > 0 && selected.size === purchaseOrders.length}
          onCheckedChange={toggleAll}
          aria-label="Alle auswählen"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={selected.has(row.original.id)}
          onCheckedChange={() => toggleSelect(row.original.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`${row.original.poNumber} auswählen`}
        />
      ),
      enableSorting: false,
      size: 40,
    },
    {
      accessorKey: 'poNumber',
      header: 'Bestellnr.',
      cell: ({ row }) => (
        <span className="font-medium">{row.original.poNumber}</span>
      ),
    },
    {
      accessorKey: 'supplierName',
      header: 'Lieferant',
      cell: ({ row }) => row.original.supplierName || '-',
    },
    {
      accessorKey: 'totalAmount',
      header: 'Betrag',
      cell: ({ row }) => (
        <span className="font-mono">
          {formatCurrency(row.original.totalAmount, row.original.currency)}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'orderDate',
      header: 'Bestelldatum',
      cell: ({ row }) => formatDate(row.original.orderDate),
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
                router.push(`/purchase-orders/${row.original.id}`);
              }}
            >
              <Eye className="mr-2 h-4 w-4" />
              Details anzeigen
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                setSelected(new Set([row.original.id]));
                setArchiveConfirmOpen(true);
              }}
            >
              <Archive className="mr-2 h-4 w-4" />
              Archivieren
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                setSelected(new Set([row.original.id]));
                setDeleteConfirmOpen(true);
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Löschen
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const fetchPurchaseOrders = useCallback(async () => {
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
      const res = await api<PaginatedResponse<PurchaseOrder>>(
        `/purchase-orders?${params.toString()}`
      );
      setPurchaseOrders(res.data);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Laden der Bestellungen'
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchPurchaseOrders();
  }, [fetchPurchaseOrders]);

  // Clear selection on page/filter change
  useEffect(() => {
    setSelected(new Set());
  }, [page, statusFilter]);

  const handleUpload = async (files: File[]) => {
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      await api('/purchase-orders/upload', {
        method: 'POST',
        body: formData,
      });
    }
    setUploadOpen(false);
    fetchPurchaseOrders();
  };

  const handleBulkDelete = async () => {
    setActionLoading(true);
    try {
      await api('/purchase-orders/bulk/delete', {
        method: 'POST',
        body: JSON.stringify({ ids: Array.from(selected) }),
      });
      setSelected(new Set());
      setDeleteConfirmOpen(false);
      fetchPurchaseOrders();
    } catch {
      // error handled by api client
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkArchive = async () => {
    setActionLoading(true);
    try {
      await api('/purchase-orders/bulk/archive', {
        method: 'PATCH',
        body: JSON.stringify({ ids: Array.from(selected) }),
      });
      setSelected(new Set());
      setArchiveConfirmOpen(false);
      fetchPurchaseOrders();
    } catch {
      // error handled by api client
    } finally {
      setActionLoading(false);
    }
  };

  if (error && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => fetchPurchaseOrders()}>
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
          <h2 className="text-xl font-semibold">Bestellungen</h2>
          <p className="text-sm text-muted-foreground">
            Verwalten Sie Ihre Bestellungen (Purchase Orders)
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
          <span className="text-sm font-medium">
            {selected.size} ausgewählt
          </span>
          <div className="flex-1" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => setArchiveConfirmOpen(true)}
          >
            <Archive className="mr-2 h-4 w-4" />
            Archivieren
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive border-destructive/50 hover:bg-destructive/10"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Löschen
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setSelected(new Set())}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Select
          value={statusFilter}
          onValueChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-[220px]">
            <SelectValue placeholder="Status filtern" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Alle Status</SelectItem>
            {Object.values(PurchaseOrderStatus).map((status) => (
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
        data={purchaseOrders}
        isLoading={isLoading}
        page={page}
        pageCount={totalPages}
        onPageChange={setPage}
        onRowClick={(po) => router.push(`/purchase-orders/${po.id}`)}
        emptyMessage="Keine Bestellungen vorhanden. Laden Sie eine Datei hoch."
      />

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Bestellungen importieren</DialogTitle>
            <DialogDescription>
              Laden Sie eine Excel- (.xlsx) oder CSV-Datei (.csv) mit Bestelldaten hoch.
            </DialogDescription>
          </DialogHeader>
          <FileUpload
            accept={{
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
                ['.xlsx'],
              'application/vnd.ms-excel': ['.xls'],
              'text/csv': ['.csv'],
              'text/plain': ['.csv'],
            }}
            maxFiles={1}
            onUpload={handleUpload}
          />
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bestellungen löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              {selected.size === 1
                ? 'Diese Bestellung wird unwiderruflich gelöscht. Verknüpfte Matching-Ergebnisse gehen ebenfalls verloren.'
                : `${selected.size} Bestellungen werden unwiderruflich gelöscht. Verknüpfte Matching-Ergebnisse gehen ebenfalls verloren.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              disabled={actionLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {actionLoading ? 'Wird gelöscht…' : 'Endgültig löschen'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Archive Confirmation */}
      <AlertDialog open={archiveConfirmOpen} onOpenChange={setArchiveConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bestellungen archivieren?</AlertDialogTitle>
            <AlertDialogDescription>
              {selected.size === 1
                ? 'Diese Bestellung wird archiviert und aus der Standardansicht ausgeblendet. Sie kann über den Filter „Archiviert" weiterhin eingesehen werden.'
                : `${selected.size} Bestellungen werden archiviert und aus der Standardansicht ausgeblendet. Sie können über den Filter „Archiviert" weiterhin eingesehen werden.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkArchive}
              disabled={actionLoading}
            >
              {actionLoading ? 'Wird archiviert…' : 'Archivieren'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
