'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { api } from '@/lib/api';
import {
  cn,
  formatCurrency,
  formatDate,
  getConfidenceColor,
  getConfidenceBg,
} from '@/lib/utils';
import type { Invoice, InvoiceLineItem } from '@p2p/shared';
import { InvoiceStatus } from '@p2p/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  CheckCircle2,
  XCircle,
  RefreshCw,
  GitCompare,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Save,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';

// Set PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

interface FieldConfig {
  key: keyof Invoice;
  label: string;
  type: 'text' | 'number' | 'date' | 'currency';
}

const fields: FieldConfig[] = [
  { key: 'invoiceNumber', label: 'Rechnungsnummer', type: 'text' },
  { key: 'supplierName', label: 'Lieferant', type: 'text' },
  { key: 'supplierVatId', label: 'USt-IdNr.', type: 'text' },
  { key: 'invoiceDate', label: 'Rechnungsdatum', type: 'date' },
  { key: 'dueDate', label: 'Fälligkeitsdatum', type: 'date' },
  { key: 'currency', label: 'Währung', type: 'text' },
  { key: 'netAmount', label: 'Nettobetrag', type: 'currency' },
  { key: 'vatAmount', label: 'MwSt.-Betrag', type: 'currency' },
  { key: 'grossAmount', label: 'Bruttobetrag', type: 'currency' },
  { key: 'vatRate', label: 'MwSt.-Satz (%)', type: 'number' },
];

