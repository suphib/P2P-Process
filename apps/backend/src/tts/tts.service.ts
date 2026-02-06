import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TtsService {
  private readonly logger = new Logger(TtsService.name);
  private readonly speechKey: string;
  private readonly speechRegion: string;
  private readonly voiceName: string;

  constructor(private configService: ConfigService) {
    this.speechKey = this.configService.get<string>('AZURE_SPEECH_KEY', '');
    this.speechRegion = this.configService.get<string>('AZURE_SPEECH_REGION', 'germanywestcentral');
    this.voiceName = this.configService.get<string>('AZURE_TTS_VOICE', 'de-DE-ConradNeural');
  }

  async synthesize(text: string): Promise<Buffer> {
    const url = `https://${this.speechRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;

    const ssml = `
      <speak version='1.0' xml:lang='de-DE'>
        <voice xml:lang='de-DE' name='${this.voiceName}'>
          ${this.escapeXml(text)}
        </voice>
      </speak>
    `.trim();

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': this.speechKey,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3',
      },
      body: ssml,
    });

    if (!response.ok) {
      const errorText = await response.text();
      this.logger.error(`TTS synthesis failed: ${response.status} ${errorText}`);
      throw new Error(`TTS synthesis failed: ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  private escapeXml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }
}
