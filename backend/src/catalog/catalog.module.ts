import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { ProductsController } from './products.controller';
import { PromotionsController } from './promotions.controller';
import { ReviewsController } from './reviews.controller';

@Module({
  providers: [CatalogService],
  controllers: [ProductsController, PromotionsController, ReviewsController],
  exports: [CatalogService],
})
export class CatalogModule {}
