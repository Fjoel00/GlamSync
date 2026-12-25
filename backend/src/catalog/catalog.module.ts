import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CostsService } from './costs.service';
import { ProductsController } from './products.controller';
import { PromotionsController } from './promotions.controller';
import { ReviewsController } from './reviews.controller';
import { CostsController } from './costs.controller';

@Module({
  providers: [CatalogService, CostsService],
  controllers: [ProductsController, PromotionsController, ReviewsController, CostsController],
  exports: [CatalogService, CostsService],
})
export class CatalogModule {}
