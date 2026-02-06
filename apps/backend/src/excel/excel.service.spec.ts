import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ExcelService } from './excel.service';
import * as ExcelJS from 'exceljs';
import * as path from 'path';
import * as fs from 'fs';

describe('ExcelService', () => {
  let service: ExcelService;
  const testDir = path.join(__dirname, '../../test-fixtures');

  beforeAll(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ExcelService],
    }).compile();

    service = module.get<ExcelService>(ExcelService);
  });

  async function createTestExcel(
    filename: string,
    headers: string[],
    rows: any[][],
  ): Promise<string> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Purchase Orders');
    sheet.addRow(headers);
    for (const row of rows) {
      sheet.addRow(row);
    }
    const filePath = path.join(testDir, filename);
    await workbook.xlsx.writeFile(filePath);
    return filePath;
  }

  afterAll(() => {
    // Clean up test files
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('should parse a valid Excel file with purchase orders', async () => {
    const filePath = await createTestExcel(
      'valid-po.xlsx',
      ['po_number', 'supplier_name', 'supplier_vat_id', 'description', 'quantity', 'unit_price', 'total_price', 'article_number'],
      [
        ['PO-001', 'TechCorp GmbH', 'DE123456789', 'Laptop', 5, 1000, 5000, 'ART-001'],
        ['PO-001', 'TechCorp GmbH', 'DE123456789', 'Maus', 5, 20, 100, 'ART-002'],
        ['PO-002', 'SupplyHaus AG', 'DE987654321', 'Toner', 10, 30, 300, 'ART-003'],
      ],
    );

    const result = await service.parseExcel(filePath);

    expect(result).toHaveLength(2);

    expect(result[0].poNumber).toBe('PO-001');
    expect(result[0].supplierName).toBe('TechCorp GmbH');
    expect(result[0].lineItems).toHaveLength(2);
    expect(result[0].lineItems[0].description).toBe('Laptop');
    expect(result[0].lineItems[1].description).toBe('Maus');

    expect(result[1].poNumber).toBe('PO-002');
    expect(result[1].lineItems).toHaveLength(1);
  });

  it('should handle German column headers', async () => {
    const filePath = await createTestExcel(
      'german-headers.xlsx',
      ['bestellnummer', 'lieferant', 'ust_id', 'beschreibung', 'menge', 'einzelpreis', 'gesamtpreis'],
      [
        ['PO-100', 'Müller GmbH', 'DE111222333', 'Drucker', 2, 250, 500],
      ],
    );

    const result = await service.parseExcel(filePath);

    expect(result).toHaveLength(1);
    expect(result[0].poNumber).toBe('PO-100');
    expect(result[0].supplierName).toBe('Müller GmbH');
    expect(result[0].lineItems[0].description).toBe('Drucker');
  });

  it('should calculate total amount from line items if not set', async () => {
    const filePath = await createTestExcel(
      'no-total.xlsx',
      ['po_number', 'supplier_name', 'description', 'quantity', 'unit_price', 'total_price'],
      [
        ['PO-200', 'Test Corp', 'Item A', 2, 100, 200],
        ['PO-200', 'Test Corp', 'Item B', 3, 50, 150],
      ],
    );

    const result = await service.parseExcel(filePath);

    expect(result[0].totalAmount).toBe(350); // 200 + 150
  });

  it('should skip rows without PO number', async () => {
    const filePath = await createTestExcel(
      'missing-po.xlsx',
      ['po_number', 'supplier_name', 'description', 'quantity', 'unit_price', 'total_price'],
      [
        ['PO-300', 'Valid Corp', 'Item', 1, 100, 100],
        ['', 'No PO Corp', 'Item', 1, 50, 50],
        [null, 'Also No PO', 'Item', 1, 30, 30],
      ],
    );

    const result = await service.parseExcel(filePath);

    expect(result).toHaveLength(1);
    expect(result[0].poNumber).toBe('PO-300');
  });

  it('should throw for empty worksheet', async () => {
    const workbook = new ExcelJS.Workbook();
    const filePath = path.join(testDir, 'empty.xlsx');
    await workbook.xlsx.writeFile(filePath);

    await expect(service.parseExcel(filePath)).rejects.toThrow(BadRequestException);
  });
});
