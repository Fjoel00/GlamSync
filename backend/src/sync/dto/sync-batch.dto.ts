import { IsString, IsArray, ValidateNested, IsEnum, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateOrderDto } from '../../orders/dto/create-order.dto';
import { CreatePaymentDto } from '../../payments/dto/create-payment.dto';

export enum SyncOperationType {
  CREATE_ORDER = 'CREATE_ORDER',
  CREATE_PAYMENT = 'CREATE_PAYMENT',
}

export class SyncOperationDto {
  @IsUUID()
  outboxId: string;

  @IsEnum(SyncOperationType)
  operationType: SyncOperationType;

  @IsUUID()
  idempotencyKey: string;

  payload: any; // CreateOrderDto | CreatePaymentDto
}

export class SyncBatchDto {
  @IsString()
  devicePrefix: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SyncOperationDto)
  operations: SyncOperationDto[];
}
