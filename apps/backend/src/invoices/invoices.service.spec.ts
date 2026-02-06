import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { PrismaService } from '../prisma/prisma.service';
import { OcrService } from '../ocr/ocr.service';

describe('InvoicesService', () => {
  let service: InvoicesService;

  const mockPrisma = {
    invoice: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    invoiceLineItem: {
      deleteMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const mockOcrService = {
    queueExtraction: jest.fn().mockResolvedValue('job-1'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OcrService, useValue: mockOcrService },
      ],
    }).compile();

    service = module.get<InvoicesService>(InvoicesService);
    jest.clearAllMocks();
  });

  describe('upload', () => {
    it('should create invoice and queue OCR', async () => {
      const file = {
        path: '/uploads/test.pdf',
        originalname: 'invoice.pdf',
        size: 1024,
        mimetype: 'application/pdf',
      } as Express.Multer.File;

      mockPrisma.invoice.create.mockResolvedValue({
        id: 'inv-1',
        status: 'UPLOADED',
      });

      const result = await service.upload(file, 'user-1');

      expect(mockPrisma.invoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          filePath: '/uploads/test.pdf',
          fileName: 'invoice.pdf',
          uploadedById: 'user-1',
          status: 'UPLOADED',
        }),
      });
      expect(mockOcrService.queueExtraction).toHaveBeenCalledWith('inv-1', '/uploads/test.pdf');
    });
  });

  describe('findAll', () => {
    it('should return paginated invoices', async () => {
      mockPrisma.invoice.findMany.mockResolvedValue([]);
      mockPrisma.invoice.count.mockResolvedValue(0);

      const result = await service.findAll({ page: 1, limit: 10 });

      expect(result).toEqual({
        data: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      });
    });

    it('should filter by status', async () => {
      mockPrisma.invoice.findMany.mockResolvedValue([]);
      mockPrisma.invoice.count.mockResolvedValue(0);

      await service.findAll({ status: 'EXTRACTED' });

      expect(mockPrisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: 'EXTRACTED' }),
        }),
      );
    });

    it('should filter by supplier (case insensitive)', async () => {
      mockPrisma.invoice.findMany.mockResolvedValue([]);
      mockPrisma.invoice.count.mockResolvedValue(0);

      await service.findAll({ supplier: 'tech' });

      expect(mockPrisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            supplierName: { contains: 'tech', mode: 'insensitive' },
          }),
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return invoice with line items', async () => {
      const invoice = {
        id: 'inv-1',
        lineItems: [{ id: 'li-1', position: 1 }],
      };
      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);

      const result = await service.findOne('inv-1');

      expect(result).toEqual(invoice);
    });

    it('should throw NotFoundException', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue(null);

      await expect(service.findOne('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update invoice and create audit log', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue({
        id: 'inv-1',
        supplierName: 'Old Name',
        lineItems: [],
        uploadedBy: { id: 'u1', firstName: 'Test', lastName: 'User' },
      });
      mockPrisma.invoice.update.mockResolvedValue({
        id: 'inv-1',
        supplierName: 'New Name',
        lineItems: [],
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      await service.update('inv-1', { supplierName: 'New Name' }, 'user-1');

      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'INVOICE_UPDATED',
          oldValue: expect.objectContaining({ supplierName: 'Old Name' }),
          newValue: expect.objectContaining({ supplierName: 'New Name' }),
        }),
      });
    });
  });

  describe('reExtract', () => {
    it('should reset invoice and queue new extraction', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue({
        id: 'inv-1',
        filePath: '/uploads/test.pdf',
        lineItems: [],
        uploadedBy: { id: 'u1', firstName: 'Test', lastName: 'User' },
      });
      mockPrisma.invoiceLineItem.deleteMany.mockResolvedValue({});
      mockPrisma.invoice.update.mockResolvedValue({});

      const result = await service.reExtract('inv-1');

      expect(mockPrisma.invoiceLineItem.deleteMany).toHaveBeenCalledWith({
        where: { invoiceId: 'inv-1' },
      });
      expect(mockPrisma.invoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: 'UPLOADED' }),
        }),
      );
      expect(mockOcrService.queueExtraction).toHaveBeenCalledWith('inv-1', '/uploads/test.pdf');
    });
  });
});
