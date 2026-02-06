import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';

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
  budgetCode?: string;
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

  private getHeaders(worksheet: ExcelJS.Worksheet): string[] {
    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell((cell) => {
      headers.push(cell.value?.toString()?.toLowerCase()?.trim() || '');
    });
    return headers;
  }
}
