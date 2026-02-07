import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InvoicesService } from './invoices.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@Controller('invoices')
export class InvoicesController {
  constructor(private invoicesService: InvoicesService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser('id') userId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Keine Datei hochgeladen');
    }
    return this.invoicesService.upload(file, userId);
  }

  @Post('upload-csv')
  @UseInterceptors(FileInterceptor('file'))
  async uploadCsv(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser('id') userId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Keine Datei hochgeladen');
    }
    return this.invoicesService.uploadCsv(file, userId);
  }

  @Post('bulk/delete')
  async bulkDelete(@Body('ids') ids: string[]) {
    if (!ids?.length) throw new BadRequestException('Keine IDs angegeben');
    return this.invoicesService.bulkDelete(ids);
  }

  @Patch('bulk/archive')
  async bulkArchive(@Body('ids') ids: string[]) {
    if (!ids?.length) throw new BadRequestException('Keine IDs angegeben');
    return this.invoicesService.bulkArchive(ids);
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
    return this.invoicesService.findAll({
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
    return this.invoicesService.findOne(id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() data: Record<string, any>,
    @CurrentUser('id') userId: string,
  ) {
    return this.invoicesService.update(id, data, userId);
  }

  @Get(':id/extraction-status')
  async getExtractionStatus(@Param('id') id: string) {
    const invoice = await this.invoicesService.findOne(id);
    return {
      id: invoice.id,
      status: invoice.status,
      confidence: invoice.confidence,
    };
  }

  @Post(':id/re-extract')
  async reExtract(@Param('id') id: string) {
    return this.invoicesService.reExtract(id);
  }
}
