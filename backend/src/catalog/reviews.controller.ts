import { Controller, Get, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole, ReviewStatus } from '@prisma/client';
import { ResolveReviewDto } from './dto/resolve-review.dto';

@Controller('catalog/reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class ReviewsController {
  constructor(private catalogService: CatalogService) {}

  @Get()
  async findAll(@Query('status') status?: ReviewStatus) {
    return this.catalogService.findAllReviews(status);
  }

  @Patch(':id/resolve')
  async resolveReview(@Param('id') id: string, @Body() body: ResolveReviewDto) {
    return this.catalogService.resolveReview(id, body.action, {
      mappedProductId: body.mappedProductId,
      newSku: body.newSku,
      category: body.category,
      brand: body.brand,
      basePrice: body.basePrice,
      notes: body.notes,
    });
  }
}
