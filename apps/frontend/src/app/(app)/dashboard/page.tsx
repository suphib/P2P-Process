'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import type { ReportSummary, Invoice, PaginatedResponse } from '@p2p/shared';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import {
  FileText,
  Clock,
  CheckCircle2,
  DollarSign,
  ArrowRight,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface MonthlyData {
  month: string;
  count: number;
  amount: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      setIsLoading(true);
      setError(null);
      try {
        const [summaryRes, monthlyRes, invoicesRes] = await Promise.all([
          api<ReportSummary>('/reports/summary'),
          api<MonthlyData[]>('/reports/invoices').catch(() => []),
          api<PaginatedResponse<Invoice>>('/invoices?limit=5&page=1'),
        ]);
        setSummary(summaryRes);
        setMonthlyData(monthlyRes);
        setRecentInvoices(invoicesRes.data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Fehler beim Laden der Daten'
        );
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, []);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <p className="text-lg font-medium">Fehler beim Laden</p>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Erneut versuchen
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-3">
                <FileText className="h-6 w-6 text-primary" />
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-20 mb-1" />
              ) : (
                <div className="text-3xl font-bold">{summary?.totalInvoices ?? 0}</div>
              )}
              <p className="text-sm text-muted-foreground">Rechnungen gesamt</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 mb-3">
                <Clock className="h-6 w-6 text-amber-600" />
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-20 mb-1" />
              ) : (
                <>
                  <div className="text-3xl font-bold text-amber-600">{summary?.pendingInvoices ?? 0}</div>
                  {summary && summary.totalInvoices > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {((summary.pendingInvoices / summary.totalInvoices) * 100).toFixed(0)}% aller Rechnungen
                    </p>
                  )}
                </>
              )}
              <p className="text-sm text-muted-foreground">Ausstehend</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 mb-3">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-20 mb-1" />
              ) : (
                <>
                  <div className="text-3xl font-bold text-green-600">{summary?.approvedInvoices ?? 0}</div>
                  {summary && summary.totalInvoices > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {((summary.approvedInvoices / summary.totalInvoices) * 100).toFixed(0)}% Genehmigungsrate
                    </p>
                  )}
                </>
              )}
              <p className="text-sm text-muted-foreground">Genehmigt</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 mb-3">
                <DollarSign className="h-6 w-6 text-primary" />
              </div>
              {isLoading ? (
                <Skeleton className="h-8 w-28 mb-1" />
              ) : (
                <div className="text-3xl font-bold">{formatCurrency(summary?.totalAmount ?? 0)}</div>
              )}
              <p className="text-sm text-muted-foreground">Gesamtbetrag</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart + Recent Invoices */}
      <div className="grid gap-6 lg:grid-cols-7">
        {/* Monthly Chart */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Monatliche Rechnungen
            </CardTitle>
            <CardDescription>Anzahl der Rechnungen pro Monat</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-[250px] w-full" />
              </div>
            ) : monthlyData.length === 0 ? (
              <div className="flex h-[250px] items-center justify-center text-muted-foreground text-sm">
                Noch keine Daten vorhanden
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis
                    dataKey="month"
                    className="text-xs"
                    tick={{ fontSize: 12 }}
                  />
                  <YAxis className="text-xs" tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Rechnungen"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Recent Invoices */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Letzte Rechnungen</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/invoices">
                  Alle anzeigen
                  <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-5 w-16" />
                  </div>
                ))}
              </div>
            ) : recentInvoices.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Noch keine Rechnungen vorhanden
              </p>
            ) : (
              <div className="space-y-4">
                {recentInvoices.map((invoice) => (
                  <div
                    key={invoice.id}
                    className="flex items-center gap-3 cursor-pointer hover:bg-accent rounded-lg p-2 -mx-2 transition-colors"
                    onClick={() => router.push(`/invoices/${invoice.id}`)}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                      <FileText className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {invoice.invoiceNumber || 'Ohne Nummer'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {invoice.supplierName || 'Unbekannt'} &middot;{' '}
                        {formatDate(invoice.invoiceDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-medium">
                        {formatCurrency(invoice.grossAmount)}
                      </p>
                      <StatusBadge status={invoice.status} className="text-[10px]" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
