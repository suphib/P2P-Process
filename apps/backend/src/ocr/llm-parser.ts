import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AzureOpenAI } from 'openai';
import { invoiceExtractionSchema, type InvoiceExtractionInput } from '@p2p/shared';

const EXTRACTION_SYSTEM_PROMPT = `Du bist ein Experte für die Extraktion von Rechnungsdaten aus XHTML-Dokumenten.
Analysiere das gegebene XHTML-Dokument einer Rechnung und extrahiere alle relevanten Daten.

WICHTIG: Das XHTML enthält <table>-Tags, die Positionen/Zeilen der Rechnung darstellen.
Analysiere diese Tabellen sorgfältig für die lineItems.

Antworte AUSSCHLIESSLICH im folgenden JSON-Format:
{
  "invoiceNumber": "Rechnungsnummer oder null",
  "supplierName": "Name des Lieferanten oder null",
  "supplierVatId": "USt-IdNr. des Lieferanten oder null",
  "invoiceDate": "YYYY-MM-DD Format oder null",
  "dueDate": "YYYY-MM-DD Format oder null",
  "currency": "Währungscode (Standard: EUR)",
  "netAmount": Nettobetrag als Zahl oder null,
  "vatAmount": MwSt-Betrag als Zahl oder null,
  "grossAmount": Bruttobetrag als Zahl oder null,
  "vatRate": MwSt-Satz als Zahl (z.B. 19) oder null,
  "lineItems": [
    {
      "position": Positionsnummer,
      "description": "Beschreibung",
      "quantity": Menge als Zahl,
      "unit": "Einheit oder null",
      "unitPrice": Einzelpreis als Zahl,
      "totalPrice": Gesamtpreis als Zahl,
      "articleNumber": "Artikelnummer oder null"
    }
  ]
}

Beachte:
- Zahlen IMMER als Number, NICHT als String
- Datumsangaben im ISO-Format YYYY-MM-DD
- Bei deutschen Zahlenformaten: Punkt als Tausendertrenner, Komma als Dezimaltrenner → umwandeln
- Wenn ein Feld nicht gefunden wird: null setzen`;

@Injectable()
export class LlmParser {
  private readonly logger = new Logger(LlmParser.name);
  private chatClient: AzureOpenAI;
  private thinkClient: AzureOpenAI;
  private readonly chatDeployment: string;
  private readonly thinkDeployment: string;

  constructor(private configService: ConfigService) {
    this.chatClient = new AzureOpenAI({
      endpoint: this.configService.get<string>('AZURE_OPENAI_ENDPOINT', ''),
      apiKey: this.configService.get<string>('AZURE_OPENAI_API_KEY', ''),
      apiVersion: '2024-12-01-preview',
    });

    this.thinkClient = new AzureOpenAI({
      endpoint: this.configService.get<string>('AZURE_OPENAI_THINK_ENDPOINT', ''),
      apiKey: this.configService.get<string>('AZURE_OPENAI_THINK_API_KEY', ''),
      apiVersion: '2024-12-01-preview',
    });

    this.chatDeployment = this.configService.get<string>(
      'AZURE_OPENAI_CHAT_VERIFICATION',
      'gpt-4o-mini',
    );
    this.thinkDeployment = this.configService.get<string>(
      'AZURE_OPENAI_THINK_DEPLOYMENT',
      'gpt-5-mini',
    );
  }

  async parseInvoice(xhtml: string): Promise<{ data: InvoiceExtractionInput; confidence: number }> {
    // First attempt with cheaper model
    const result = await this.callLlm(this.chatClient, this.chatDeployment, xhtml);

    if (result.confidence < 0.7) {
      this.logger.warn(
        `Low confidence (${result.confidence}) from ${this.chatDeployment}, retrying with ${this.thinkDeployment}`,
      );
      return this.callLlm(this.thinkClient, this.thinkDeployment, xhtml);
    }

    return result;
  }

  private async callLlm(
    client: AzureOpenAI,
    deployment: string,
    xhtml: string,
  ): Promise<{ data: InvoiceExtractionInput; confidence: number }> {
    const response = await client.chat.completions.create({
      model: deployment,
      messages: [
        { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
        { role: 'user', content: `Extrahiere die Rechnungsdaten aus folgendem XHTML:\n\n${xhtml}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('LLM returned empty response');
    }

    const parsed = JSON.parse(content);
    const validated = invoiceExtractionSchema.parse(parsed);

    const confidence = this.calculateConfidence(validated);

    this.logger.log(`LLM extraction (${deployment}): confidence=${confidence.toFixed(2)}`);

    return { data: validated, confidence };
  }

  private calculateConfidence(data: InvoiceExtractionInput): number {
    const fields = [
      { value: data.invoiceNumber, weight: 0.15 },
      { value: data.supplierName, weight: 0.15 },
      { value: data.invoiceDate, weight: 0.1 },
      { value: data.grossAmount, weight: 0.15 },
      { value: data.netAmount, weight: 0.1 },
      { value: data.vatAmount, weight: 0.05 },
      { value: data.vatRate, weight: 0.05 },
      { value: data.lineItems.length > 0 ? 'yes' : null, weight: 0.15 },
      { value: data.supplierVatId, weight: 0.05 },
      { value: data.dueDate, weight: 0.05 },
    ];

    let totalWeight = 0;
    let achievedWeight = 0;

    for (const field of fields) {
      totalWeight += field.weight;
      if (field.value !== null && field.value !== undefined && field.value !== '') {
        achievedWeight += field.weight;
      }
    }

    return totalWeight > 0 ? achievedWeight / totalWeight : 0;
  }
}
