import { Controller, Get, Post, Patch, Param, Body, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import * as fs from 'fs';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto, CancelOrderDto } from './dto/update-order.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { EmailService } from '../notifications/email.service';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(
    private ordersService: OrdersService,
    private emailService: EmailService,
  ) {}

  @Get()
  async findAll(@Query('customerId') customerId?: string) {
    return this.ordersService.findAll(customerId);
  }

  @Get('monthly')
  async findMonthly(
    @Query('month') month?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.ordersService.findMonthlyOrders({ month, status, search, customerId });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Get(':id/pdf')
  async getPdf(@Param('id') id: string, @Res() res: Response) {
    const { filePath, officialNumber } = await this.ordersService.getOrGeneratePdfPath(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="AlmeriaBeauty_${officialNumber}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    fs.createReadStream(filePath).pipe(res);
  }

  @Post()
  async create(@CurrentUser() user: any, @Body() body: CreateOrderDto) {
    return this.ordersService.createOrder(user.id, body);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: UpdateOrderDto,
  ) {
    return this.ordersService.updateOrder(id, user.id, body);
  }

  @Post(':id/cancel')
  async cancel(@Param('id') id: string, @Body() body: CancelOrderDto) {
    return this.ordersService.cancelOrder(id, body?.reason);
  }

  @Post(':id/resend-email')
  async resendEmail(@Param('id') id: string, @Body('overrideEmail') overrideEmail?: string) {
    return this.emailService.sendOrderVoucherEmail(id, overrideEmail);
  }
}
