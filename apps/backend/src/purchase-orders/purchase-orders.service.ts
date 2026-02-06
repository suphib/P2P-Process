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
    const parsed = await this.excelService.parseExcel(file.path);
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

        await this.prisma.purchaseOrder.create({
          data: {
            poNumber: po.poNumber,
            supplierName: po.supplierName,
            supplierVatId: po.supplierVatId,
            orderDate: po.orderDate ? new Date(po.orderDate) : null,
            expectedDate: po.expectedDate ? new Date(po.expectedDate) : null,
            currency: po.currency,
            totalAmount: po.totalAmount,
            department: po.department,
            costCenter: po.costCenter,
            budgetCode: po.budgetCode,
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

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.purchaseOrder.delete({ where: { id } });
    return { message: 'Bestellung gelöscht' };
  }
}
