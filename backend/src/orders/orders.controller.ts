import { Controller, Get, Post, Param, Body, Query, UseGuards } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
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

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Post()
  async create(@CurrentUser() user: any, @Body() body: CreateOrderDto) {
    return this.ordersService.createOrder(user.id, body);
  }

  @Post(':id/resend-email')
  async resendEmail(@Param('id') id: string, @Body('overrideEmail') overrideEmail?: string) {
    return this.emailService.sendOrderVoucherEmail(id, overrideEmail);
  }
}
