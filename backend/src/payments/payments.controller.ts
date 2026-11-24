import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private paymentsService: PaymentsService) {}

  @Get()
  async findAll(@Query('customerId') customerId?: string) {
    return this.paymentsService.findAll(customerId);
  }

  @Post()
  async create(@CurrentUser() user: any, @Body() body: CreatePaymentDto) {
    return this.paymentsService.createPayment(user.id, body);
  }
}
