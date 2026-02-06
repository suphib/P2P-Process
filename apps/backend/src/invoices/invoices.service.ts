import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OcrService } from '../ocr/ocr.service';
import { InvoiceStatus, Prisma } from '@prisma/client';

@Injectable()
export class InvoicesService {
  constructor(
    private prisma: PrismaService,
    private ocrService: OcrService,
  ) {}

  async upload(file: Express.Multer.File, userId: string) {
    const invoice = await this.prisma.invoice.create({
      data: {
        filePath: file.path,
        fileName: file.originalname,
        fileSize: file.size,
        mimeType: file.mimetype,
        uploadedById: userId,
        status: InvoiceStatus.UPLOADED,
      },
    });

    // Queue OCR extraction
    await this.ocrService.queueExtraction(invoice.id, file.path);

    return invoice;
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

    const where: Prisma.InvoiceWhereInput = {};
    if (query.status) {
      where.status = query.status as InvoiceStatus;
    }
    if (query.supplier) {
      where.supplierName = { contains: query.supplier, mode: 'insensitive' };
    }

    const sortField = (query.sortBy || 'createdAt') as keyof Prisma.InvoiceOrderByWithRelationInput;
    const orderBy = { [sortField]: query.sortOrder || 'desc' } as Prisma.InvoiceOrderByWithRelationInput;

    const [data, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { lineItems: true, uploadedBy: { select: { id: true, firstName: true, lastName: true } } },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.invoice.count({ where }),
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
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        lineItems: { orderBy: { position: 'asc' } },
        uploadedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });

    if (!invoice) {
      throw new NotFoundException('Rechnung nicht gefunden');
    }

    return invoice;
  }

  async update(id: string, data: Prisma.InvoiceUpdateInput, userId: string) {
    const existing = await this.findOne(id);

    // Build old/new values for audit
    const oldValue: Record<string, unknown> = {};
    const newValue: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      if ((existing as any)[key] !== value) {
        oldValue[key] = (existing as any)[key];
        newValue[key] = value;
      }
    }

    const updated = await this.prisma.invoice.update({
      where: { id },
      data,
      include: { lineItems: { orderBy: { position: 'asc' } } },
    });

    // Create audit log
    if (Object.keys(newValue).length > 0) {
      await this.prisma.auditLog.create({
        data: {
          userId,
          invoiceId: id,
          action: 'INVOICE_UPDATED',
          oldValue: oldValue as any,
          newValue: newValue as any,
        },
      });
    }

    return updated;
  }

  async reExtract(id: string) {
    const invoice = await this.findOne(id);

    // Delete existing line items
    await this.prisma.invoiceLineItem.deleteMany({
      where: { invoiceId: id },
    });

    // Reset status and queue new extraction
    await this.prisma.invoice.update({
      where: { id },
      data: {
        status: InvoiceStatus.UPLOADED,
        rawExtractionJson: Prisma.JsonNull,
        confidence: null,
      },
    });

    await this.ocrService.queueExtraction(id, invoice.filePath);

    return { message: 'Re-extraction gestartet' };
  }
}
