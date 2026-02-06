import { Controller, Post, Body, Res } from '@nestjs/common';
import { Response } from 'express';
import { TtsService } from './tts.service';

@Controller('tts')
export class TtsController {
  constructor(private ttsService: TtsService) {}

  @Post('synthesize')
  async synthesize(@Body() body: { text: string }, @Res() res: Response) {
    const audioBuffer = await this.ttsService.synthesize(body.text);

    res.set({
      'Content-Type': 'audio/mpeg',
      'Content-Length': audioBuffer.length.toString(),
    });

    res.send(audioBuffer);
  }
}
