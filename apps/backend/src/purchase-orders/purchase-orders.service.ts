import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ExcelService } from '../excel/excel.service';
import { PurchaseOrderStatus, Prisma } from '@prisma/client';

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private prisma: PrismaService,
    private excelService: ExcelService,
  ) {}

  async uploadExcel(file: Express.Multer.File) {
    const isCsv = file.originalname.toLowerCase().endsWith('.csv') ||
      file.mimetype === 'text/csv';
    const parsed = isCsv
      ? await this.excelService.parseCsv(file.path)
      : await this.excelService.parseExcel(file.path);
    const results: { created: number; skipped: number; errors: string[] } = {
      created: 0,
      skipped: 0,
      errors: [],
    };

    for (const po of parsed) {
      try {
        const existing = await this.prisma.purchaseOrder.findUnique({
          where: { poNumber: po.poNumber },
        });

        if (existing) {
          results.skipped++;
          results.errors.push(`PO ${po.poNumber} existiert bereits`);
          continue;
        }

        const parseDate = (d?: string) => {
          if (!d) return null;
          // Handle DD.MM.YY or DD.MM.YYYY
          const m = d.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
          if (m) {
            const year = m[3].length === 2 ? 2000 + parseInt(m[3]) : parseInt(m[3]);
            return new Date(year, parseInt(m[2]) - 1, parseInt(m[1]));
          }
          return new Date(d);
        };

        await this.prisma.purchaseOrder.create({
          data: {
            poNumber: po.poNumber,
            supplierName: po.supplierName,
            supplierVatId: po.supplierVatId,
            orderDate: parseDate(po.orderDate),
            expectedDate: parseDate(po.expectedDate),
            currency: po.currency,
            totalAmount: po.totalAmount,
            department: po.department,
            costCenter: po.costCenter,
            costCarrier: po.costCarrier,
            budgetCode: po.budgetCode,
            budgetYear: po.budgetYear,
            incoterms: po.incoterms,
            freightRule: po.freightRule,
            paymentTerms: po.paymentTerms,
            discountDays: po.discountDays,
            discountPct: po.discountPct,
            contactPerson: po.contactPerson,
            frameworkContract: po.frameworkContract,
            approvedBy: po.approvedBy,
            advancePayment: po.advancePayment,
            sourceFile: file.originalname,
            lineItems: {
              create: po.lineItems.map((item) => ({
                position: item.position,
                description: item.description,
                quantity: item.quantity,
                unit: item.unit,
                unitPrice: item.unitPrice,
                totalPrice: item.totalPrice,
                articleNumber: item.articleNumber,
                vatRate: item.vatRate,
                discountPct: item.discountPct,
                warehouse: item.warehouse,
                customsTariff: item.customsTariff,
                countryOfOrigin: item.countryOfOrigin,
                hazardous: item.hazardous,
                warrantyMonths: item.warrantyMonths,
                glAccount: item.glAccount,
                packagingAllowed: item.packagingAllowed,
              })),
            },
          },
        });

        results.created++;
      } catch (error) {
        results.errors.push(`Fehler bei PO ${po.poNumber}: ${error}`);
      }
    }

    return results;
  }

  async findAll(query: {
    page?: number;
    limit?: number;
    status?: string;
    supplier?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PurchaseOrderWhereInput = {};
    if (query.status) {
      where.status = query.status as PurchaseOrderStatus;
    } else {
      // Hide archived by default
      where.status = { not: PurchaseOrderStatus.ARCHIVED };
    }
    if (query.supplier) {
      where.supplierName = { contains: query.supplier, mode: 'insensitive' };
    }

    const sortField = (query.sortBy || 'createdAt') as keyof Prisma.PurchaseOrderOrderByWithRelationInput;
    const orderBy = { [sortField]: query.sortOrder || 'desc' } as Prisma.PurchaseOrderOrderByWithRelationInput;

    const [data, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        include: { lineItems: true },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.purchaseOrder.count({ where }),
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
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { lineItems: { orderBy: { position: 'asc' } } },
    });

    if (!po) {
      throw new NotFoundException('Bestellung nicht gefunden');
    }

    return po;
  }

  async bulkDelete(ids: string[]) {
    const result = await this.prisma.purchaseOrder.deleteMany({
      where: { id: { in: ids } },
    });
    return { deleted: result.count };
  }

  async bulkArchive(ids: string[]) {
    const result = await this.prisma.purchaseOrder.updateMany({
      where: { id: { in: ids } },
      data: { status: PurchaseOrderStatus.ARCHIVED },
    });
    return { archived: result.count };
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.purchaseOrder.delete({ where: { id } });
    return { message: 'Bestellung gelöscht' };
  }
}
