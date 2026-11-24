import { IsString, IsNotEmpty, IsOptional, IsArray, ValidateNested, IsNumber, IsBoolean, IsUUID } from 'class-validator';
import { Type } from 'class-transformer';

export class PromotionItemInputDto {
  @IsUUID()
  productId: string;

  @IsNumber()
  quantity: number;

  @IsNotEmpty()
  allocatedUnitPrice: number | string;

  @IsBoolean()
  esBonificado: boolean;
}

export class CreatePromotionDto {
  @IsString()
  @IsNotEmpty({ message: 'El código de promoción es obligatorio' })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre de la promoción es obligatorio' })
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty({ message: 'El precio promocional es obligatorio' })
  promoPrice: number | string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PromotionItemInputDto)
  items: PromotionItemInputDto[];
}
