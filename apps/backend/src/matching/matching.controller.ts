import { Controller, Post, Get, Patch, Param, Query, Body } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@p2p/shared';

@Controller('matching')
export class MatchingController {
  constructor(private matchingService: MatchingService) {}

  @Post('run/:invoiceId')
  async runMatch(@Param('invoiceId') invoiceId: string) {
    return this.matchingService.runMatch(invoiceId);
  }

  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.matchingService.findAll({
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      status,
      sortBy,
      sortOrder,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.matchingService.findOne(id);
  }

  @Patch(':id/approve')
  @Roles(UserRole.ADMIN, UserRole.APPROVER)
  async approve(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { note?: string },
  ) {
    return this.matchingService.approve(id, userId, body.note);
  }

  @Patch(':id/reject')
  @Roles(UserRole.ADMIN, UserRole.APPROVER)
  async reject(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { note: string },
  ) {
    return this.matchingService.reject(id, userId, body.note);
  }
}
