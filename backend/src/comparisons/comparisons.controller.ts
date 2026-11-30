import { BadRequestException, Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  ComparisonsService,
  HistoryRow,
  ImportComparisonResponse,
} from './comparisons.service';

function optionalId(value: string | undefined, field: string): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new BadRequestException(`${field} deve ser um inteiro positivo.`);
  }
  return parsed;
}

@Controller('comparisons')
export class ComparisonsController {
  constructor(private readonly comparisonsService: ComparisonsService) {}

  @Get('imports/:importId')
  async compareImport(
    @Param('importId', ParseIntPipe) importId: number,
  ): Promise<ImportComparisonResponse> {
    return this.comparisonsService.compareImport(importId);
  }

  @Get('history')
  async history(
    @Query('productId') productId?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<HistoryRow[]> {
    return this.comparisonsService.history(
      optionalId(productId, 'productId'),
      optionalId(supplierId, 'supplierId'),
    );
  }
}
