import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { v4 as uuid } from 'uuid';
import { PurchaseOrdersService } from './purchase-orders.service';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { ExcelModule } from '../excel/excel.module';

@Module({
  imports: [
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
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-excel',
            'text/csv',
            'text/plain',
            'application/csv',
            'application/rtf',
            'text/rtf',
          ];
          if (!allowed.includes(file.mimetype)) {
            return cb(new Error('Nur Excel- (.xlsx) oder CSV-Dateien (.csv) sind erlaubt'), false);
          }
          cb(null, true);
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
