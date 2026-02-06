import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { OcrService } from './ocr.service';

describe('OcrService', () => {
  let service: OcrService;
  let mockQueue: any;

  beforeEach(async () => {
    mockQueue = {
      add: jest.fn().mockResolvedValue({ id: 'job-1' }),
      getJob: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OcrService,
        { provide: getQueueToken('ocr'), useValue: mockQueue },
      ],
    }).compile();

    service = module.get<OcrService>(OcrService);
  });

  describe('queueExtraction', () => {
    it('should add job to queue', async () => {
      const result = await service.queueExtraction('invoice-1', '/path/to/file.pdf');

      expect(mockQueue.add).toHaveBeenCalledWith('extract-invoice', {
        invoiceId: 'invoice-1',
        filePath: '/path/to/file.pdf',
      });
      expect(result).toBe('job-1');
    });
  });

  describe('getJobStatus', () => {
    it('should return job status', async () => {
      mockQueue.getJob.mockResolvedValue({
        id: 'job-1',
        getState: jest.fn().mockResolvedValue('completed'),
        progress: 100,
        returnvalue: { invoiceId: 'inv-1', confidence: 0.95 },
        failedReason: null,
      });

      const result = await service.getJobStatus('job-1');

      expect(result).toEqual({
        id: 'job-1',
        state: 'completed',
        progress: 100,
        data: { invoiceId: 'inv-1', confidence: 0.95 },
        failedReason: null,
      });
    });

    it('should return null for non-existent job', async () => {
      mockQueue.getJob.mockResolvedValue(null);

      const result = await service.getJobStatus('non-existent');

      expect(result).toBeNull();
    });
  });
});
