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
  Truck,
  UserRound,
  FileText,
  GitCompare,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import Link from 'next/link';

function InfoItem({ label, value }: { label: string; value?: string | number | boolean | null }) {
  if (value === undefined || value === null || value === '') return null;
  const display = typeof value === 'boolean' ? (value ? 'Ja' : 'Nein') : String(value);
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{display}</p>
    </div>
  );
}

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const toggleItem = (id: string) => {
    setExpandedItems((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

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
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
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

  const hasLogistics = po.incoterms || po.freightRule || po.paymentTerms || po.discountDays || po.discountPct;
  const hasOrg = po.department || po.costCenter || po.costCarrier || po.budgetCode || po.budgetYear || po.frameworkContract;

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

      {/* Top Cards: Lieferant, Betrag, Termine */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Lieferant</p>
                <p className="font-medium truncate">{po.supplierName}</p>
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
              <DollarSign className="h-5 w-5 text-muted-foreground shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Gesamtbetrag</p>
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
              <Calendar className="h-5 w-5 text-muted-foreground shrink-0" />
              <div>
                <p className="text-xs text-muted-foreground">Bestelldatum</p>
                <p className="font-medium">{formatDate(po.orderDate)}</p>
                {po.expectedDate && (
                  <p className="text-xs text-muted-foreground">
                    Liefertermin: {formatDate(po.expectedDate)}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Organisation & Konditionen — side by side */}
      {(hasOrg || hasLogistics || po.contactPerson || po.approvedBy) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Organisation */}
          {hasOrg && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Organisation
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  <InfoItem label="Abteilung" value={po.department} />
                  <InfoItem label="Kostenstelle" value={po.costCenter} />
                  <InfoItem label="Kostenträger" value={po.costCarrier} />
                  <InfoItem label="Budgetcode" value={po.budgetCode} />
                  <InfoItem label="Budget-Jahr" value={po.budgetYear} />
                  <InfoItem label="Rahmenvertrag" value={po.frameworkContract} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Konditionen & Logistik */}
          {(hasLogistics || po.contactPerson || po.approvedBy) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Truck className="h-4 w-4" />
                  Konditionen &amp; Logistik
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  <InfoItem label="Incoterms" value={po.incoterms} />
                  <InfoItem label="Frachtregel" value={po.freightRule} />
                  <InfoItem label="Zahlungsziel" value={po.paymentTerms} />
                  <InfoItem
                    label="Skonto"
                    value={
                      po.discountDays && po.discountPct
                        ? `${po.discountPct}% bei ${po.discountDays} Tagen`
                        : po.discountPct
                          ? `${po.discountPct}%`
                          : undefined
                    }
                  />
                  <InfoItem label="Anzahlung" value={po.advancePayment} />
                </div>
                {(po.contactPerson || po.approvedBy) && (
                  <div className="mt-4 pt-3 border-t grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                    <InfoItem label="Ansprechpartner" value={po.contactPerson} />
                    <InfoItem label="Freigabe durch" value={po.approvedBy} />
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" />
            Positionen ({po.lineItems.length})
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
                    <TableHead className="w-16 text-right">Menge</TableHead>
                    <TableHead className="w-16">Einheit</TableHead>
                    <TableHead className="w-24 text-right">Einzelpreis</TableHead>
                    <TableHead className="w-24 text-right">Gesamt</TableHead>
                    <TableHead className="w-16">MwSt.</TableHead>
                    <TableHead className="w-8"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {po.lineItems.map((item) => {
                    const hasDetails = item.warehouse || item.customsTariff || item.countryOfOrigin || item.hazardous !== null || item.warrantyMonths || item.glAccount || item.discountPct || item.packagingAllowed !== null;
                    const isExpanded = expandedItems.has(item.id);

                    return (
                      <>
                        <TableRow
                          key={item.id}
                          className={hasDetails ? 'cursor-pointer' : ''}
                          onClick={() => hasDetails && toggleItem(item.id)}
                        >
                          <TableCell className="font-mono text-xs">
                            {item.position}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {item.articleNumber || '-'}
                          </TableCell>
                          <TableCell>{item.description}</TableCell>
                          <TableCell className="font-mono text-right">
                            {item.quantity}
                          </TableCell>
                          <TableCell>{item.unit || '-'}</TableCell>
                          <TableCell className="font-mono text-right">
                            {formatCurrency(item.unitPrice, po.currency)}
                          </TableCell>
                          <TableCell className="font-mono text-right font-medium">
                            {formatCurrency(item.totalPrice, po.currency)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {item.vatRate || '-'}
                          </TableCell>
                          <TableCell>
                            {hasDetails && (
                              isExpanded
                                ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
                                : <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            )}
                          </TableCell>
                        </TableRow>
                        {isExpanded && hasDetails && (
                          <TableRow key={`${item.id}-details`}>
                            <TableCell colSpan={9} className="bg-muted/30 py-3">
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 px-2">
                                <InfoItem label="Rabatt" value={item.discountPct} />
                                <InfoItem label="Lagerort" value={item.warehouse} />
                                <InfoItem label="GL-Konto" value={item.glAccount} />
                                <InfoItem label="Zolltarif" value={item.customsTariff} />
                                <InfoItem label="Herkunftsland" value={item.countryOfOrigin} />
                                <InfoItem label="Gefahrengut" value={item.hazardous} />
                                <InfoItem label="Garantie" value={item.warrantyMonths ? `${item.warrantyMonths} Monate` : undefined} />
                                <InfoItem label="Verpackung" value={item.packagingAllowed} />
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Match History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <GitCompare className="h-4 w-4" />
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
