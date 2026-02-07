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

  function createTestCsv(filename: string, content: string): string {
    const filePath = path.join(testDir, filename);
    fs.writeFileSync(filePath, content, 'utf-8');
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

  describe('parseCsv()', () => {
    it('should parse a valid CSV with semicolons and German columns', async () => {
      const csv = [
        'PO-Nummer;Lieferant;USt_ID;Bestelldatum;Liefertermin;Waehrung;Gesamtbetrag;Abteilung;Kostenstelle;Pos;Artikel-Nr;Beschreibung;Menge;Einheit;Preis_Netto',
        'PO-001;TechCorp GmbH;DE123;01.01.26;15.01.26;EUR;5000;IT;K-100;10;ART-001;Laptop;5;Stk;1000,00',
        'PO-001;TechCorp GmbH;DE123;01.01.26;15.01.26;EUR;5000;IT;K-100;20;ART-002;Maus;10;Stk;20,00',
      ].join('\n');

      const filePath = createTestCsv('valid-po.csv', csv);
      const result = await service.parseCsv(filePath);

      expect(result).toHaveLength(1);
      expect(result[0].poNumber).toBe('PO-001');
      expect(result[0].supplierName).toBe('TechCorp GmbH');
      expect(result[0].supplierVatId).toBe('DE123');
      expect(result[0].currency).toBe('EUR');
      expect(result[0].department).toBe('IT');
      expect(result[0].costCenter).toBe('K-100');
      expect(result[0].lineItems).toHaveLength(2);
      expect(result[0].lineItems[0].description).toBe('Laptop');
      expect(result[0].lineItems[0].articleNumber).toBe('ART-001');
      expect(result[0].lineItems[0].unit).toBe('Stk');
      expect(result[0].lineItems[0].position).toBe(10);
      expect(result[0].lineItems[1].description).toBe('Maus');
      expect(result[0].lineItems[1].position).toBe(20);
    });

    it('should handle German number format (450,00 -> 450)', async () => {
      const csv = [
        'PO-Nummer;Lieferant;Beschreibung;Menge;Einheit;Preis_Netto',
        'PO-010;Lieferant A;Schwerlastregal Typ B;2;Stk;450,00',
        'PO-010;Lieferant A;Montageset;1;Stk;1.250,50',
      ].join('\n');

      const filePath = createTestCsv('german-numbers.csv', csv);
      const result = await service.parseCsv(filePath);

      expect(result).toHaveLength(1);
      expect(result[0].lineItems[0].unitPrice).toBe(450);
      expect(result[0].lineItems[0].totalPrice).toBe(900); // 2 * 450
      expect(result[0].lineItems[1].unitPrice).toBe(1250.5);
      expect(result[0].lineItems[1].totalPrice).toBe(1250.5); // 1 * 1250.50
    });

    it('should group rows by PO number', async () => {
      const csv = [
        'PO-Nummer;Lieferant;Beschreibung;Menge;Einheit;Preis_Netto',
        'PO-100;Firma A;Artikel X;1;Stk;100,00',
        'PO-100;Firma A;Artikel Y;2;Stk;50,00',
        'PO-200;Firma B;Artikel Z;3;Stk;75,00',
        'PO-200;Firma B;Artikel W;1;Stk;200,00',
        'PO-300;Firma C;Artikel V;5;Stk;10,00',
      ].join('\n');

      const filePath = createTestCsv('grouped-po.csv', csv);
      const result = await service.parseCsv(filePath);

      expect(result).toHaveLength(3);

      expect(result[0].poNumber).toBe('PO-100');
      expect(result[0].supplierName).toBe('Firma A');
      expect(result[0].lineItems).toHaveLength(2);

      expect(result[1].poNumber).toBe('PO-200');
      expect(result[1].supplierName).toBe('Firma B');
      expect(result[1].lineItems).toHaveLength(2);

      expect(result[2].poNumber).toBe('PO-300');
      expect(result[2].supplierName).toBe('Firma C');
      expect(result[2].lineItems).toHaveLength(1);
    });

    it('should throw for CSV without PO number column', async () => {
      const csv = [
        'Lieferant;Beschreibung;Menge;Preis_Netto',
        'Firma A;Artikel X;1;100,00',
      ].join('\n');

      const filePath = createTestCsv('no-po-column.csv', csv);

      await expect(service.parseCsv(filePath)).rejects.toThrow(BadRequestException);
      await expect(service.parseCsv(filePath)).rejects.toThrow(
        'CSV-Datei enthält keine PO-Nummer-Spalte',
      );
    });
  });

  describe('parseCsvInvoices()', () => {
    it('should parse invoice CSV with line items grouped by invoice number', async () => {
      const csv = [
        'Rechnungs_ID;PO_Referenz;Lieferant;Pos;Artikel_Nr;Beschreibung;Menge;Einheit;Einzelpreis_Netto;Waehrung;Rabatt_Prozent;Steuersatz;Gesamt_Netto_Position;Zusatzkosten_Typ;Zusatzkosten_Betrag',
        'INV-001;PO-8821;TechCorp GmbH;10;SRB-99;Schwerlastregal Typ B;2;Stk;450,00;EUR;0;19;900,00;Logistik-Pauschale;45,00',
        'INV-001;PO-8821;TechCorp GmbH;20;GBE-12;Gabelstapler-Elektro 2t;1;Stk;12500,00;EUR;5;19;11875,00;None;0',
        'INV-002;PO-9932;SupplyHaus AG;10;BLT-07;Beamer LED 4K;3;Stk;800,00;EUR;0;19;2400,00;None;0',
      ].join('\n');

      const filePath = createTestCsv('invoices-grouped.csv', csv);
      const result = await service.parseCsvInvoices(filePath);

      expect(result).toHaveLength(2);

      // INV-001
      expect(result[0].invoiceNumber).toBe('INV-001');
      expect(result[0].poReference).toBe('PO-8821');
      expect(result[0].supplierName).toBe('TechCorp GmbH');
      expect(result[0].currency).toBe('EUR');
      expect(result[0].lineItems).toHaveLength(2);
      expect(result[0].lineItems[0].position).toBe(10);
      expect(result[0].lineItems[0].articleNumber).toBe('SRB-99');
      expect(result[0].lineItems[0].description).toBe('Schwerlastregal Typ B');
      expect(result[0].lineItems[1].position).toBe(20);
      expect(result[0].lineItems[1].articleNumber).toBe('GBE-12');
      expect(result[0].lineItems[1].description).toBe('Gabelstapler-Elektro 2t');

      // INV-002
      expect(result[1].invoiceNumber).toBe('INV-002');
      expect(result[1].poReference).toBe('PO-9932');
      expect(result[1].supplierName).toBe('SupplyHaus AG');
      expect(result[1].lineItems).toHaveLength(1);
    });

    it('should calculate net amount, VAT, gross totals', async () => {
      const csv = [
        'Rechnungs_ID;Lieferant;Pos;Beschreibung;Menge;Einzelpreis_Netto;Steuersatz;Gesamt_Netto_Position;Zusatzkosten_Typ;Zusatzkosten_Betrag',
        'INV-010;TestFirma;10;Produkt A;2;100,00;19;200,00;None;0',
        'INV-010;TestFirma;20;Produkt B;1;300,00;19;300,00;None;0',
      ].join('\n');

      const filePath = createTestCsv('invoices-totals.csv', csv);
      const result = await service.parseCsvInvoices(filePath);

      expect(result).toHaveLength(1);
      const inv = result[0];

      // netAmount = sum of totalPrice of line items = 200 + 300 = 500
      expect(inv.netAmount).toBe(500);
      // vatAmount = Math.round(netAmount * vatRate) / 100 = Math.round(500 * 19) / 100 = 95
      expect(inv.vatAmount).toBe(95);
      // grossAmount = netAmount + vatAmount = 500 + 95 = 595
      expect(inv.grossAmount).toBe(595);
    });

    it('should handle PO reference column', async () => {
      const csv = [
        'Rechnungs_ID;PO_Referenz;Lieferant;Beschreibung;Menge;Einzelpreis_Netto;Gesamt_Netto_Position',
        'INV-020;PO-5544;Partner GmbH;Dienstleistung;1;5000,00;5000,00',
      ].join('\n');

      const filePath = createTestCsv('invoices-po-ref.csv', csv);
      const result = await service.parseCsvInvoices(filePath);

      expect(result).toHaveLength(1);
      expect(result[0].invoiceNumber).toBe('INV-020');
      expect(result[0].poReference).toBe('PO-5544');
      expect(result[0].supplierName).toBe('Partner GmbH');
    });

    it('should handle additional costs (Zusatzkosten)', async () => {
      const csv = [
        'Rechnungs_ID;Lieferant;Pos;Beschreibung;Menge;Einzelpreis_Netto;Steuersatz;Gesamt_Netto_Position;Zusatzkosten_Typ;Zusatzkosten_Betrag',
        'INV-030;LogistikPro;10;Schwertransport;1;2000,00;19;2000,00;Versicherung;150,00',
        'INV-030;LogistikPro;20;Verpackung;1;500,00;19;500,00;Expressaufschlag;75,00',
      ].join('\n');

      const filePath = createTestCsv('invoices-zusatzkosten.csv', csv);
      const result = await service.parseCsvInvoices(filePath);

      expect(result).toHaveLength(1);
      const inv = result[0];

      // Line item additional costs
      expect(inv.lineItems[0].additionalCostType).toBe('Versicherung');
      expect(inv.lineItems[0].additionalCostAmount).toBe(150);
      expect(inv.lineItems[1].additionalCostType).toBe('Expressaufschlag');
      expect(inv.lineItems[1].additionalCostAmount).toBe(75);

      // netAmount = sum of line totalPrice + additional costs = (2000 + 500) + (150 + 75) = 2725
      expect(inv.netAmount).toBe(2725);
      // vatAmount = Math.round(2725 * 19) / 100 = Math.round(51775) / 100 = 517.75
      expect(inv.vatAmount).toBe(517.75);
      // grossAmount = 2725 + 517.75 = 3242.75
      expect(inv.grossAmount).toBe(3242.75);
    });

    it('should throw for empty CSV', async () => {
      const csv = 'Rechnungs_ID;Lieferant;Beschreibung\n';

      const filePath = createTestCsv('invoices-empty.csv', csv);

      await expect(service.parseCsvInvoices(filePath)).rejects.toThrow(BadRequestException);
      await expect(service.parseCsvInvoices(filePath)).rejects.toThrow(
        'CSV-Datei enthält keine Daten',
      );
    });

    it('should throw for CSV without invoice number column', async () => {
      const csv = [
        'Lieferant;Beschreibung;Menge;Einzelpreis_Netto',
        'TestFirma;Artikel;1;100,00',
      ].join('\n');

      const filePath = createTestCsv('invoices-no-inv-column.csv', csv);

      await expect(service.parseCsvInvoices(filePath)).rejects.toThrow(BadRequestException);
      await expect(service.parseCsvInvoices(filePath)).rejects.toThrow(
        'CSV-Datei enthält keine Rechnungsnummer-Spalte',
      );
    });
  });
});
