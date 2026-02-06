import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { OcrService } from './ocr.service';
import { TikaClient } from './tika.client';
import { LlmParser } from './llm-parser';
import { OcrProcessor } from './ocr.processor';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue({ name: 'ocr' }),
  ],
  providers: [OcrService, TikaClient, LlmParser, OcrProcessor],
  exports: [OcrService],
})
export class OcrModule {}
