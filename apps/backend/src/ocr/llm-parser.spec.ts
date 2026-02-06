import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { LlmParser } from './llm-parser';

// Mock the openai module
jest.mock('openai', () => {
  return {
    AzureOpenAI: jest.fn().mockImplementation(() => ({
      chat: {
        completions: {
          create: jest.fn(),
        },
      },
    })),
  };
});

describe('LlmParser', () => {
  let parser: LlmParser;

  const mockConfigService = {
    get: jest.fn((key: string, defaultVal?: string) => {
      const config: Record<string, string> = {
        AZURE_OPENAI_ENDPOINT: 'https://test.openai.azure.com',
        AZURE_OPENAI_API_KEY: 'test-key',
        AZURE_OPENAI_CHAT_VERIFICATION: 'gpt-4o-mini',
        AZURE_OPENAI_THINK_ENDPOINT: 'https://test.openai.azure.com',
        AZURE_OPENAI_THINK_API_KEY: 'test-key',
        AZURE_OPENAI_THINK_DEPLOYMENT: 'gpt-5-mini',
      };
      return config[key] || defaultVal || '';
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LlmParser,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    parser = module.get<LlmParser>(LlmParser);
  });

  describe('parseInvoice', () => {
    it('should parse a well-structured LLM response', async () => {
      const llmResponse = JSON.stringify({
        invoiceNumber: 'RE-2024-001',
        supplierName: 'TechCorp GmbH',
        supplierVatId: 'DE123456789',
        invoiceDate: '2024-01-15',
        dueDate: '2024-02-15',
        currency: 'EUR',
        netAmount: 1000,
        vatAmount: 190,
        grossAmount: 1190,
        vatRate: 19,
        lineItems: [
          {
            position: 1,
            description: 'Laptop Dell XPS 15',
            quantity: 2,
            unit: 'Stk',
            unitPrice: 500,
            totalPrice: 1000,
            articleNumber: 'ART-001',
          },
        ],
      });

      // Access the private client to mock it
      const chatClient = (parser as any).chatClient;
      chatClient.chat.completions.create = jest.fn().mockResolvedValue({
        choices: [{ message: { content: llmResponse } }],
      });

      const result = await parser.parseInvoice('<html><body>Invoice content</body></html>');

      expect(result.data.invoiceNumber).toBe('RE-2024-001');
      expect(result.data.supplierName).toBe('TechCorp GmbH');
      expect(result.data.lineItems).toHaveLength(1);
      expect(result.confidence).toBeGreaterThan(0.9);
    });

    it('should return low confidence for incomplete extraction', async () => {
      const llmResponse = JSON.stringify({
        invoiceNumber: null,
        supplierName: 'Unknown',
        supplierVatId: null,
        invoiceDate: null,
        dueDate: null,
        currency: 'EUR',
        netAmount: null,
        vatAmount: null,
        grossAmount: null,
        vatRate: null,
        lineItems: [],
      });

      const chatClient = (parser as any).chatClient;
      chatClient.chat.completions.create = jest.fn().mockResolvedValue({
        choices: [{ message: { content: llmResponse } }],
      });

      // Should retry with think model on low confidence
      const thinkClient = (parser as any).thinkClient;
      thinkClient.chat.completions.create = jest.fn().mockResolvedValue({
        choices: [{ message: { content: llmResponse } }],
      });

      const result = await parser.parseInvoice('<html><body>Bad scan</body></html>');

      expect(result.confidence).toBeLessThan(0.7);
      // Verify it tried the think model as fallback
      expect(thinkClient.chat.completions.create).toHaveBeenCalled();
    });

    it('should throw on empty LLM response', async () => {
      const chatClient = (parser as any).chatClient;
      chatClient.chat.completions.create = jest.fn().mockResolvedValue({
        choices: [{ message: { content: null } }],
      });

      await expect(
        parser.parseInvoice('<html><body>content</body></html>'),
      ).rejects.toThrow('LLM returned empty response');
    });
  });
});
