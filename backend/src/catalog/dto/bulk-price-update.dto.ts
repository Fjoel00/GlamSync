import { IsString, IsOptional, IsNumber, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class SkuPriceItemDto {
  @IsString()
  sku: string;

  basePrice: number | string;
}

export class BulkPriceUpdateDto {
  @IsOptional()
  @IsString()
  familyName?: string;

  @IsOptional()
  @IsString()
  line?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  newPrice?: number | string;

  @IsOptional()
  @IsNumber()
  percentageChange?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SkuPriceItemDto)
  skuPriceList?: SkuPriceItemDto[];
}
