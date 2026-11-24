import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get('sales-vs-bonifications')
  async getSalesVsBonifications(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reportsService.getSalesVsBonifications(from, to);
  }
}
