import { Controller, Get, Post, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '@prisma/client';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { BulkPriceUpdateDto } from './dto/bulk-price-update.dto';

@Controller('products')
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private catalogService: CatalogService) {}

  @Get()
  async findAll(@Query('includeInactive') includeInactive?: string) {
    return this.catalogService.findAllProducts(includeInactive === 'true');
  }

  @Get('next-sku')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async getNextSku(@Query('brand') brand?: string) {
    return this.catalogService.getNextCanonicalSku(brand || 'GEN');
  }

  @Post('bulk-prices')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async bulkUpdatePrices(@Body() body: BulkPriceUpdateDto) {
    return this.catalogService.bulkUpdatePrices(body as any);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.catalogService.findProductById(id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async create(@Body() body: CreateProductDto) {
    return this.catalogService.createProduct(body as any);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async update(@Param('id') id: string, @Body() body: UpdateProductDto) {
    return this.catalogService.updateProduct(id, body as any);
  }
}
