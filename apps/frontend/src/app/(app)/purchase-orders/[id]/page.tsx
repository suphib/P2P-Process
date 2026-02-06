'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { PurchaseOrder, MatchResult, PaginatedResponse } from '@p2p/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/common/status-badge';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ArrowLeft,
  AlertCircle,
  ShoppingCart,
  Building2,
  Calendar,
  DollarSign,
  Hash,
  FolderOpen,
  GitCompare,
} from 'lucide-react';
import Link from 'next/link';

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [poData, matchData] = await Promise.all([
        api<PurchaseOrder>(`/purchase-orders/${id}`),
        api<PaginatedResponse<MatchResult>>(
          `/matching?purchaseOrderId=${id}&limit=50`
        ).catch(() => ({ data: [], total: 0, page: 1, limit: 50, totalPages: 0 })),
      ]);
      setPo(poData);
      setMatchHistory(matchData.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler beim Laden der Bestellung'
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error || !po) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">
          {error || 'Bestellung nicht gefunden'}
        </p>
        <Button variant="outline" onClick={() => fetchData()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          Zurück
        </Button>
        <div className="flex-1">
          <h2 className="text-xl font-semibold">Bestellung {po.poNumber}</h2>
        </div>
        <StatusBadge status={po.status} />
      </div>

      {/* PO Header Info */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Lieferant</p>
                <p className="font-medium">{po.supplierName}</p>
                {po.supplierVatId && (
                  <p className="text-xs text-muted-foreground">
                    USt-IdNr.: {po.supplierVatId}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <DollarSign className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Gesamtbetrag</p>
                <p className="text-lg font-bold">
                  {formatCurrency(po.totalAmount, po.currency)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Bestelldatum</p>
                <p className="font-medium">{formatDate(po.orderDate)}</p>
                {po.expectedDate && (
                  <p className="text-xs text-muted-foreground">
                    Erwartet: {formatDate(po.expectedDate)}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Additional Info */}
      {(po.department || po.costCenter || po.budgetCode) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Zusätzliche Informationen</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-3">
              {po.department && (
                <div>
                  <p className="text-sm text-muted-foreground">Abteilung</p>
                  <p className="font-medium">{po.department}</p>
                </div>
              )}
              {po.costCenter && (
                <div>
                  <p className="text-sm text-muted-foreground">Kostenstelle</p>
                  <p className="font-medium">{po.costCenter}</p>
                </div>
              )}
              {po.budgetCode && (
                <div>
                  <p className="text-sm text-muted-foreground">Budgetcode</p>
                  <p className="font-medium">{po.budgetCode}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Positionen
          </CardTitle>
        </CardHeader>
        <CardContent>
          {po.lineItems.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Keine Positionen vorhanden
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Pos.</TableHead>
                    <TableHead>Artikelnr.</TableHead>
                    <TableHead>Beschreibung</TableHead>
                    <TableHead className="w-20">Menge</TableHead>
                    <TableHead className="w-20">Einheit</TableHead>
                    <TableHead className="w-28">Einzelpreis</TableHead>
                    <TableHead className="w-28">Gesamtpreis</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {po.lineItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-mono text-xs">
                        {item.position}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {item.articleNumber || '-'}
                      </TableCell>
                      <TableCell>{item.description}</TableCell>
                      <TableCell className="font-mono">
                        {item.quantity}
                      </TableCell>
                      <TableCell>{item.unit || '-'}</TableCell>
                      <TableCell className="font-mono">
                        {formatCurrency(item.unitPrice, po.currency)}
                      </TableCell>
                      <TableCell className="font-mono font-medium">
                        {formatCurrency(item.totalPrice, po.currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Match History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <GitCompare className="h-5 w-5" />
            Matching-Verlauf
          </CardTitle>
        </CardHeader>
        <CardContent>
          {matchHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Noch kein Matching durchgeführt
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rechnung</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Datum</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matchHistory.map((match) => (
                    <TableRow key={match.id}>
                      <TableCell className="font-medium">
                        {match.invoice?.invoiceNumber || match.invoiceId}
                      </TableCell>
                      <TableCell className="font-mono">
                        {(match.overallScore * 100).toFixed(0)}%
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={match.status} />
                      </TableCell>
                      <TableCell>{formatDate(match.createdAt)}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/matching/${match.id}`}>
                            Details
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
