import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { TikaClient } from './tika.client';
import { LlmParser } from './llm-parser';
import { InvoiceStatus } from '@prisma/client';

interface OcrJobData {
  invoiceId: string;
  filePath: string;
}

@Processor('ocr')
export class OcrProcessor extends WorkerHost {
  private readonly logger = new Logger(OcrProcessor.name);

  constructor(
    private prisma: PrismaService,
    private tikaClient: TikaClient,
    private llmParser: LlmParser,
  ) {
    super();
  }

  async process(job: Job<OcrJobData>) {
    const { invoiceId, filePath } = job.data;
    this.logger.log(`Processing OCR for invoice ${invoiceId}`);

    try {
      await this.prisma.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.EXTRACTING },
      });

      await job.updateProgress(10);

      // Step 1: Extract XHTML from Tika
      const xhtml = await this.tikaClient.extractXhtml(filePath);
      await job.updateProgress(30);

      // Step 2: Extract metadata for page count
      let pageCount: number | null = null;
      try {
        const metadata = await this.tikaClient.extractMetadata(filePath);
        pageCount = parseInt(metadata['xmpTPg:NPages'] || metadata['meta:page-count'] || '0') || null;
      } catch (e) {
        this.logger.warn(`Could not extract metadata: ${e}`);
      }
      await job.updateProgress(40);

      // Step 3: Parse with LLM
      const { data: extraction, confidence } = await this.llmParser.parseInvoice(xhtml);
      await job.updateProgress(80);

      // Step 4: Save results
      await this.prisma.$transaction(async (tx) => {
        await tx.invoice.update({
          where: { id: invoiceId },
          data: {
            invoiceNumber: extraction.invoiceNumber,
            supplierName: extraction.supplierName,
            supplierVatId: extraction.supplierVatId,
            invoiceDate: extraction.invoiceDate ? new Date(extraction.invoiceDate) : null,
            dueDate: extraction.dueDate ? new Date(extraction.dueDate) : null,
            currency: extraction.currency,
            netAmount: extraction.netAmount,
            vatAmount: extraction.vatAmount,
            grossAmount: extraction.grossAmount,
            vatRate: extraction.vatRate,
            pageCount,
            rawExtractionJson: extraction as any,
            confidence,
            status: InvoiceStatus.EXTRACTED,
          },
        });

        if (extraction.lineItems.length > 0) {
          await tx.invoiceLineItem.createMany({
            data: extraction.lineItems.map((item) => ({
              invoiceId,
              position: item.position,
              description: item.description,
              quantity: item.quantity,
              unit: item.unit || null,
              unitPrice: item.unitPrice,
              totalPrice: item.totalPrice,
              articleNumber: item.articleNumber || null,
            })),
          });
        }
      });

      await job.updateProgress(100);
      this.logger.log(`OCR complete for invoice ${invoiceId}, confidence: ${confidence}`);

      return { invoiceId, confidence, lineItemCount: extraction.lineItems.length };
    } catch (error) {
      this.logger.error(`OCR failed for invoice ${invoiceId}: ${error}`);

      await this.prisma.invoice.update({
        where: { id: invoiceId },
        data: { status: InvoiceStatus.UPLOADED },
      });

      throw error;
    }
  }
}