export default function InvoiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [editedFields, setEditedFields] = useState<Record<string, unknown>>({});
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPdf, setShowPdf] = useState(true);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pdfScale, setPdfScale] = useState(1.0);
  const [isMobile, setIsMobile] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const fetchInvoice = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api<Invoice>(`/invoices/${id}`);
      setInvoice(data);
      setLineItems(data.lineItems || []);
      setEditedFields({});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fehler beim Laden der Rechnung'
      );
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchInvoice();
  }, [fetchInvoice]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'a' && !e.shiftKey) {
          e.preventDefault();
          handleApprove();
        } else if (e.key === 'r' && !e.shiftKey) {
          e.preventDefault();
          handleReject();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoice]);

  const getFieldValue = (key: string) => {
    if (key in editedFields) return editedFields[key];
    if (invoice) return (invoice as unknown as Record<string, unknown>)[key];
    return '';
  };

  const setFieldValue = (key: string, value: unknown) => {
    setEditedFields((prev) => ({ ...prev, [key]: value }));
  };

  const hasChanges = Object.keys(editedFields).length > 0;

  const handleSave = async () => {
    if (!hasChanges || !invoice) return;
    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(editedFields)) {
        if (['netAmount', 'vatAmount', 'grossAmount', 'vatRate'].includes(key)) {
          payload[key] = value ? Number(value) : null;
        } else {
          payload[key] = value || null;
        }
      }
      const updated = await api<Invoice>(`/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setInvoice(updated);
      setEditedFields({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Speichern');
    } finally {
      setIsSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!invoice) return;
    try {
      const updated = await api<Invoice>(`/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: InvoiceStatus.APPROVED }),
      });
      setInvoice(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Genehmigen');
    }
  };

  const handleReject = async () => {
    if (!invoice) return;
    try {
      const updated = await api<Invoice>(`/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: InvoiceStatus.REJECTED }),
      });
      setInvoice(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Ablehnen');
    }
  };

  const handleReExtract = async () => {
    if (!invoice) return;
    try {
      await api(`/invoices/${id}/re-extract`, { method: 'POST' });
      fetchInvoice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler bei der erneuten Extraktion');
    }
  };

  const handleRunMatching = async () => {
    if (!invoice) return;
    try {
      await api(`/matching/run`, {
        method: 'POST',
        body: JSON.stringify({ invoiceId: id }),
      });
      router.push('/matching');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fehler beim Matching');
    }
  };

  const updateLineItem = (index: number, key: keyof InvoiceLineItem, value: unknown) => {
    setLineItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [key]: value };
      return updated;
    });
  };

  const isCsvImport = invoice?.mimeType?.includes('csv') || invoice?.fileName?.toLowerCase().endsWith('.csv');
  const pdfUrl = invoice ? `${API_BASE}/invoices/${id}/file` : '';

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-[600px]" />
          <div className="space-y-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error && !invoice) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => fetchInvoice()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  if (!invoice) return null;

  const pdfViewer = (
    <div className="flex flex-col h-full">
      {/* PDF controls */}
      <div className="flex items-center justify-between border-b p-2 bg-muted/30">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs px-2">
            {currentPage} / {numPages || '?'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
            disabled={currentPage >= numPages}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setPdfScale((s) => Math.max(0.5, s - 0.1))}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-xs px-1">{(pdfScale * 100).toFixed(0)}%</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setPdfScale((s) => Math.min(2.0, s + 0.1))}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {/* PDF document */}
      <div className="flex-1 overflow-auto bg-muted/20 flex justify-center p-4">
        <Document
          file={pdfUrl}
          onLoadSuccess={({ numPages: n }) => setNumPages(n)}
          loading={
            <div className="flex items-center justify-center h-96">
              <Skeleton className="h-[500px] w-[350px]" />
            </div>
          }
          error={
            <div className="flex items-center justify-center h-96 text-muted-foreground text-sm">
              PDF konnte nicht geladen werden
            </div>
          }
        >
          <Page
            pageNumber={currentPage}
            scale={pdfScale}
            renderTextLayer
            renderAnnotationLayer
          />
        </Document>
      </div>
    </div>
  );

  const formContent = (
    <div ref={formRef} className="space-y-6 overflow-y-auto p-1">
      {/* Status + Actions Header */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          Zurück
        </Button>
        <div className="flex-1" />
        <StatusBadge status={invoice.status} />
        {invoice.confidence !== null && invoice.confidence !== undefined && (
          <Badge
            variant="outline"
            className={cn(
              'font-mono',
              getConfidenceBg(invoice.confidence),
              getConfidenceColor(invoice.confidence)
            )}
          >
            {(invoice.confidence * 100).toFixed(0)}% Konfidenz
          </Badge>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Extracted Fields */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rechnungsdaten</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => {
              const value = getFieldValue(field.key);
              const isEdited = field.key in editedFields;
              const confidence = invoice.confidence;

              return (
                <div key={field.key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={field.key} className="text-xs">
                      {field.label}
                    </Label>
                    <div className="flex items-center gap-1">
                      {isEdited && (
                        <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                          Bearbeitet
                        </Badge>
                      )}
                      {confidence !== null && confidence !== undefined && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger>
                              <div
                                className={cn(
                                  'h-2 w-2 rounded-full',
                                  confidence >= 0.9
                                    ? 'bg-green-500'
                                    : confidence >= 0.7
                                      ? 'bg-yellow-500'
                                      : 'bg-red-500'
                                )}
                              />
                            </TooltipTrigger>
                            <TooltipContent>
                              Konfidenz: {(confidence * 100).toFixed(0)}%
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                  </div>
                  <Input
                    id={field.key}
                    type={
                      field.type === 'date'
                        ? 'date'
                        : field.type === 'number' || field.type === 'currency'
                          ? 'number'
                          : 'text'
                    }
                    step={field.type === 'currency' ? '0.01' : undefined}
                    value={value !== null && value !== undefined ? String(value) : ''}
                    onChange={(e) =>
                      setFieldValue(
                        field.key,
                        e.target.value === '' ? null : e.target.value
                      )
                    }
                    className={cn(
                      'h-9',
                      isEdited && 'border-blue-400 ring-1 ring-blue-200'
                    )}
                  />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Positionen</CardTitle>
        </CardHeader>
        <CardContent>
          {lineItems.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Keine Positionen extrahiert
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Pos.</TableHead>
                    <TableHead>Beschreibung</TableHead>
                    <TableHead className="w-20">Menge</TableHead>
                    <TableHead className="w-20">Einheit</TableHead>
                    <TableHead className="w-28">Einzelpreis</TableHead>
                    <TableHead className="w-28">Gesamtpreis</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lineItems.map((item, index) => (
                    <TableRow key={item.id || index}>
                      <TableCell className="font-mono text-xs">
                        {item.position}
                      </TableCell>
                      <TableCell>
                        <Input
                          value={item.description || ''}
                          onChange={(e) =>
                            updateLineItem(index, 'description', e.target.value)
                          }
                          className="h-8 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={item.quantity ?? ''}
                          onChange={(e) =>
                            updateLineItem(index, 'quantity', Number(e.target.value))
                          }
                          className="h-8 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={item.unit || ''}
                          onChange={(e) =>
                            updateLineItem(index, 'unit', e.target.value)
                          }
                          className="h-8 text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.01"
                          value={item.unitPrice ?? ''}
                          onChange={(e) =>
                            updateLineItem(index, 'unitPrice', Number(e.target.value))
                          }
                          className="h-8 text-sm font-mono"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.01"
                          value={item.totalPrice ?? ''}
                          onChange={(e) =>
                            updateLineItem(index, 'totalPrice', Number(e.target.value))
                          }
                          className="h-8 text-sm font-mono"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notes */}
      {invoice.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notizen</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {invoice.notes}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-2 sticky bottom-0 bg-background pt-4 border-t">
        {hasChanges && (
          <Button onClick={handleSave} disabled={isSaving}>
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? 'Wird gespeichert...' : 'Speichern'}
          </Button>
        )}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="default" onClick={handleApprove} className="bg-green-600 hover:bg-green-700">
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Genehmigen
              </Button>
            </TooltipTrigger>
            <TooltipContent>Ctrl+A</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="destructive" onClick={handleReject}>
                <XCircle className="mr-2 h-4 w-4" />
                Ablehnen
              </Button>
            </TooltipTrigger>
            <TooltipContent>Ctrl+R</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        {!isCsvImport && (
          <Button variant="outline" onClick={handleReExtract}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Erneut extrahieren
          </Button>
        )}
        <Button variant="outline" onClick={handleRunMatching}>
          <GitCompare className="mr-2 h-4 w-4" />
          Matching starten
        </Button>
      </div>
    </div>
  );

  // Mobile layout
  if (isMobile) {
    return (
      <div className="relative h-full">
        {formContent}

        {!isCsvImport && (
          <>
            {/* Floating PDF toggle */}
            <button
              onClick={() => setShowPdf(!showPdf)}
              className="fixed bottom-20 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
            >
              {showPdf ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>

            {/* PDF overlay on mobile */}
            {showPdf && (
              <div className="fixed inset-0 z-30 bg-background">
                <div className="flex h-full flex-col">
                  <div className="flex items-center justify-between border-b p-3">
                    <h3 className="font-medium">PDF Vorschau</h3>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setShowPdf(false)}
                    >
                      <XCircle className="h-5 w-5" />
                    </Button>
                  </div>
                  {pdfViewer}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // Desktop: CSV imports get full-width form, PDFs get split-screen
  if (isCsvImport) {
    return (
      <div className="h-[calc(100vh-7rem)] overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          {formContent}
        </div>
      </div>
    );
  }

  // Desktop split-screen layout (PDF)
  return (
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      {/* PDF Viewer - Left */}
      <div
        className={cn(
          'rounded-lg border bg-card overflow-hidden transition-all',
          showPdf ? 'w-1/2' : 'w-0 border-0'
        )}
      >
        {showPdf && pdfViewer}
      </div>

      {/* Toggle */}
      <div className="flex items-start pt-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setShowPdf(!showPdf)}
          className="h-8 w-8"
        >
          {showPdf ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>

      {/* Form - Right */}
      <div className={cn('overflow-y-auto', showPdf ? 'w-1/2' : 'flex-1')}>
        {formContent}
      </div>
    </div>
  );
}
