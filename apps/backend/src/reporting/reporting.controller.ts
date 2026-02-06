import { Controller, Get } from '@nestjs/common';
import { ReportingService } from './reporting.service';

@Controller('reports')
export class ReportingController {
  constructor(private reportingService: ReportingService) {}

  @Get('summary')
  async getSummary() {
    return this.reportingService.getSummary();
  }

  @Get('invoices')
  async getInvoiceStats() {
    return this.reportingService.getInvoiceStats();
  }

  @Get('matching')
  async getMatchingStats() {
    return this.reportingService.getMatchingStats();
  }
}
