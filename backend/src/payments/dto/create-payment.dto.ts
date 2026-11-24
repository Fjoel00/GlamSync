import { IsString, IsUUID, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { PaymentMethod } from '@prisma/client';

export class CreatePaymentDto {
  @IsUUID()
  id: string;

  @IsUUID()
  idempotencyKey: string;

  @IsString()
  tempCode: string;

  @IsUUID()
  customerId: string;

  @IsOptional()
  @IsUUID()
  orderNoteId?: string;

  @IsNotEmpty({ message: 'El importe del cobro es obligatorio' })
  amount: number | string;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsString()
  createdOfflineAt: string;
}
