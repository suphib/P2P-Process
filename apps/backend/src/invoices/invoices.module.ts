import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { v4 as uuid } from 'uuid';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';
import { OcrModule } from '../ocr/ocr.module';

@Module({
  imports: [
    OcrModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        storage: diskStorage({
          destination: configService.get('UPLOAD_DIR', './uploads'),
          filename: (_req, file, cb) => {
            const uniqueName = `${uuid()}${extname(file.originalname)}`;
            cb(null, uniqueName);
          },
        }),
        limits: {
          fileSize: configService.get('MAX_FILE_SIZE', 10485760),
        },
        fileFilter: (_req: any, file: any, cb: any) => {
          if (file.mimetype !== 'application/pdf') {
            return cb(new Error('Nur PDF-Dateien sind erlaubt'), false);
          }
          cb(null, true);
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
