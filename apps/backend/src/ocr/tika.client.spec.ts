import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { TikaClient } from './tika.client';
import * as fs from 'fs';

jest.mock('fs');

describe('TikaClient', () => {
  let client: TikaClient;

  const mockConfigService = {
    get: jest.fn().mockReturnValue('http://localhost:9998'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TikaClient,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    client = module.get<TikaClient>(TikaClient);
    jest.clearAllMocks();
  });

  describe('extractXhtml', () => {
    it('should call Tika with XHTML accept header', async () => {
      const mockBuffer = Buffer.from('fake-pdf');
      (fs.readFileSync as jest.Mock).mockReturnValue(mockBuffer);

      const mockResponse = {
        ok: true,
        text: jest.fn().mockResolvedValue('<html><body><table><tr><td>Test</td></tr></table></body></html>'),
      };
      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.extractXhtml('/path/to/file.pdf');

      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:9998/tika',
        expect.objectContaining({
          method: 'PUT',
          headers: expect.objectContaining({
            'Accept': 'application/xhtml+xml',
            'Content-Type': 'application/pdf',
          }),
        }),
      );
      expect(result).toContain('<table>');
    });

    it('should throw on non-OK response', async () => {
      const mockBuffer = Buffer.from('fake-pdf');
      (fs.readFileSync as jest.Mock).mockReturnValue(mockBuffer);

      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      });

      await expect(client.extractXhtml('/path/to/file.pdf')).rejects.toThrow('Tika extraction failed');
    });
  });

  describe('extractMetadata', () => {
    it('should return parsed metadata', async () => {
      const mockBuffer = Buffer.from('fake-pdf');
      (fs.readFileSync as jest.Mock).mockReturnValue(mockBuffer);

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: jest.fn().mockResolvedValue({
          'xmpTPg:NPages': '3',
          'dc:creator': 'Test Author',
        }),
      });

      const result = await client.extractMetadata('/path/to/file.pdf');

      expect(result['xmpTPg:NPages']).toBe('3');
    });
  });
});
