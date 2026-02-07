import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { readFileSync } from 'fs';

export interface ParsedPurchaseOrder {
  poNumber: string;
  supplierName: string;
  supplierVatId?: string;
  orderDate?: string;
  expectedDate?: string;
  currency: string;
  totalAmount: number;
  department?: string;
  costCenter?: string;
  costCarrier?: string;
  budgetCode?: string;
  budgetYear?: number;
  incoterms?: string;
  freightRule?: string;
  paymentTerms?: string;
  discountDays?: number;
  discountPct?: number;
  contactPerson?: string;
  frameworkContract?: string;
  approvedBy?: string;
  advancePayment?: boolean;
  lineItems: ParsedLineItem[];
}

export interface ParsedLineItem {
  position: number;
  description: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  totalPrice: number;
  articleNumber?: string;
  vatRate?: string;
  discountPct?: string;
  warehouse?: string;
  customsTariff?: string;
  countryOfOrigin?: string;
  hazardous?: boolean;
  warrantyMonths?: number;
  glAccount?: string;
  packagingAllowed?: boolean;
}

export interface ParsedInvoice {
  invoiceNumber: string;
  poReference?: string;
  supplierName: string;
  currency: string;
  vatRate?: number;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  lineItems: ParsedInvoiceLineItem[];
}

export interface ParsedInvoiceLineItem {
  position: number;
  description: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  totalPrice: number;
  articleNumber?: string;
  discountPct?: number;
  vatRate?: number;
  additionalCostType?: string;
  additionalCostAmount?: number;
}

