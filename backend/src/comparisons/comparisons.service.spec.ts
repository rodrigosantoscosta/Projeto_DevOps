import { NotFoundException } from '@nestjs/common';
import { Import, ImportItem, Prisma, Product, Supplier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ComparisonsService } from './comparisons.service';

const supplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: null,
  active: true,
  createdAt: new Date('2026-11-28T12:00:00.000Z'),
  updatedAt: new Date('2026-11-28T12:00:00.000Z'),
};

function product(id: number, code: string, name: string): Product {
  return {
    id,
    code,
    name,
    category: 'Bebidas',
    unit: 'UN',
    purchasePrice: new Prisma.Decimal('10.00'),
    salePrice: new Prisma.Decimal('15.50'),
    currentStock: 10,
    minStock: 2,
    active: true,
    createdAt: new Date('2026-11-28T12:00:00.000Z'),
    updatedAt: new Date('2026-11-28T12:00:00.000Z'),
  };
}

function item(
  overrides: Partial<ImportItem> & { product?: Product | null } = {},
): ImportItem & { product: Product | null } {
  return {
    id: 11,
    importId: 7,
    productId: 1,
    page: 1,
    rowIndex: 1,
    rawText: 'Cafe | UN | 11,00',
    columns: ['Cafe', 'UN', '11,00'],
    reference: null,
    description: 'Cafe',
    unit: 'UN',
    quantity: new Prisma.Decimal('1'),
    price: new Prisma.Decimal('11.00'),
    status: 'VALIDADO',
    notes: [],
    createdAt: new Date('2026-11-29T12:00:00.000Z'),
    updatedAt: new Date('2026-11-29T12:00:00.000Z'),
    product: product(1, 'P001', 'Cafe Torrado'),
    ...overrides,
  };
}

function importRecord(
  overrides: Partial<Import> & { items: Array<ImportItem & { product: Product | null }> },
): Import & { supplier: Supplier } {
  return {
    id: 7,
    supplierId: 1,
    fileName: 'Fornecedor_1.pdf',
    fileHash: 'abc',
    fileSize: 100,
    status: 'CONCLUIDA',
    method: 'native',
    pageCount: 1,
    itemCount: overrides.items.length,
    errorMessage: null,
    inconsistencies: [],
    createdAt: new Date('2026-11-29T12:00:00.000Z'),
    updatedAt: new Date('2026-11-29T12:00:00.000Z'),
    ...overrides,
    supplier,
  };
}

describe('ComparisonsService', () => {
  let service: ComparisonsService;
  let prisma: {
    import: { findUnique: jest.Mock };
    priceRecord: { findFirst: jest.Mock; findMany: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      import: { findUnique: jest.fn() },
      priceRecord: { findFirst: jest.fn(), findMany: jest.fn() },
    };
    service = new ComparisonsService(prisma as unknown as PrismaService);
  });

  it('classifica aumento, item novo e item pendente', async () => {
    const increased = item();
    const brandNew = item({
      id: 12,
      productId: 2,
      product: product(2, 'P002', 'Acucar'),
      price: new Prisma.Decimal('5.00'),
    });
    const pending = item({ id: 13, status: 'PENDENTE', price: null });
    const ignored = item({ id: 14, status: 'IGNORADO' });

    prisma.import.findUnique.mockResolvedValueOnce(
      importRecord({ items: [increased, brandNew, pending, ignored] }),
    );
    prisma.priceRecord.findFirst
      .mockResolvedValueOnce({ price: new Prisma.Decimal('10.00') })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const result = await service.compareImport(7);

    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({
      classification: 'AUMENTOU',
      previousPrice: '10.00',
      currentPrice: '11.00',
      absoluteDifference: '1.00',
      percentageChange: '10.00',
    });
    expect(result.rows[1].classification).toBe('NOVO');
    expect(result.rows[2].classification).toBe('PENDENTE');
    expect(result.summary).toMatchObject({
      total: 3,
      validated: 2,
      pending: 1,
      increased: 1,
      newItems: 1,
    });
  });

  it('nao calcula percentual quando o preco anterior e zero', async () => {
    prisma.import.findUnique.mockResolvedValueOnce(importRecord({ items: [item()] }));
    prisma.priceRecord.findFirst.mockResolvedValueOnce({ price: new Prisma.Decimal('0.00') });

    const result = await service.compareImport(7);

    expect(result.rows[0].classification).toBe('AUMENTOU');
    expect(result.rows[0].percentageChange).toBeNull();
  });

  it('consulta somente registros anteriores a importacao e usa UN como fallback de unidade', async () => {
    prisma.import.findUnique.mockResolvedValueOnce(
      importRecord({ items: [item({ unit: null })] }),
    );
    prisma.priceRecord.findFirst.mockResolvedValueOnce({ price: new Prisma.Decimal('10.00') });

    const result = await service.compareImport(7);

    expect(prisma.priceRecord.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          productId: 1,
          supplierId: 1,
          unit: 'UN',
          importId: { lt: 7 },
        },
      }),
    );
    expect(result.rows[0].classification).toBe('AUMENTOU');
  });

  it('classifica diminuicao e manutencao', async () => {
    prisma.import.findUnique.mockResolvedValueOnce(
      importRecord({
        items: [
          item({ id: 11, price: new Prisma.Decimal('9.00') }),
          item({ id: 12, price: new Prisma.Decimal('10.00') }),
        ],
      }),
    );
    prisma.priceRecord.findFirst
      .mockResolvedValueOnce({ price: new Prisma.Decimal('10.00') })
      .mockResolvedValueOnce({ price: new Prisma.Decimal('10.00') });

    const result = await service.compareImport(7);

    expect(result.rows[0].classification).toBe('DIMINUIU');
    expect(result.rows[0].percentageChange).toBe('-10.00');
    expect(result.rows[1].classification).toBe('SEM_ALTERACAO');
    expect(result.rows[1].percentageChange).toBe('0.00');
  });

  it('lanca NotFoundException para importacao inexistente', async () => {
    prisma.import.findUnique.mockResolvedValueOnce(null);

    await expect(service.compareImport(99)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('monta historico com preco anterior por produto, fornecedor e unidade', async () => {
    const baseRecord = {
      productId: 1,
      supplierId: 1,
      unit: 'UN',
      importId: 7,
      product: product(1, 'P001', 'Cafe Torrado'),
      supplier,
    };
    prisma.priceRecord.findMany.mockResolvedValueOnce([
      {
        ...baseRecord,
        id: 1,
        price: new Prisma.Decimal('10.00'),
        recordedAt: new Date('2026-11-28T12:00:00.000Z'),
      },
      {
        ...baseRecord,
        id: 2,
        price: new Prisma.Decimal('11.00'),
        recordedAt: new Date('2026-11-29T12:00:00.000Z'),
      },
    ]);

    const result = await service.history(1, 1);

    expect(result[0]).toMatchObject({ classification: 'NOVO', previousPrice: null });
    expect(result[1]).toMatchObject({
      classification: 'AUMENTOU',
      previousPrice: '10.00',
      price: '11.00',
      percentageChange: '10.00',
    });
  });
});
