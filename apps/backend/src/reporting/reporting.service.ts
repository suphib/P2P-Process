import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { InvoiceStatus, MatchStatus } from '@prisma/client';

@Injectable()
export class ReportingService {
  constructor(private prisma: PrismaService) {}

  async getSummary() {
    const [
      totalInvoices,
      statusCounts,
      totalAmount,
      pendingAmount,
      approvedAmount,
    ] = await Promise.all([
      this.prisma.invoice.count(),
      this.prisma.invoice.groupBy({
        by: ['status'],
        _count: true,
      }),
      this.prisma.invoice.aggregate({ _sum: { grossAmount: true } }),
      this.prisma.invoice.aggregate({
        where: { status: { in: [InvoiceStatus.UPLOADED, InvoiceStatus.EXTRACTING, InvoiceStatus.EXTRACTED, InvoiceStatus.VALIDATED, InvoiceStatus.MATCHED] } },
        _sum: { grossAmount: true },
      }),
      this.prisma.invoice.aggregate({
        where: { status: InvoiceStatus.APPROVED },
        _sum: { grossAmount: true },
      }),
    ]);

    const statusMap = Object.fromEntries(
      statusCounts.map((s) => [s.status, s._count]),
    );

    return {
      totalInvoices,
      pendingInvoices:
        (statusMap[InvoiceStatus.UPLOADED] || 0) +
        (statusMap[InvoiceStatus.EXTRACTING] || 0) +
        (statusMap[InvoiceStatus.EXTRACTED] || 0) +
        (statusMap[InvoiceStatus.VALIDATED] || 0) +
        (statusMap[InvoiceStatus.MATCHED] || 0),
      approvedInvoices: statusMap[InvoiceStatus.APPROVED] || 0,
      rejectedInvoices: statusMap[InvoiceStatus.REJECTED] || 0,
      totalAmount: Number(totalAmount._sum.grossAmount || 0),
      pendingAmount: Number(pendingAmount._sum.grossAmount || 0),
      approvedAmount: Number(approvedAmount._sum.grossAmount || 0),
    };
  }

  async getInvoiceStats() {
    const [byStatus, byMonth] = await Promise.all([
      this.prisma.invoice.groupBy({
        by: ['status'],
        _count: true,
        _sum: { grossAmount: true },
      }),
      this.prisma.$queryRaw<Array<{ month: string; count: bigint; total: number }>>`
        SELECT
          TO_CHAR("createdAt", 'YYYY-MM') as month,
          COUNT(*) as count,
          COALESCE(SUM("grossAmount"), 0) as total
        FROM "Invoice"
        GROUP BY TO_CHAR("createdAt", 'YYYY-MM')
        ORDER BY month DESC
        LIMIT 12
      `,
    ]);

    return {
      byStatus: byStatus.map((s) => ({
        status: s.status,
        count: s._count,
        totalAmount: Number(s._sum.grossAmount || 0),
      })),
      byMonth: byMonth.map((m) => ({
        month: m.month,
        count: Number(m.count),
        totalAmount: Number(m.total),
      })),
    };
  }

  async getMatchingStats() {
    const [byStatus, avgScore] = await Promise.all([
      this.prisma.matchResult.groupBy({
        by: ['status'],
        _count: true,
        _avg: { overallScore: true },
      }),
      this.prisma.matchResult.aggregate({
        _avg: { overallScore: true },
        _count: true,
      }),
    ]);

    const needsReviewCount = byStatus.find(
      (s) => s.status === MatchStatus.NEEDS_REVIEW,
    )?._count || 0;

    return {
      totalMatches: avgScore._count,
      avgScore: Math.round(avgScore._avg.overallScore || 0),
      discrepancyRate:
        avgScore._count > 0
          ? Math.round((needsReviewCount / avgScore._count) * 100)
          : 0,
      byStatus: byStatus.map((s) => ({
        status: s.status,
        count: s._count,
        avgScore: Math.round(s._avg.overallScore || 0),
      })),
    };
  }
}
