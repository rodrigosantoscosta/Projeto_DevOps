import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { ImportsModule } from './imports/imports.module';
import { ComparisonsModule } from './comparisons/comparisons.module';

@Module({
  imports: [PrismaModule, ProductsModule, SuppliersModule, ImportsModule, ComparisonsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
