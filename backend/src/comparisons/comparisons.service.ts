import { Injectable, NotFoundException } from '@nestjs/common';
import { ImportItem, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type PriceClassification =
  | 'AUMENTOU'
  | 'DIMINUIU'
  | 'SEM_ALTERACAO'
  | 'NOVO'
  | 'PENDENTE';

export interface ComparisonRow {
  itemId: number;
  product: { id: number; code: string; name: string } | null;
  reference: string | null;
  description: string | null;
  unit: string | null;
  previousPrice: string | null;
  currentPrice: string | null;
  absoluteDifference: string | null;
  percentageChange: string | null;
  classification: PriceClassification;
}

export interface ImportComparisonResponse {
  importId: number;
  supplier: { id: number; name: string };
  fileName: string;
  status: string;
  rows: ComparisonRow[];
  summary: {
    total: number;
    validated: number;
    pending: number;
    increased: number;
    decreased: number;
    unchanged: number;
    newItems: number;
  };
}

export interface HistoryRow {
  priceRecordId: number;
  importId: number;
  product: { id: number; code: string; name: string };
  supplier: { id: number; name: string };
  unit: string;
  price: string;
  previousPrice: string | null;
  absoluteDifference: string | null;
  percentageChange: string | null;
  classification: PriceClassification;
  recordedAt: string;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function classify(
  current: number | null,
  previous: number | null,
  pending: boolean,
): PriceClassification {
  if (pending || current === null) {
    return 'PENDENTE';
  }
  if (previous === null) {
    return 'NOVO';
  }
  if (current > previous) {
    return 'AUMENTOU';
  }
  if (current < previous) {
    return 'DIMINUIU';
  }
  return 'SEM_ALTERACAO';
}

function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous <= 0) {
    return null;
  }
  return Math.round(((current - previous) / previous) * 10000) / 100;
}

@Injectable()
export class ComparisonsService {
  constructor(private readonly prisma: PrismaService) {}

  async compareImport(importId: number): Promise<ImportComparisonResponse> {
    const record = await this.prisma.import.findUnique({
      where: { id: importId },
      include: {
        supplier: true,
        items: {
          include: { product: true },
          orderBy: [{ page: 'asc' }, { rowIndex: 'asc' }],
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Importacao ${importId} nao encontrada.`);
    }

    const rows: ComparisonRow[] = [];

    for (const item of record.items) {
      if (item.status === 'IGNORADO') {
        continue;
      }

      const row = await this.buildRow(importId, record.supplierId, item);
      rows.push(row);
    }

    const summary = rows.reduce(
      (accumulator, row) => {
        accumulator.total += 1;
        if (row.classification === 'PENDENTE') {
          accumulator.pending += 1;
        } else {
          accumulator.validated += 1;
        }
        if (row.classification === 'AUMENTOU') {
          accumulator.increased += 1;
        }
        if (row.classification === 'DIMINUIU') {
          accumulator.decreased += 1;
        }
        if (row.classification === 'SEM_ALTERACAO') {
          accumulator.unchanged += 1;
        }
        if (row.classification === 'NOVO') {
          accumulator.newItems += 1;
        }
        return accumulator;
      },
      {
        total: 0,
        validated: 0,
        pending: 0,
        increased: 0,
        decreased: 0,
        unchanged: 0,
        newItems: 0,
      },
    );

    return {
      importId: record.id,
      supplier: { id: record.supplier.id, name: record.supplier.name },
      fileName: record.fileName,
      status: record.status,
      rows,
      summary,
    };
  }

  async history(productId?: number, supplierId?: number): Promise<HistoryRow[]> {
    const records = await this.prisma.priceRecord.findMany({
      where: {
        ...(productId ? { productId } : {}),
        ...(supplierId ? { supplierId } : {}),
      },
      include: { product: true, supplier: true },
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
      take: 500,
    });

    const previousByKey = new Map<string, number>();

    return records.map((record) => {
      const key = `${record.productId}:${record.supplierId}:${record.unit}`;
      const previous = previousByKey.get(key) ?? null;
      const current = Number(record.price);
      const difference = previous === null ? null : roundMoney(current - previous);
      const percentage = percentChange(current, previous);

      previousByKey.set(key, current);

      return {
        priceRecordId: record.id,
        importId: record.importId,
        product: {
          id: record.product.id,
          code: record.product.code,
          name: record.product.name,
        },
        supplier: { id: record.supplier.id, name: record.supplier.name },
        unit: record.unit,
        price: record.price.toFixed(2),
        previousPrice: previous === null ? null : previous.toFixed(2),
        absoluteDifference: difference === null ? null : difference.toFixed(2),
        percentageChange: percentage === null ? null : percentage.toFixed(2),
        classification: classify(current, previous, false),
        recordedAt: record.recordedAt.toISOString(),
      };
    });
  }

  private async buildRow(
    importId: number,
    supplierId: number,
    item: ImportItem & { product: Product | null },
  ): Promise<ComparisonRow> {
    const current = item.price === null ? null : Number(item.price);
    const pending = item.status !== 'VALIDADO' || item.productId === null || current === null;

    let previous: number | null = null;
    if (item.productId !== null) {
      const normalizedUnit = item.unit || 'UN';
      const previousRecord = await this.prisma.priceRecord.findFirst({
        where: {
          productId: item.productId,
          supplierId,
          unit: normalizedUnit,
          importId: { lt: importId },
        },
        orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      });
      previous = previousRecord ? Number(previousRecord.price) : null;
    }

    const difference =
      current !== null && previous !== null ? roundMoney(current - previous) : null;
    const percentage = percentChange(current, previous);

    return {
      itemId: item.id,
      product: item.product
        ? { id: item.product.id, code: item.product.code, name: item.product.name }
        : null,
      reference: item.reference,
      description: item.description,
      unit: item.unit,
      previousPrice: previous === null ? null : previous.toFixed(2),
      currentPrice: current === null ? null : current.toFixed(2),
      absoluteDifference: difference === null ? null : difference.toFixed(2),
      percentageChange: percentage === null ? null : percentage.toFixed(2),
      classification: classify(current, previous, pending),
    };
  }
}
