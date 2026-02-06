'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { MatchResult } from '@p2p/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { StatusBadge } from '@/components/common/status-badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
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
  CheckCircle2,
  XCircle,
  FileText,
  ShoppingCart,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';

function ScoreBar({
  label,
  score,
  className,
}: {
  label: string;
  score: number;
  className?: string;
}) {
  const percentage = Math.round(score * 100);
  const color =
    score >= 0.9
      ? 'bg-green-500'
      : score >= 0.7
        ? 'bg-yellow-500'
        : 'bg-red-500';

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono font-medium">{percentage}%</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export default function MatchDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [match, setMatch] = useState<MatchResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [approvalNote, setApprovalNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchMatch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api<MatchResult>(`/matching/${id}`);
      setMatch(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Laden des Match-Ergebnisses'
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchMatch();
  }, [fetchMatch]);

  const handleApprove = async () => {
    setIsSubmitting(true);
    try {
      const updated = await api<MatchResult>(`/matching/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ note: approvalNote }),
      });
      setMatch(updated);
      setApproveDialogOpen(false);
      setApprovalNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Genehmigen');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    setIsSubmitting(true);
    try {
      const updated = await api<MatchResult>(`/matching/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: approvalNote }),
      });
      setMatch(updated);
      setRejectDialogOpen(false);
      setApprovalNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Ablehnen');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-48" />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">
          {error || 'Match-Ergebnis nicht gefunden'}
        </p>
        <Button variant="outline" onClick={() => fetchMatch()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  const invoice = match.invoice;
  const po = match.purchaseOrder;

  // Parse lineItemMatches if available
  const lineItemMatches = Array.isArray(match.lineItemMatches)
    ? match.lineItemMatches
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          Zurück
        </Button>
        <div className="flex-1">
          <h2 className="text-xl font-semibold">
            Match: {invoice?.invoiceNumber || '-'} ←→ {po?.poNumber || '-'}
          </h2>
        </div>
        <StatusBadge status={match.status} />
      </div>

      {/* Score Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Score-Übersicht</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div
              className={cn(
                'flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold',
                match.overallScore >= 0.9
                  ? 'bg-green-100 text-green-700'
                  : match.overallScore >= 0.7
                    ? 'bg-yellow-100 text-yellow-700'
                    : 'bg-red-100 text-red-700'
              )}
            >
              {(match.overallScore * 100).toFixed(0)}%
            </div>
            <div>
              <p className="font-medium">Gesamtscore</p>
              <p className="text-sm text-muted-foreground">
                Typ: {match.matchType === 'TWO_WAY' ? '2-Wege-Abgleich' : match.matchType}
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-3">
            <ScoreBar label="Lieferant" score={match.supplierMatch} />
            <ScoreBar label="Preis" score={match.priceMatch} />
            <ScoreBar label="Menge" score={match.quantityMatch} />
          </div>

          {/* Flags */}
          {(match.toleranceExceeded ||
            match.taxMismatch ||
            match.discountMismatch ||
            match.incotermViolation ||
            match.freightLimitExceeded) && (
            <>
              <Separator />
              <div className="space-y-2">
                <p className="text-sm font-medium flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Abweichungen
                </p>
                <div className="flex flex-wrap gap-2">
                  {match.toleranceExceeded && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                      Toleranz überschritten
                    </Badge>
                  )}
                  {match.taxMismatch && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                      Steuerabweichung
                    </Badge>
                  )}
                  {match.discountMismatch && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                      Rabattabweichung
                    </Badge>
                  )}
                  {match.incotermViolation && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                      Incoterm-Verletzung
                    </Badge>
                  )}
                  {match.freightLimitExceeded && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                      Frachtlimit überschritten
                    </Badge>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Side-by-side Comparison */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Invoice */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Rechnung
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {invoice ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">Rechnungsnr.</p>
                    <p className="font-medium">{invoice.invoiceNumber || '-'}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lieferant</p>
                    <p className="font-medium">{invoice.supplierName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Bruttobetrag</p>
                    <p className="font-medium font-mono">
                      {formatCurrency(invoice.grossAmount, invoice.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Datum</p>
                    <p className="font-medium">{formatDate(invoice.invoiceDate)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Status</p>
                    <StatusBadge status={invoice.status} />
                  </div>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/invoices/${invoice.id}`}>
                    Rechnung öffnen
                  </Link>
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Rechnungsdaten nicht verfügbar
              </p>
            )}
          </CardContent>
        </Card>

        {/* Purchase Order */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Bestellung
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {po ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-muted-foreground">Bestellnr.</p>
                    <p className="font-medium">{po.poNumber}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lieferant</p>
                    <p className="font-medium">{po.supplierName}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Gesamtbetrag</p>
                    <p className="font-medium font-mono">
                      {formatCurrency(po.totalAmount, po.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Bestelldatum</p>
                    <p className="font-medium">{formatDate(po.orderDate)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Status</p>
                    <StatusBadge status={po.status} />
                  </div>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/purchase-orders/${po.id}`}>
                    Bestellung öffnen
                  </Link>
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Bestelldaten nicht verfügbar
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Price / Quantity Differences */}
      {(match.priceDifference !== null || match.quantityDifference !== null) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Differenzen</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              {match.priceDifference !== null && (
                <div>
                  <p className="text-sm text-muted-foreground">Preisdifferenz</p>
                  <p
                    className={cn(
                      'text-lg font-bold font-mono',
                      match.priceDifference === 0
                        ? 'text-green-600'
                        : 'text-red-600'
                    )}
                  >
                    {formatCurrency(match.priceDifference)}
                  </p>
                </div>
              )}
              {match.quantityDifference !== null && (
                <div>
                  <p className="text-sm text-muted-foreground">Mengendifferenz</p>
                  <p
                    className={cn(
                      'text-lg font-bold font-mono',
                      match.quantityDifference === 0
                        ? 'text-green-600'
                        : 'text-red-600'
                    )}
                  >
                    {match.quantityDifference > 0 ? '+' : ''}
                    {match.quantityDifference}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Discrepancy Notes */}
      {match.discrepancyNotes && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-amber-800">
              <AlertTriangle className="h-5 w-5" />
              Abweichungsnotizen
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-amber-900 whitespace-pre-wrap">
              {match.discrepancyNotes}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Approval Note */}
      {match.approvalNote && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Genehmigungsnotiz</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {match.approvalNote}
            </p>
            {match.approvedAt && (
              <p className="text-xs text-muted-foreground mt-2">
                Genehmigt am: {formatDate(match.approvedAt)}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Line Item Comparison */}
      {lineItemMatches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Positionsvergleich</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rechnung Pos.</TableHead>
                    <TableHead>Bestellung Pos.</TableHead>
                    <TableHead>Beschreibung</TableHead>
                    <TableHead>Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lineItemMatches.map((item: Record<string, unknown>, index: number) => (
                    <TableRow key={index}>
                      <TableCell className="font-mono">
                        {String(item.invoicePosition ?? '-')}
                      </TableCell>
                      <TableCell className="font-mono">
                        {String(item.poPosition ?? '-')}
                      </TableCell>
                      <TableCell>{String(item.description ?? '-')}</TableCell>
                      <TableCell>
                        {item.score !== undefined && item.score !== null ? (
                          <span
                            className={cn(
                              'font-mono text-sm',
                              Number(item.score) >= 0.9
                                ? 'text-green-600'
                                : Number(item.score) >= 0.7
                                  ? 'text-yellow-600'
                                  : 'text-red-600'
                            )}
                          >
                            {(Number(item.score) * 100).toFixed(0)}%
                          </span>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button
          className="bg-green-600 hover:bg-green-700"
          onClick={() => setApproveDialogOpen(true)}
        >
          <CheckCircle2 className="mr-2 h-4 w-4" />
          Genehmigen
        </Button>
        <Button
          variant="destructive"
          onClick={() => setRejectDialogOpen(true)}
        >
          <XCircle className="mr-2 h-4 w-4" />
          Ablehnen
        </Button>
      </div>

      {/* Approve Dialog */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Match genehmigen</DialogTitle>
            <DialogDescription>
              Möchten Sie dieses Matching-Ergebnis genehmigen? Optional können Sie eine Notiz hinzufügen.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Optionale Notiz..."
            value={approvalNote}
            onChange={(e) => setApprovalNote(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setApproveDialogOpen(false)}
            >
              Abbrechen
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={handleApprove}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Wird genehmigt...' : 'Genehmigen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Match ablehnen</DialogTitle>
            <DialogDescription>
              Möchten Sie dieses Matching-Ergebnis ablehnen? Bitte geben Sie einen Grund an.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Grund für die Ablehnung..."
            value={approvalNote}
            onChange={(e) => setApprovalNote(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectDialogOpen(false)}
            >
              Abbrechen
            </Button>
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Wird abgelehnt...' : 'Ablehnen'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
