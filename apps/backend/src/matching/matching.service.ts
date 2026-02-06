import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MatchStatus, MatchType, InvoiceStatus, PurchaseOrderStatus, Prisma } from '@prisma/client';

interface LineItemMatch {
  invoiceItemId: string;
  poItemId: string;
  priceMatch: number;
  quantityMatch: number;
  descriptionMatch: number;
}

interface MatchScores {
  overallScore: number;
  supplierScore: number;
  priceScore: number;
  quantityScore: number;
  priceDifference: number | null;
  quantityDifference: number | null;
  toleranceExceeded: boolean;
  taxMismatch: boolean;
  lineItemMatches: LineItemMatch[];
  discrepancyNotes: string | null;
}

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  // Configurable thresholds
  private readonly SUPPLIER_SIMILARITY_THRESHOLD = 0.3;
  private readonly AUTO_APPROVE_THRESHOLD = 95;
  private readonly PRICE_TOLERANCE_PERCENT = 2;
  private readonly PRICE_TOLERANCE_ABSOLUTE = 5; // EUR

  // Score weights
  private readonly SUPPLIER_WEIGHT = 30;
  private readonly PRICE_WEIGHT = 40;
  private readonly QUANTITY_WEIGHT = 30;

  constructor(private prisma: PrismaService) {}

  async runMatch(invoiceId: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { lineItems: { orderBy: { position: 'asc' } } },
    });

    if (!invoice) {
      throw new NotFoundException('Rechnung nicht gefunden');
    }

    if (!invoice.supplierName) {
      throw new Error('Rechnung hat keinen Lieferantennamen für Matching');
    }

    // Find candidates using pg_trgm fuzzy matching
    const candidates = await this.findCandidates(
      invoice.supplierName,
      invoice.supplierVatId,
    );

    if (candidates.length === 0) {
      return {
        message: 'Keine passenden Bestellungen gefunden',
        candidates: 0,
      };
    }

    // Score each candidate
    const results: Array<{
      purchaseOrderId: string;
      scores: MatchScores;
    }> = [];

    for (const candidate of candidates) {
      const po = await this.prisma.purchaseOrder.findUnique({
        where: { id: candidate.id },
        include: { lineItems: { orderBy: { position: 'asc' } } },
      });
      if (!po) continue;

      const scores = this.calculateScores(invoice, po);
      results.push({ purchaseOrderId: po.id, scores });
    }

    // Sort by overall score, take best match
    results.sort((a, b) => b.scores.overallScore - a.scores.overallScore);
    const bestMatch = results[0];

    if (!bestMatch) {
      return { message: 'Kein Match gefunden', candidates: candidates.length };
    }

    const { scores } = bestMatch;

    // Determine status based on score
    let status: MatchStatus;
    if (scores.overallScore >= this.AUTO_APPROVE_THRESHOLD) {
      status = MatchStatus.AUTO_APPROVED;
    } else if (scores.overallScore >= 70) {
      status = MatchStatus.NEEDS_REVIEW;
    } else {
      status = MatchStatus.PENDING;
    }

    // Create match result
    const matchResult = await this.prisma.matchResult.upsert({
      where: {
        invoiceId_purchaseOrderId: {
          invoiceId,
          purchaseOrderId: bestMatch.purchaseOrderId,
        },
      },
      create: {
        invoiceId,
        purchaseOrderId: bestMatch.purchaseOrderId,
        matchType: MatchType.TWO_WAY,
        status,
        overallScore: scores.overallScore,
        priceMatch: scores.priceScore,
        quantityMatch: scores.quantityScore,
        supplierMatch: scores.supplierScore,
        priceDifference: scores.priceDifference,
        quantityDifference: scores.quantityDifference,
        toleranceExceeded: scores.toleranceExceeded,
        taxMismatch: scores.taxMismatch,
        discountMismatch: false,
        lineItemMatches: scores.lineItemMatches as any,
        discrepancyNotes: scores.discrepancyNotes,
      },
      update: {
        status,
        overallScore: scores.overallScore,
        priceMatch: scores.priceScore,
        quantityMatch: scores.quantityScore,
        supplierMatch: scores.supplierScore,
        priceDifference: scores.priceDifference,
        quantityDifference: scores.quantityDifference,
        toleranceExceeded: scores.toleranceExceeded,
        taxMismatch: scores.taxMismatch,
        lineItemMatches: scores.lineItemMatches as any,
        discrepancyNotes: scores.discrepancyNotes,
      },
      include: { invoice: true, purchaseOrder: true },
    });

    // Update invoice status
    await this.prisma.invoice.update({
      where: { id: invoiceId },
      data: { status: InvoiceStatus.MATCHED },
    });

    // Update PO status
    if (status === MatchStatus.AUTO_APPROVED) {
      await this.prisma.purchaseOrder.update({
        where: { id: bestMatch.purchaseOrderId },
        data: { status: PurchaseOrderStatus.FULLY_MATCHED },
      });
    } else {
      await this.prisma.purchaseOrder.update({
        where: { id: bestMatch.purchaseOrderId },
        data: { status: PurchaseOrderStatus.PARTIALLY_MATCHED },
      });
    }

    return matchResult;
  }

  private async findCandidates(supplierName: string, supplierVatId: string | null) {
    // If we have a VAT ID, try exact match first
    if (supplierVatId) {
      const exactMatch = await this.prisma.purchaseOrder.findMany({
        where: {
          supplierVatId,
          status: { in: [PurchaseOrderStatus.ACTIVE, PurchaseOrderStatus.PARTIALLY_MATCHED] },
        },
        select: { id: true, supplierName: true },
      });

      if (exactMatch.length > 0) {
        return exactMatch;
      }
    }

    // Fuzzy match using pg_trgm
    const candidates: Array<{ id: string; supplierName: string }> = await this.prisma.$queryRaw`
      SELECT id, "supplierName"
      FROM "PurchaseOrder"
      WHERE status IN ('ACTIVE', 'PARTIALLY_MATCHED')
        AND similarity("supplierName", ${supplierName}) > ${this.SUPPLIER_SIMILARITY_THRESHOLD}
      ORDER BY similarity("supplierName", ${supplierName}) DESC
      LIMIT 10
    `;

    return candidates;
  }

  private calculateScores(
    invoice: any,
    purchaseOrder: any,
  ): MatchScores {
    // Supplier score
    const supplierScore = this.calculateSupplierScore(invoice, purchaseOrder);

    // Price score
    const { priceScore, priceDifference, toleranceExceeded } = this.calculatePriceScore(
      invoice,
      purchaseOrder,
    );

    // Quantity score (based on line items)
    const { quantityScore, quantityDifference } = this.calculateQuantityScore(
      invoice.lineItems,
      purchaseOrder.lineItems,
    );

    // Tax mismatch
    const taxMismatch = this.checkTaxMismatch(invoice, purchaseOrder);

    // Line item level matching
    const lineItemMatches = this.matchLineItems(invoice.lineItems, purchaseOrder.lineItems);

    // Weighted overall score
    const overallScore = Math.round(
      (supplierScore * this.SUPPLIER_WEIGHT +
        priceScore * this.PRICE_WEIGHT +
        quantityScore * this.QUANTITY_WEIGHT) / 100,
    );

    // Build discrepancy notes
    const notes: string[] = [];
    if (toleranceExceeded) notes.push(`Preisabweichung: ${priceDifference?.toFixed(2)} EUR`);
    if (taxMismatch) notes.push('MwSt-Abweichung erkannt');
    if (quantityDifference && Math.abs(Number(quantityDifference)) > 0) {
      notes.push(`Mengenabweichung: ${quantityDifference}`);
    }

    return {
      overallScore,
      supplierScore: Math.round(supplierScore),
      priceScore: Math.round(priceScore),
      quantityScore: Math.round(quantityScore),
      priceDifference,
      quantityDifference,
      toleranceExceeded,
      taxMismatch,
      lineItemMatches,
      discrepancyNotes: notes.length > 0 ? notes.join('; ') : null,
    };
  }

  private calculateSupplierScore(invoice: any, po: any): number {
    // Exact VAT ID match → 100%
    if (invoice.supplierVatId && po.supplierVatId && invoice.supplierVatId === po.supplierVatId) {
      return 100;
    }

    // Name comparison (simple normalized comparison)
    const invName = (invoice.supplierName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const poName = (po.supplierName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (invName === poName) return 100;

    // Partial match
    if (invName.includes(poName) || poName.includes(invName)) return 85;

    // Levenshtein-like similarity
    const longer = invName.length > poName.length ? invName : poName;
    const shorter = invName.length > poName.length ? poName : invName;
    if (longer.length === 0) return 0;

    let matches = 0;
    for (let i = 0; i < shorter.length; i++) {
      if (longer.includes(shorter[i])) matches++;
    }

    return Math.round((matches / longer.length) * 100);
  }

  private calculatePriceScore(invoice: any, po: any) {
    const invAmount = Number(invoice.grossAmount || invoice.netAmount || 0);
    const poAmount = Number(po.totalAmount || 0);

    if (invAmount === 0 || poAmount === 0) {
      return { priceScore: 50, priceDifference: null, toleranceExceeded: false };
    }

    const priceDifference = invAmount - poAmount;
    const percentDiff = Math.abs(priceDifference / poAmount) * 100;

    const toleranceExceeded =
      percentDiff > this.PRICE_TOLERANCE_PERCENT &&
      Math.abs(priceDifference) > this.PRICE_TOLERANCE_ABSOLUTE;

    let priceScore: number;
    if (priceDifference === 0) {
      priceScore = 100;
    } else if (percentDiff <= 1) {
      priceScore = 95;
    } else if (percentDiff <= 2) {
      priceScore = 90;
    } else if (percentDiff <= 5) {
      priceScore = 75;
    } else if (percentDiff <= 10) {
      priceScore = 50;
    } else {
      priceScore = Math.max(0, 100 - percentDiff);
    }

    return { priceScore, priceDifference, toleranceExceeded };
  }

  private calculateQuantityScore(invoiceItems: any[], poItems: any[]) {
    if (invoiceItems.length === 0 || poItems.length === 0) {
      return { quantityScore: 50, quantityDifference: null };
    }

    let totalDifference = 0;
    let matchedItems = 0;

    for (const invItem of invoiceItems) {
      const poItem = this.findBestLineItemMatch(invItem, poItems);
      if (poItem) {
        matchedItems++;
        const invQty = Number(invItem.quantity);
        const poQty = Number(poItem.quantity);
        totalDifference += Math.abs(invQty - poQty);
      }
    }

    const quantityDifference = totalDifference;
    const matchRatio = invoiceItems.length > 0 ? matchedItems / invoiceItems.length : 0;

    let quantityScore = matchRatio * 100;
    if (totalDifference === 0 && matchedItems > 0) {
      quantityScore = 100;
    } else if (totalDifference > 0) {
      quantityScore = Math.max(0, quantityScore - totalDifference * 5);
    }

    return { quantityScore: Math.min(100, quantityScore), quantityDifference };
  }

  private findBestLineItemMatch(invItem: any, poItems: any[]) {
    // Try article number first
    if (invItem.articleNumber) {
      const match = poItems.find(
        (p: any) => p.articleNumber && p.articleNumber === invItem.articleNumber,
      );
      if (match) return match;
    }

    // Try description similarity
    const invDesc = (invItem.description || '').toLowerCase();
    let bestMatch = null;
    let bestScore = 0;

    for (const poItem of poItems) {
      const poDesc = (poItem.description || '').toLowerCase();
      if (invDesc === poDesc) return poItem;

      // Simple word overlap
      const invWords = invDesc.split(/\s+/);
      const poWords = poDesc.split(/\s+/);
      const commonWords = invWords.filter((w: string) => poWords.includes(w));
      const score = commonWords.length / Math.max(invWords.length, poWords.length);

      if (score > bestScore) {
        bestScore = score;
        bestMatch = poItem;
      }
    }

    return bestScore > 0.3 ? bestMatch : null;
  }

  private matchLineItems(invoiceItems: any[], poItems: any[]): LineItemMatch[] {
    const matches: LineItemMatch[] = [];

    for (const invItem of invoiceItems) {
      const poItem = this.findBestLineItemMatch(invItem, poItems);
      if (poItem) {
        const invPrice = Number(invItem.totalPrice);
        const poPrice = Number(poItem.totalPrice);
        const invQty = Number(invItem.quantity);
        const poQty = Number(poItem.quantity);

        matches.push({
          invoiceItemId: invItem.id,
          poItemId: poItem.id,
          priceMatch: invPrice === poPrice ? 100 : Math.max(0, 100 - Math.abs((invPrice - poPrice) / poPrice) * 100),
          quantityMatch: invQty === poQty ? 100 : Math.max(0, 100 - Math.abs((invQty - poQty) / poQty) * 100),
          descriptionMatch: invItem.description === poItem.description ? 100 : 70,
        });
      }
    }

    return matches;
  }

  private checkTaxMismatch(invoice: any, po: any): boolean {
    // Simple tax check - if invoice has VAT but amounts don't add up
    if (invoice.netAmount && invoice.vatAmount && invoice.grossAmount) {
      const calculated = Number(invoice.netAmount) + Number(invoice.vatAmount);
      const gross = Number(invoice.grossAmount);
      return Math.abs(calculated - gross) > 0.01;
    }
    return false;
  }

  async findAll(query: {
    page?: number;
    limit?: number;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.MatchResultWhereInput = {};
    if (query.status) {
      where.status = query.status as MatchStatus;
    }

    const sortField = (query.sortBy || 'createdAt') as keyof Prisma.MatchResultOrderByWithRelationInput;
    const orderBy = { [sortField]: query.sortOrder || 'desc' } as Prisma.MatchResultOrderByWithRelationInput;

    const [data, total] = await Promise.all([
      this.prisma.matchResult.findMany({
        where,
        include: {
          invoice: { select: { id: true, invoiceNumber: true, supplierName: true, grossAmount: true } },
          purchaseOrder: { select: { id: true, poNumber: true, supplierName: true, totalAmount: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.matchResult.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const match = await this.prisma.matchResult.findUnique({
      where: { id },
      include: {
        invoice: { include: { lineItems: true } },
        purchaseOrder: { include: { lineItems: true } },
        approvedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!match) {
      throw new NotFoundException('Match nicht gefunden');
    }

    return match;
  }

  async approve(id: string, userId: string, note?: string) {
    const match = await this.findOne(id);

    const updated = await this.prisma.matchResult.update({
      where: { id },
      data: {
        status: MatchStatus.APPROVED,
        approvedById: userId,
        approvalNote: note || null,
        approvedAt: new Date(),
      },
    });

    await this.prisma.invoice.update({
      where: { id: match.invoiceId },
      data: { status: InvoiceStatus.APPROVED },
    });

    await this.prisma.purchaseOrder.update({
      where: { id: match.purchaseOrderId },
      data: { status: PurchaseOrderStatus.FULLY_MATCHED },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        invoiceId: match.invoiceId,
        action: 'MATCH_APPROVED',
        details: { matchId: id, note } as any,
      },
    });

    return updated;
  }

  async reject(id: string, userId: string, note: string) {
    const match = await this.findOne(id);

    const updated = await this.prisma.matchResult.update({
      where: { id },
      data: {
        status: MatchStatus.REJECTED,
        approvedById: userId,
        approvalNote: note,
        approvedAt: new Date(),
      },
    });

    await this.prisma.invoice.update({
      where: { id: match.invoiceId },
      data: { status: InvoiceStatus.REJECTED },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        invoiceId: match.invoiceId,
        action: 'MATCH_REJECTED',
        details: { matchId: id, note } as any,
      },
    });

    return updated;
  }
}
