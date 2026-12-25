import { Controller, Get, Post, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CostsService } from './costs.service';

export class CreateCostOfferDto {
  @IsString()
  @IsNotEmpty()
  sku: string;

  @IsNotEmpty()
  amount: number | string;

  @IsString()
  @IsNotEmpty()
  source: string;

  @IsOptional()
  @IsBoolean()
  vatIncluded?: boolean;

  @IsOptional()
  @IsString()
  validUntil?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

@Controller('catalog/costs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class CostsController {
  constructor(private costsService: CostsService) {}

  @Get()
  async listAll() {
    return this.costsService.listAllGroupedBySku();
  }

  @Post()
  async create(@Body() body: CreateCostOfferDto) {
    return this.costsService.createOffer(body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.costsService.deleteOffer(id);
  }
}