@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name);

  async parseExcel(filePath: string): Promise<ParsedPurchaseOrder[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new BadRequestException('Excel-Datei enthält keine Arbeitsblätter');
    }

    const headers = this.getHeaders(worksheet);
    const orders = new Map<string, ParsedPurchaseOrder>();

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // Skip header

      const getValue = (col: string) => {
        const idx = headers.indexOf(col.toLowerCase());
        if (idx === -1) return undefined;
        const cell = row.getCell(idx + 1);
        return cell.value?.toString()?.trim() || undefined;
      };

      const getNumber = (col: string) => {
        const val = getValue(col);
        if (!val) return 0;
        return parseFloat(val.replace(/\./g, '').replace(',', '.')) || 0;
      };

      const poNumber = getValue('po_number') || getValue('bestellnummer') || getValue('po number');
      if (!poNumber) return;

      if (!orders.has(poNumber)) {
        orders.set(poNumber, {
          poNumber,
          supplierName: getValue('supplier_name') || getValue('lieferant') || getValue('supplier') || 'Unbekannt',
          supplierVatId: getValue('supplier_vat_id') || getValue('ust_id') || getValue('vat_id'),
          orderDate: getValue('order_date') || getValue('bestelldatum'),
          expectedDate: getValue('expected_date') || getValue('lieferdatum'),
          currency: getValue('currency') || getValue('währung') || 'EUR',
          totalAmount: getNumber('total_amount') || getNumber('gesamtbetrag'),
          department: getValue('department') || getValue('abteilung'),
          costCenter: getValue('cost_center') || getValue('kostenstelle'),
          budgetCode: getValue('budget_code') || getValue('budgetcode'),
          lineItems: [],
        });
      }

      const order = orders.get(poNumber)!;
      const lineItem: ParsedLineItem = {
        position: order.lineItems.length + 1,
        description: getValue('description') || getValue('beschreibung') || getValue('item') || '',
        quantity: getNumber('quantity') || getNumber('menge') || 1,
        unit: getValue('unit') || getValue('einheit'),
        unitPrice: getNumber('unit_price') || getNumber('einzelpreis') || getNumber('preis'),
        totalPrice: getNumber('total_price') || getNumber('gesamtpreis') || getNumber('gesamt'),
        articleNumber: getValue('article_number') || getValue('artikelnummer') || getValue('article'),
      };

      if (lineItem.description) {
        order.lineItems.push(lineItem);
      }
    });

    // Calculate total amounts if not set
    for (const order of orders.values()) {
      if (!order.totalAmount && order.lineItems.length > 0) {
        order.totalAmount = order.lineItems.reduce((sum, item) => sum + item.totalPrice, 0);
      }
    }

    this.logger.log(`Parsed ${orders.size} purchase orders from Excel`);
    return Array.from(orders.values());
  }

  async parseCsv(filePath: string): Promise<ParsedPurchaseOrder[]> {
    let raw = readFileSync(filePath, 'utf-8');

    // Strip RTF wrapper if present (macOS TextEdit saves .csv as RTF)
    if (raw.startsWith('{\\rtf')) {
      raw = raw
        .replace(/\{\\rtf[^}]*\}/g, '')
        .replace(/\{[^{}]*\}/g, '')
        .replace(/\\[a-z]+\d*\s?/g, '')
        .replace(/\\\n/g, '\n')
        .replace(/\{|\}/g, '');
      // Find the actual CSV header line
      const headerMatch = raw.match(/(PO[-_]Nummer|po_number|bestellnummer).*/i);
      if (headerMatch) {
        raw = raw.substring(raw.indexOf(headerMatch[0]));
      }
    }

    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      throw new BadRequestException('CSV-Datei enthält keine Daten');
    }

    // Detect delimiter: semicolon or comma
    const delimiter = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.toLowerCase().trim());

    const colIndex = (names: string[]) => {
      for (const n of names) {
        const idx = headers.indexOf(n.toLowerCase());
        if (idx !== -1) return idx;
      }
      return -1;
    };

    // Column mappings — PO header
    const iPoNumber = colIndex(['po-nummer', 'po_number', 'bestellnummer', 'po number']);
    const iSupplier = colIndex(['lieferant', 'supplier_name', 'supplier']);
    const iVatId = colIndex(['ust_id', 'supplier_vat_id', 'vat_id']);
    const iOrderDate = colIndex(['bestelldatum', 'order_date']);
    const iExpDate = colIndex(['liefertermin', 'expected_date', 'lieferdatum']);
    const iCurrency = colIndex(['waehrung', 'währung', 'currency']);
    const iTotalAmount = colIndex(['gesamtbetrag', 'total_amount']);
    const iDept = colIndex(['abteilung', 'department']);
    const iCostCenter = colIndex(['kostenstelle', 'cost_center']);
    const iCostCarrier = colIndex(['kostentraeger', 'cost_carrier']);
    const iBudget = colIndex(['budgetcode', 'budget_code']);
    const iBudgetYear = colIndex(['budget_jahr', 'budget_year']);
    const iIncoterms = colIndex(['incoterms']);
    const iFreight = colIndex(['fracht_regel', 'freight_rule']);
    const iPayTerms = colIndex(['zahlungsziel', 'payment_terms']);
    const iSkontoDays = colIndex(['skonto_tage', 'discount_days']);
    const iSkontoPct = colIndex(['skonto_prozent', 'discount_percent']);
    const iContact = colIndex(['ansprechpartner', 'contact_person']);
    const iFramework = colIndex(['rahmenvertrag', 'framework_contract']);
    const iStatus = colIndex(['status']);
    const iApprovedBy = colIndex(['freigabe_durch', 'approved_by']);
    const iAdvance = colIndex(['anzahlung_leisten', 'advance_payment']);
    // Column mappings — line items
    const iPos = colIndex(['pos', 'position']);
    const iArticle = colIndex(['artikel-nr', 'article_number', 'artikelnummer', 'article']);
    const iDesc = colIndex(['beschreibung', 'description', 'item']);
    const iQty = colIndex(['menge', 'quantity']);
    const iUnit = colIndex(['einheit', 'unit']);
    const iPrice = colIndex(['preis_netto', 'unit_price', 'einzelpreis', 'preis']);
    const iVatRate = colIndex(['mwst_satz', 'vat_rate']);
    const iDiscount = colIndex(['rabatt_soll', 'discount']);
    const iWarehouse = colIndex(['lagerort', 'warehouse']);
    const iTariff = colIndex(['zoll_tarif', 'customs_tariff']);
    const iOrigin = colIndex(['herkunftsland', 'country_of_origin']);
    const iHazardous = colIndex(['gefahrengut', 'hazardous']);
    const iWarranty = colIndex(['garantie', 'warranty']);
    const iGlAccount = colIndex(['gl_konto', 'gl_account']);
    const iPackaging = colIndex(['verpackung_erlaubt', 'packaging_allowed']);

    if (iPoNumber === -1) {
      throw new BadRequestException(
        'CSV-Datei enthält keine PO-Nummer-Spalte. Erwartet: PO-Nummer, po_number oder Bestellnummer',
      );
    }

    const getVal = (cols: string[], idx: number) => (idx !== -1 ? cols[idx]?.trim() : undefined) || undefined;
    const getNum = (cols: string[], idx: number) => {
      const val = getVal(cols, idx);
      if (!val) return 0;
      return parseFloat(val.replace(/\./g, '').replace(',', '.')) || 0;
    };

    const orders = new Map<string, ParsedPurchaseOrder>();

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map((c) => c.trim());
      const poNumber = getVal(cols, iPoNumber);
      if (!poNumber) continue;

      if (!orders.has(poNumber)) {
        const yesNo = (idx: number) => {
          const v = getVal(cols, idx)?.toLowerCase();
          return v === 'ja' || v === 'yes' || v === 'true' || v === '1' ? true : v === 'nein' || v === 'no' || v === 'false' || v === '0' ? false : undefined;
        };
        orders.set(poNumber, {
          poNumber,
          supplierName: getVal(cols, iSupplier) || 'Unbekannt',
          supplierVatId: getVal(cols, iVatId),
          orderDate: getVal(cols, iOrderDate),
          expectedDate: getVal(cols, iExpDate),
          currency: getVal(cols, iCurrency) || 'EUR',
          totalAmount: getNum(cols, iTotalAmount),
          department: getVal(cols, iDept),
          costCenter: getVal(cols, iCostCenter),
          costCarrier: getVal(cols, iCostCarrier),
          budgetCode: getVal(cols, iBudget),
          budgetYear: iBudgetYear !== -1 ? (parseInt(getVal(cols, iBudgetYear) || '') || undefined) : undefined,
          incoterms: getVal(cols, iIncoterms),
          freightRule: getVal(cols, iFreight),
          paymentTerms: getVal(cols, iPayTerms),
          discountDays: iSkontoDays !== -1 ? (parseInt(getVal(cols, iSkontoDays) || '') || undefined) : undefined,
          discountPct: getNum(cols, iSkontoPct) || undefined,
          contactPerson: getVal(cols, iContact),
          frameworkContract: getVal(cols, iFramework),
          approvedBy: getVal(cols, iApprovedBy),
          advancePayment: yesNo(iAdvance),
          lineItems: [],
        });
      }

      const order = orders.get(poNumber)!;
      const qty = getNum(cols, iQty) || 1;
      const unitPrice = getNum(cols, iPrice);
      const description = getVal(cols, iDesc) || '';

      if (description) {
        const itemYesNo = (idx: number) => {
          const v = getVal(cols, idx)?.toLowerCase();
          return v === 'ja' || v === 'yes' || v === 'true' || v === '1' ? true : v === 'nein' || v === 'no' || v === 'false' || v === '0' ? false : undefined;
        };
        order.lineItems.push({
          position: iPos !== -1 ? (parseInt(getVal(cols, iPos) || '0') || order.lineItems.length + 1) : order.lineItems.length + 1,
          description,
          quantity: qty,
          unit: getVal(cols, iUnit),
          unitPrice,
          totalPrice: qty * unitPrice,
          articleNumber: getVal(cols, iArticle),
          vatRate: getVal(cols, iVatRate),
          discountPct: getVal(cols, iDiscount),
          warehouse: getVal(cols, iWarehouse),
          customsTariff: getVal(cols, iTariff),
          countryOfOrigin: getVal(cols, iOrigin),
          hazardous: itemYesNo(iHazardous),
          warrantyMonths: iWarranty !== -1 ? (parseInt(getVal(cols, iWarranty) || '') || undefined) : undefined,
          glAccount: getVal(cols, iGlAccount),
          packagingAllowed: itemYesNo(iPackaging),
        });
      }
    }

    // Calculate total amounts if not set
    for (const order of orders.values()) {
      if (!order.totalAmount && order.lineItems.length > 0) {
        order.totalAmount = order.lineItems.reduce((sum, item) => sum + item.totalPrice, 0);
      }
    }

    this.logger.log(`Parsed ${orders.size} purchase orders from CSV`);
    return Array.from(orders.values());
  }

  async parseCsvInvoices(filePath: string): Promise<ParsedInvoice[]> {
    let raw = readFileSync(filePath, 'utf-8');

    // Strip RTF wrapper if present
    if (raw.startsWith('{\\rtf')) {
      raw = raw
        .replace(/\{\\rtf[^}]*\}/g, '')
        .replace(/\{[^{}]*\}/g, '')
        .replace(/\\[a-z]+\d*\s?/g, '')
        .replace(/\\\n/g, '\n')
        .replace(/\{|\}/g, '');
      const headerMatch = raw.match(/(Rechnungs_ID|invoice_number|rechnungsnummer).*/i);
      if (headerMatch) {
        raw = raw.substring(raw.indexOf(headerMatch[0]));
      }
    }

    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      throw new BadRequestException('CSV-Datei enthält keine Daten');
    }

    const delimiter = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(delimiter).map((h) => h.toLowerCase().trim());

    const colIndex = (names: string[]) => {
      for (const n of names) {
        const idx = headers.indexOf(n.toLowerCase());
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const iInvNumber = colIndex(['rechnungs_id', 'invoice_number', 'rechnungsnummer', 'invoice_id']);
    const iPoRef = colIndex(['po_referenz', 'po_reference', 'po_nummer', 'bestellnummer']);
    const iSupplier = colIndex(['lieferant', 'supplier', 'supplier_name']);
    const iPos = colIndex(['pos', 'position']);
    const iArticle = colIndex(['artikel_nr', 'article_number', 'artikelnummer']);
    const iDesc = colIndex(['beschreibung', 'description']);
    const iQty = colIndex(['menge', 'quantity']);
    const iUnit = colIndex(['einheit', 'unit']);
    const iPrice = colIndex(['einzelpreis_netto', 'unit_price', 'einzelpreis']);
    const iCurrency = colIndex(['waehrung', 'währung', 'currency']);
    const iDiscount = colIndex(['rabatt_prozent', 'discount_percent', 'rabatt']);
    const iTaxRate = colIndex(['steuersatz', 'tax_rate', 'mwst_satz']);
    const iTotalNet = colIndex(['gesamt_netto_position', 'total_net', 'gesamt_netto']);
    const iAddCostType = colIndex(['zusatzkosten_typ', 'additional_cost_type']);
    const iAddCostAmount = colIndex(['zusatzkosten_betrag', 'additional_cost_amount']);

    if (iInvNumber === -1) {
      throw new BadRequestException(
        'CSV-Datei enthält keine Rechnungsnummer-Spalte. Erwartet: Rechnungs_ID, invoice_number oder Rechnungsnummer',
      );
    }

    const getVal = (cols: string[], idx: number) => (idx !== -1 ? cols[idx]?.trim() : undefined) || undefined;
    const getNum = (cols: string[], idx: number) => {
      const val = getVal(cols, idx);
      if (!val) return 0;
      return parseFloat(val.replace(/\./g, '').replace(',', '.')) || 0;
    };

    const invoices = new Map<string, ParsedInvoice>();

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(delimiter).map((c) => c.trim());
      const invoiceNumber = getVal(cols, iInvNumber);
      if (!invoiceNumber) continue;

      if (!invoices.has(invoiceNumber)) {
        invoices.set(invoiceNumber, {
          invoiceNumber,
          poReference: getVal(cols, iPoRef),
          supplierName: getVal(cols, iSupplier) || 'Unbekannt',
          currency: getVal(cols, iCurrency) || 'EUR',
          vatRate: getNum(cols, iTaxRate) || undefined,
          netAmount: 0,
          vatAmount: 0,
          grossAmount: 0,
          lineItems: [],
        });
      }

      const invoice = invoices.get(invoiceNumber)!;
      const qty = getNum(cols, iQty) || 1;
      const unitPrice = getNum(cols, iPrice);
      const discount = getNum(cols, iDiscount);
      const totalNet = getNum(cols, iTotalNet) || qty * unitPrice * (1 - discount / 100);
      const description = getVal(cols, iDesc) || '';

      if (description) {
        invoice.lineItems.push({
          position: iPos !== -1 ? (parseInt(getVal(cols, iPos) || '0') || invoice.lineItems.length + 1) : invoice.lineItems.length + 1,
          description,
          quantity: qty,
          unit: getVal(cols, iUnit),
          unitPrice,
          totalPrice: totalNet,
          articleNumber: getVal(cols, iArticle),
          discountPct: discount || undefined,
          vatRate: getNum(cols, iTaxRate) || undefined,
          additionalCostType: getVal(cols, iAddCostType) !== 'None' ? getVal(cols, iAddCostType) : undefined,
          additionalCostAmount: getNum(cols, iAddCostAmount) || undefined,
        });
      }
    }

    // Calculate totals
    for (const inv of invoices.values()) {
      inv.netAmount = inv.lineItems.reduce((sum, item) => sum + item.totalPrice, 0);
      // Add additional costs to net amount
      for (const item of inv.lineItems) {
        if (item.additionalCostAmount) {
          inv.netAmount += item.additionalCostAmount;
        }
      }
      const vatRate = inv.vatRate || 19;
      inv.vatAmount = Math.round(inv.netAmount * vatRate) / 100;
      inv.grossAmount = inv.netAmount + inv.vatAmount;
    }

    this.logger.log(`Parsed ${invoices.size} invoices from CSV`);
    return Array.from(invoices.values());
  }

  private getHeaders(worksheet: ExcelJS.Worksheet): string[] {
    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell((cell) => {
      headers.push(cell.value?.toString()?.toLowerCase()?.trim() || '');
    });
    return headers;
  }
}
