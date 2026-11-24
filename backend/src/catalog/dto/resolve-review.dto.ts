import { IsString, IsNotEmpty, IsOptional, IsEnum, IsUUID } from 'class-validator';

export enum ResolveReviewAction {
  MAP_EXISTING = 'MAP_EXISTING',
  PROMOTE_TO_PRODUCT = 'PROMOTE_TO_PRODUCT',
  DISMISS = 'DISMISS',
}

export class ResolveReviewDto {
  @IsEnum(ResolveReviewAction)
  action: ResolveReviewAction;

  @IsOptional()
  @IsUUID()
  mappedProductId?: string;

  @IsOptional()
  @IsString()
  newSku?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  basePrice?: number | string;

  @IsOptional()
  @IsString()
  notes?: string;
}
