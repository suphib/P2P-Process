import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { v4 as uuid } from 'uuid';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';
import { OcrModule } from '../ocr/ocr.module';
import { ExcelModule } from '../excel/excel.module';

@Module({
  imports: [
    OcrModule,
    ExcelModule,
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
          const allowed = [
            'application/pdf',
            'text/csv',
            'text/plain',
            'application/csv',
            'application/rtf',
            'text/rtf',
          ];
          if (!allowed.includes(file.mimetype)) {
            return cb(new Error('Nur PDF- oder CSV-Dateien sind erlaubt'), false);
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
