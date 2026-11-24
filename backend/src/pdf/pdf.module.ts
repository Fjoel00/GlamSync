import { Module } from '@nestjs/common';
import { PdfService } from './pdf.service';
import { PublicPdfController } from './public-pdf.controller';

@Module({
  providers: [PdfService],
  controllers: [PublicPdfController],
  exports: [PdfService],
})
export class PdfModule {}
