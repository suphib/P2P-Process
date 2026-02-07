import {
  Controller,
  Post,
  Get,
  Delete,
  Patch,
  Param,
  Query,
  Body,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PurchaseOrdersService } from './purchase-orders.service';

@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private purchaseOrdersService: PurchaseOrdersService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Keine Datei hochgeladen');
    }
    return this.purchaseOrdersService.uploadExcel(file);
  }

  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('supplier') supplier?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.purchaseOrdersService.findAll({
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      status,
      supplier,
      sortBy,
      sortOrder,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.purchaseOrdersService.findOne(id);
  }

  @Post('bulk/delete')
  async bulkDelete(@Body('ids') ids: string[]) {
    if (!ids?.length) throw new BadRequestException('Keine IDs angegeben');
    return this.purchaseOrdersService.bulkDelete(ids);
  }

  @Patch('bulk/archive')
  async bulkArchive(@Body('ids') ids: string[]) {
    if (!ids?.length) throw new BadRequestException('Keine IDs angegeben');
    return this.purchaseOrdersService.bulkArchive(ids);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.purchaseOrdersService.remove(id);
  }
}
