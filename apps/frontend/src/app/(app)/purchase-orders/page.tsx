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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Upload, AlertCircle, MoreHorizontal, Eye } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const columns: ColumnDef<PurchaseOrder, unknown>[] = [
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
              window.location.href = `/purchase-orders/${row.original.id}`;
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

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);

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
          Excel hochladen
        </Button>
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
          <SelectTrigger className="w-[220px]">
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
        emptyMessage="Keine Bestellungen vorhanden. Laden Sie eine Excel-Datei hoch."
      />

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Bestellungen importieren</DialogTitle>
            <DialogDescription>
              Laden Sie eine Excel-Datei (.xlsx) mit Bestelldaten hoch.
            </DialogDescription>
          </DialogHeader>
          <FileUpload
            accept={{
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
                ['.xlsx'],
              'application/vnd.ms-excel': ['.xls'],
            }}
            maxFiles={1}
            onUpload={handleUpload}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
