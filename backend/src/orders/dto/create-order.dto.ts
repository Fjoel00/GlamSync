import { IsString, IsUUID, IsNumber, IsBoolean, IsOptional, IsArray, ValidateNested, IsEnum, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentCondition, PaymentMethod } from '@prisma/client';

export class OrderItemDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsUUID()
  promotionId?: string;

  @IsOptional()
  @IsUUID()
  parentLineId?: string;

  @IsString()
  productSkuSnapshot: string;

  @IsString()
  productNameSnapshot: string;

  @IsNumber()
  @Type(() => Number)
  quantity: number;

  @IsBoolean()
  esBonificado: boolean;

  @IsNotEmpty()
  referenceUnitPrice: number | string;

  @IsNotEmpty()
  unitPrice: number | string;

  @IsNotEmpty()
  lineTotal: number | string;

  @IsOptional()
  @IsBoolean()
  isCustomItem?: boolean;

  @IsOptional()
  @IsString()
  customBrandHint?: string;
}

export class InitialPaymentDto {
  @IsUUID()
  id: string;

  @IsString()
  tempCode: string;

  @IsNotEmpty()
  amount: number | string;

  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  reference?: string;
}

export class CreateOrderDto {
  @IsUUID()
  id: string;

  @IsUUID()
  idempotencyKey: string;

  @IsString()
  tempCode: string;

  @IsUUID()
  customerId: string;

  @IsEnum(PaymentCondition)
  paymentCondition: PaymentCondition;

  @IsNotEmpty()
  subtotalGross: number | string;

  @IsOptional()
  vatRate?: number | string;

  @IsOptional()
  vatAmount?: number | string;

  @IsNotEmpty()
  totalBonifiedValue: number | string;

  @IsNotEmpty()
  totalAmount: number | string;

  @IsNotEmpty()
  paidAmount: number | string;

  @IsNotEmpty()
  pendingAmount: number | string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsString()
  createdOfflineAt: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => InitialPaymentDto)
  initialPayment?: InitialPaymentDto;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}
