import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class OcrService {
  private readonly logger = new Logger(OcrService.name);

  constructor(@InjectQueue('ocr') private ocrQueue: Queue) {}

  async queueExtraction(invoiceId: string, filePath: string) {
    const job = await this.ocrQueue.add('extract-invoice', {
      invoiceId,
      filePath,
    });
    this.logger.log(`Queued OCR job ${job.id} for invoice ${invoiceId}`);
    return job.id;
  }

  async getJobStatus(jobId: string) {
    const job = await this.ocrQueue.getJob(jobId);
    if (!job) return null;

    const state = await job.getState();
    return {
      id: job.id,
      state,
      progress: job.progress,
      data: job.returnvalue,
      failedReason: job.failedReason,
    };
  }
}
