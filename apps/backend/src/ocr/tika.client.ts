import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';

@Injectable()
export class TikaClient {
  private readonly logger = new Logger(TikaClient.name);
  private readonly tikaUrl: string;

  constructor(private configService: ConfigService) {
    this.tikaUrl = this.configService.get<string>('TIKA_URL', 'http://localhost:9998');
  }

  async extractXhtml(filePath: string): Promise<string> {
    const fileBuffer = fs.readFileSync(filePath);

    const response = await fetch(`${this.tikaUrl}/tika`, {
      method: 'PUT',
      headers: {
        'Accept': 'application/xhtml+xml',
        'Content-Type': 'application/pdf',
      },
      body: fileBuffer,
    });

    if (!response.ok) {
      throw new Error(`Tika extraction failed: ${response.status} ${response.statusText}`);
    }

    const xhtml = await response.text();
    this.logger.log(`Extracted XHTML from ${filePath} (${xhtml.length} chars)`);
    return xhtml;
  }

  async extractMetadata(filePath: string): Promise<Record<string, string>> {
    const fileBuffer = fs.readFileSync(filePath);

    const response = await fetch(`${this.tikaUrl}/meta`, {
      method: 'PUT',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/pdf',
      },
      body: fileBuffer,
    });

    if (!response.ok) {
      throw new Error(`Tika metadata extraction failed: ${response.status}`);
    }

    return response.json();
  }
}
