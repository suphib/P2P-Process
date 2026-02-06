import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { PrismaService } from '../prisma/prisma.service';

describe('MatchingService', () => {
  let service: MatchingService;
  let prisma: any;

  const mockPrisma = {
    invoice: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    purchaseOrder: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    matchResult: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  const createInvoice = (overrides: any = {}) => ({
    id: 'inv-1',
    invoiceNumber: 'RE-2024-001',
    supplierName: 'TechCorp GmbH',
    supplierVatId: 'DE123456789',
    currency: 'EUR',
    netAmount: 1000,
    vatAmount: 190,
    grossAmount: 1190,
    vatRate: 19,
    status: 'EXTRACTED',
    lineItems: [
      {
        id: 'li-1',
        position: 1,
        description: 'Laptop Dell XPS 15',
        quantity: 2,
        unit: 'Stk',
        unitPrice: 500,
        totalPrice: 1000,
        articleNumber: 'ART-001',
      },
    ],
    ...overrides,
  });

  const createPO = (overrides: any = {}) => ({
    id: 'po-1',
    poNumber: 'PO-2024-001',
    supplierName: 'TechCorp GmbH',
    supplierVatId: 'DE123456789',
    currency: 'EUR',
    totalAmount: 1190,
    status: 'ACTIVE',
    lineItems: [
      {
        id: 'poli-1',
        position: 1,
        description: 'Laptop Dell XPS 15',
        quantity: 2,
        unit: 'Stk',
        unitPrice: 500,
        totalPrice: 1000,
        articleNumber: 'ART-001',
      },
    ],
    ...overrides,
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchingService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<MatchingService>(MatchingService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  describe('runMatch', () => {
    it('should throw NotFoundException for non-existent invoice', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue(null);

      await expect(service.runMatch('non-existent')).rejects.toThrow(NotFoundException);
    });

    it('should throw error for invoice without supplier name', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue(
        createInvoice({ supplierName: null }),
      );

      await expect(service.runMatch('inv-1')).rejects.toThrow(
        'Rechnung hat keinen Lieferantennamen',
      );
    });

    it('should return no match when no candidates found', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValue(createInvoice());
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([]);
      mockPrisma.$queryRaw.mockResolvedValue([]);

      const result = await service.runMatch('inv-1');

      expect(result).toEqual(
        expect.objectContaining({ candidates: 0 }),
      );
    });

    it('should auto-approve perfect match (score >= 95%)', async () => {
      const invoice = createInvoice();
      const po = createPO();

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      // Exact VAT match
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockResolvedValue({
        id: 'match-1',
        status: 'AUTO_APPROVED',
        overallScore: 100,
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      const result = await service.runMatch('inv-1');

      expect(mockPrisma.matchResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            status: 'AUTO_APPROVED',
          }),
        }),
      );
    });

    it('should set NEEDS_REVIEW for price deviation within 2-5%', async () => {
      const invoice = createInvoice({ grossAmount: 1250 }); // ~5% over
      const po = createPO({ totalAmount: 1190 });

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      const result = await service.runMatch('inv-1');

      expect(mockPrisma.matchResult.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            toleranceExceeded: true,
          }),
        }),
      );
    });

    it('should match via fuzzy supplier name when no VAT ID', async () => {
      const invoice = createInvoice({ supplierVatId: null, supplierName: 'Tech Corp' });
      const po = createPO({ supplierVatId: null, supplierName: 'TechCorp GmbH' });

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      // No VAT match
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([]);
      // Fuzzy match returns candidate
      mockPrisma.$queryRaw.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      const result = await service.runMatch('inv-1');

      expect(mockPrisma.$queryRaw).toHaveBeenCalled();
      expect(mockPrisma.matchResult.upsert).toHaveBeenCalled();
    });

    it('should use exact VAT ID match (100% supplier score)', async () => {
      const invoice = createInvoice();
      const po = createPO();

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        expect(args.create.supplierMatch).toBe(100);
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      await service.runMatch('inv-1');
    });

    it('should detect quantity deviation', async () => {
      const invoice = createInvoice({
        lineItems: [{
          id: 'li-1',
          position: 1,
          description: 'Laptop Dell XPS 15',
          quantity: 5, // Different from PO
          unit: 'Stk',
          unitPrice: 500,
          totalPrice: 2500,
          articleNumber: 'ART-001',
        }],
      });
      const po = createPO();

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        expect(args.create.quantityDifference).toBe(3); // 5 - 2 = 3
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      await service.runMatch('inv-1');
    });

    it('should select best match from multiple candidates', async () => {
      const invoice = createInvoice();
      const po1 = createPO({ id: 'po-1', totalAmount: 1190 }); // perfect match
      const po2 = createPO({ id: 'po-2', totalAmount: 5000, supplierName: 'TechCorp GmbH' }); // bad price

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([
        { id: 'po-1', supplierName: 'TechCorp GmbH' },
        { id: 'po-2', supplierName: 'TechCorp GmbH' },
      ]);
      mockPrisma.purchaseOrder.findUnique
        .mockResolvedValueOnce(po1)
        .mockResolvedValueOnce(po2);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        // Should pick po-1 (better price match)
        expect(args.create.purchaseOrderId).toBe('po-1');
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      await service.runMatch('inv-1');
    });

    it('should match line items by article number', async () => {
      const invoice = createInvoice();
      const po = createPO();

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        const lineItemMatches = args.create.lineItemMatches;
        expect(lineItemMatches).toHaveLength(1);
        expect(lineItemMatches[0].invoiceItemId).toBe('li-1');
        expect(lineItemMatches[0].poItemId).toBe('poli-1');
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      await service.runMatch('inv-1');
    });

    it('should detect tax mismatch', async () => {
      const invoice = createInvoice({
        netAmount: 1000,
        vatAmount: 200, // Wrong: should be 190 for 19%
        grossAmount: 1190, // Doesn't add up: 1000 + 200 ≠ 1190
      });
      const po = createPO();

      mockPrisma.invoice.findUnique.mockResolvedValue(invoice);
      mockPrisma.purchaseOrder.findMany.mockResolvedValue([{ id: po.id, supplierName: po.supplierName }]);
      mockPrisma.purchaseOrder.findUnique.mockResolvedValue(po);
      mockPrisma.matchResult.upsert.mockImplementation(async (args: any) => {
        expect(args.create.taxMismatch).toBe(true);
        return { id: 'match-1', ...args.create };
      });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});

      await service.runMatch('inv-1');
    });
  });

  describe('approve', () => {
    it('should approve a match and update statuses', async () => {
      const match = {
        id: 'match-1',
        invoiceId: 'inv-1',
        purchaseOrderId: 'po-1',
        invoice: { lineItems: [] },
        purchaseOrder: { lineItems: [] },
        approvedBy: null,
      };

      mockPrisma.matchResult.findUnique.mockResolvedValue(match);
      mockPrisma.matchResult.update.mockResolvedValue({ ...match, status: 'APPROVED' });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.purchaseOrder.update.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.approve('match-1', 'user-1', 'Looks good');

      expect(mockPrisma.matchResult.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'APPROVED',
            approvedById: 'user-1',
            approvalNote: 'Looks good',
          }),
        }),
      );

      expect(mockPrisma.invoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: 'APPROVED' },
        }),
      );

      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    it('should reject a match with mandatory note', async () => {
      const match = {
        id: 'match-1',
        invoiceId: 'inv-1',
        purchaseOrderId: 'po-1',
        invoice: { lineItems: [] },
        purchaseOrder: { lineItems: [] },
        approvedBy: null,
      };

      mockPrisma.matchResult.findUnique.mockResolvedValue(match);
      mockPrisma.matchResult.update.mockResolvedValue({ ...match, status: 'REJECTED' });
      mockPrisma.invoice.update.mockResolvedValue({});
      mockPrisma.auditLog.create.mockResolvedValue({});

      const result = await service.reject('match-1', 'user-1', 'Preisabweichung zu groß');

      expect(mockPrisma.matchResult.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'REJECTED',
            approvalNote: 'Preisabweichung zu groß',
          }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should return paginated results', async () => {
      mockPrisma.matchResult.findMany.mockResolvedValue([]);
      mockPrisma.matchResult.count.mockResolvedValue(0);

      const result = await service.findAll({ page: 1, limit: 20 });

      expect(result).toEqual({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
    });

    it('should filter by status', async () => {
      mockPrisma.matchResult.findMany.mockResolvedValue([]);
      mockPrisma.matchResult.count.mockResolvedValue(0);

      await service.findAll({ status: 'NEEDS_REVIEW' });

      expect(mockPrisma.matchResult.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: 'NEEDS_REVIEW' },
        }),
      );
    });
  });
});
