import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { SyncService } from './sync.service';
import { SyncBatchDto } from './dto/sync-batch.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private syncService: SyncService) {}

  @Get('bootstrap')
  async bootstrap(@Query('since') since?: string) {
    return this.syncService.getBootstrapDelta(since);
  }

  @Post('batch')
  async batch(@CurrentUser() user: any, @Body() body: SyncBatchDto) {
    return this.syncService.processBatch(user.id, body);
  }
}
