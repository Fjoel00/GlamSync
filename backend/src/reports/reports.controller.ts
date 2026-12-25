import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Get('business-overview')
  async getBusinessOverview(
    @CurrentUser() user: any,
    @Query('month') month?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getBusinessOverview({
      month,
      from,
      to,
      includeCostAnalytics: user?.role === UserRole.ADMIN,
    });
  }

  @Get('sales-vs-bonifications')
  async getSalesVsBonifications(
    @CurrentUser() user: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.getSalesVsBonifications(
      from,
      to,
      user?.role === UserRole.ADMIN,
    );
  }
}
