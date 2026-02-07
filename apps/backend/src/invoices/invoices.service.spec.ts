import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { PrismaService } from '../prisma/prisma.service';
import { OcrService } from '../ocr/ocr.service';
import { ExcelService } from '../excel/excel.service';

describe('InvoicesService', () => {
  let service: InvoicesService;

  const mockPrisma = {
    invoice: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      deleteMany: jest.fn(),
      updateMany: jest.fn(),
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

  const mockExcelService = {
    parseCsvInvoices: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OcrService, useValue: mockOcrService },
        { provide: ExcelService, useValue: mockExcelService },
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

    it('should exclude ARCHIVED invoices by default when no status filter is given', async () => {
      mockPrisma.invoice.findMany.mockResolvedValue([]);
      mockPrisma.invoice.count.mockResolvedValue(0);

      await service.findAll({ page: 1, limit: 10 });

      expect(mockPrisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: { not: 'ARCHIVED' },
          }),
        }),
      );
      expect(mockPrisma.invoice.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          status: { not: 'ARCHIVED' },
        }),
      });
    });

    it('should not add ARCHIVED exclusion when status filter is provided', async () => {
      mockPrisma.invoice.findMany.mockResolvedValue([]);
      mockPrisma.invoice.count.mockResolvedValue(0);

      await service.findAll({ status: 'UPLOADED' });

      expect(mockPrisma.invoice.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'UPLOADED',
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

  describe('uploadCsv', () => {
    const csvFile = {
      path: '/uploads/invoices.csv',
      originalname: 'invoices.csv',
      size: 2048,
      mimetype: 'text/csv',
    } as Express.Multer.File;

    it('should parse CSV and create invoices with EXTRACTED status and confidence 1.0', async () => {
      const parsedInvoices = [
        {
          invoiceNumber: 'INV-001',
          supplierName: 'Lieferant A',
          currency: 'EUR',
          netAmount: 100,
          vatAmount: 19,
          grossAmount: 119,
          vatRate: 19,
          poReference: 'PO-123',
          lineItems: [
            {
              position: 1,
              description: 'Widget',
              quantity: 10,
              unit: 'Stk',
              unitPrice: 10,
              totalPrice: 100,
              articleNumber: 'ART-001',
            },
          ],
        },
      ];

      const createdInvoice = {
        id: 'inv-csv-1',
        invoiceNumber: 'INV-001',
        supplierName: 'Lieferant A',
        status: 'EXTRACTED',
        confidence: 1.0,
        notes: 'PO-Referenz: PO-123',
        lineItems: [
          {
            id: 'li-csv-1',
            position: 1,
            description: 'Widget',
            quantity: 10,
            unit: 'Stk',
            unitPrice: 10,
            totalPrice: 100,
            articleNumber: 'ART-001',
          },
        ],
      };

      mockExcelService.parseCsvInvoices.mockResolvedValue(parsedInvoices);
      mockPrisma.invoice.create.mockResolvedValue(createdInvoice);

      const result = await service.uploadCsv(csvFile, 'user-1');

      expect(mockExcelService.parseCsvInvoices).toHaveBeenCalledWith('/uploads/invoices.csv');
      expect(mockPrisma.invoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          invoiceNumber: 'INV-001',
          supplierName: 'Lieferant A',
          currency: 'EUR',
          netAmount: 100,
          vatAmount: 19,
          grossAmount: 119,
          vatRate: 19,
          filePath: '/uploads/invoices.csv',
          fileName: 'invoices.csv',
          fileSize: 2048,
          mimeType: 'text/csv',
          uploadedById: 'user-1',
          status: 'EXTRACTED',
          confidence: 1.0,
          notes: 'PO-Referenz: PO-123',
          lineItems: {
            create: [
              {
                position: 1,
                description: 'Widget',
                quantity: 10,
                unit: 'Stk',
                unitPrice: 10,
                totalPrice: 100,
                articleNumber: 'ART-001',
              },
            ],
          },
        }),
        include: { lineItems: { orderBy: { position: 'asc' } } },
      });
      expect(result).toEqual({
        message: '1 Rechnungen importiert',
        data: [createdInvoice],
      });
    });

    it('should create multiple invoices from CSV', async () => {
      const parsedInvoices = [
        {
          invoiceNumber: 'INV-001',
          supplierName: 'Lieferant A',
          currency: 'EUR',
          netAmount: 100,
          vatAmount: 19,
          grossAmount: 119,
          vatRate: 19,
          poReference: null,
          lineItems: [],
        },
        {
          invoiceNumber: 'INV-002',
          supplierName: 'Lieferant B',
          currency: 'EUR',
          netAmount: 200,
          vatAmount: 38,
          grossAmount: 238,
          vatRate: 19,
          poReference: 'PO-456',
          lineItems: [],
        },
      ];

      mockExcelService.parseCsvInvoices.mockResolvedValue(parsedInvoices);
      mockPrisma.invoice.create
        .mockResolvedValueOnce({ id: 'inv-csv-1', invoiceNumber: 'INV-001', lineItems: [] })
        .mockResolvedValueOnce({ id: 'inv-csv-2', invoiceNumber: 'INV-002', lineItems: [] });

      const result = await service.uploadCsv(csvFile, 'user-1');

      expect(mockPrisma.invoice.create).toHaveBeenCalledTimes(2);
      expect(result.message).toBe('2 Rechnungen importiert');
      expect(result.data).toHaveLength(2);
    });

    it('should set notes to undefined when no PO reference', async () => {
      const parsedInvoices = [
        {
          invoiceNumber: 'INV-003',
          supplierName: 'Lieferant C',
          currency: 'EUR',
          netAmount: 50,
          vatAmount: 9.5,
          grossAmount: 59.5,
          vatRate: 19,
          poReference: null,
          lineItems: [],
        },
      ];

      mockExcelService.parseCsvInvoices.mockResolvedValue(parsedInvoices);
      mockPrisma.invoice.create.mockResolvedValue({ id: 'inv-csv-3', lineItems: [] });

      await service.uploadCsv(csvFile, 'user-1');

      expect(mockPrisma.invoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          notes: undefined,
        }),
        include: expect.any(Object),
      });
    });

    it('should set notes with PO reference when provided', async () => {
      const parsedInvoices = [
        {
          invoiceNumber: 'INV-004',
          supplierName: 'Lieferant D',
          currency: 'EUR',
          netAmount: 300,
          vatAmount: 57,
          grossAmount: 357,
          vatRate: 19,
          poReference: 'PO-789',
          lineItems: [],
        },
      ];

      mockExcelService.parseCsvInvoices.mockResolvedValue(parsedInvoices);
      mockPrisma.invoice.create.mockResolvedValue({ id: 'inv-csv-4', lineItems: [] });

      await service.uploadCsv(csvFile, 'user-1');

      expect(mockPrisma.invoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          notes: 'PO-Referenz: PO-789',
        }),
        include: expect.any(Object),
      });
    });

    it('should throw NotFoundException when CSV contains no invoices', async () => {
      mockExcelService.parseCsvInvoices.mockResolvedValue([]);

      await expect(service.uploadCsv(csvFile, 'user-1')).rejects.toThrow(NotFoundException);
      await expect(service.uploadCsv(csvFile, 'user-1')).rejects.toThrow(
        'Keine Rechnungen in der CSV-Datei gefunden',
      );
    });
  });

  describe('bulkDelete', () => {
    it('should delete line items and invoices by IDs', async () => {
      const ids = ['inv-1', 'inv-2', 'inv-3'];

      mockPrisma.invoiceLineItem.deleteMany.mockResolvedValue({ count: 5 });
      mockPrisma.invoice.deleteMany.mockResolvedValue({ count: 3 });

      const result = await service.bulkDelete(ids);

      expect(mockPrisma.invoiceLineItem.deleteMany).toHaveBeenCalledWith({
        where: { invoiceId: { in: ids } },
      });
      expect(mockPrisma.invoice.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
      });
      expect(result).toEqual({ message: '3 Rechnungen gelöscht' });
    });

    it('should delete line items before invoices', async () => {
      const ids = ['inv-1'];
      const callOrder: string[] = [];

      mockPrisma.invoiceLineItem.deleteMany.mockImplementation(async () => {
        callOrder.push('deleteLineItems');
        return { count: 2 };
      });
      mockPrisma.invoice.deleteMany.mockImplementation(async () => {
        callOrder.push('deleteInvoices');
        return { count: 1 };
      });

      await service.bulkDelete(ids);

      expect(callOrder).toEqual(['deleteLineItems', 'deleteInvoices']);
    });

    it('should return correct count when no invoices match', async () => {
      mockPrisma.invoiceLineItem.deleteMany.mockResolvedValue({ count: 0 });
      mockPrisma.invoice.deleteMany.mockResolvedValue({ count: 0 });

      const result = await service.bulkDelete(['non-existent']);

      expect(result).toEqual({ message: '0 Rechnungen gelöscht' });
    });
  });

  describe('bulkArchive', () => {
    it('should update invoices status to ARCHIVED', async () => {
      const ids = ['inv-1', 'inv-2'];

      mockPrisma.invoice.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.bulkArchive(ids);

      expect(mockPrisma.invoice.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ids } },
        data: { status: 'ARCHIVED' },
      });
      expect(result).toEqual({ message: '2 Rechnungen archiviert' });
    });

    it('should return correct count when some IDs do not exist', async () => {
      const ids = ['inv-1', 'non-existent'];

      mockPrisma.invoice.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.bulkArchive(ids);

      expect(result).toEqual({ message: '1 Rechnungen archiviert' });
    });

    it('should handle empty result', async () => {
      mockPrisma.invoice.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.bulkArchive(['non-existent']);

      expect(result).toEqual({ message: '0 Rechnungen archiviert' });
    });
  });
});
