import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { InvoicesModule } from './invoices/invoices.module';
import { OcrModule } from './ocr/ocr.module';
import { PurchaseOrdersModule } from './purchase-orders/purchase-orders.module';
import { ExcelModule } from './excel/excel.module';
import { MatchingModule } from './matching/matching.module';
import { ReportingModule } from './reporting/reporting.module';
import { TtsModule } from './tts/tts.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    InvoicesModule,
    OcrModule,
    PurchaseOrdersModule,
    ExcelModule,
    MatchingModule,
    ReportingModule,
    TtsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
