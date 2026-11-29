import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Import, ImportItem, Prisma, Product, Supplier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ImportsService } from './imports.service';

const supplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: null,
  active: true,
  createdAt: new Date('2026-11-28T12:00:00.000Z'),
  updatedAt: new Date('2026-11-28T12:00:00.000Z'),
};

const product: Product = {
  id: 1,
  code: 'P001',
  name: 'Cafe Torrado',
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

function pdfFile(content = '%PDF-1.4\nconteudo'): Express.Multer.File {
  const buffer = Buffer.from(content);
  return {
    fieldname: 'file',
    originalname: 'Fornecedor_1.pdf',
    encoding: '7bit',
    mimetype: 'application/pdf',
    size: buffer.length,
    buffer,
  } as Express.Multer.File;
}

function importItem(
  overrides: Partial<ImportItem> & { product?: Product | null } = {},
): ImportItem & { product?: Product | null } {
  return {
    id: 11,
    importId: 7,
    productId: null,
    page: 1,
    rowIndex: 1,
    rawText: 'REF123 | Cafe | UN | 2 | 10,50',
    columns: ['REF123', 'Cafe', 'UN', '2', '10,50'],
    reference: 'REF123',
    description: 'Cafe',
    unit: 'UN',
    quantity: new Prisma.Decimal('2'),
    price: new Prisma.Decimal('10.50'),
    status: 'PENDENTE',
    notes: [],
    createdAt: new Date('2026-11-29T12:00:00.000Z'),
    updatedAt: new Date('2026-11-29T12:00:00.000Z'),
    ...overrides,
  };
}

function importRecord(
  overrides: Partial<Import> & { items?: Array<ImportItem & { product?: Product | null }> } = {},
): Import & {
  supplier: Supplier;
  items?: Array<ImportItem & { product?: Product | null }>;
} {
  return {
    id: 7,
    supplierId: 1,
    fileName: 'Fornecedor_1.pdf',
    fileHash: 'abc',
    fileSize: 100,
    status: 'EXTRAIDA',
    method: 'native',
    pageCount: 1,
    itemCount: 1,
    errorMessage: null,
    inconsistencies: [],
    createdAt: new Date('2026-11-29T12:00:00.000Z'),
    updatedAt: new Date('2026-11-29T12:00:00.000Z'),
    supplier,
    ...overrides,
  };
}

describe('ImportsService', () => {
  let service: ImportsService;
  let prisma: {
    supplier: { findUnique: jest.Mock };
    product: { findUnique: jest.Mock };
    import: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    importItem: { findUnique: jest.Mock; update: jest.Mock };
    supplierItemMapping: { findMany: jest.Mock; upsert: jest.Mock };
    priceRecord: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      supplier: { findUnique: jest.fn() },
      product: { findUnique: jest.fn() },
      import: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      importItem: { findUnique: jest.fn(), update: jest.fn() },
      supplierItemMapping: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn(),
      },
      priceRecord: { create: jest.fn() },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      async (callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma),
    );
    service = new ImportsService(prisma as unknown as PrismaService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejeita arquivo sem assinatura PDF', async () => {
    await expect(service.create(1, pdfFile('nao e pdf'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejeita fornecedor inexistente', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(null);

    await expect(service.create(99, pdfFile())).rejects.toThrow('Fornecedor 99 nao encontrado.');
  });

  it('registra tentativa duplicada e retorna 409', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.import.findFirst.mockResolvedValueOnce({ id: 3 });
    prisma.import.create.mockResolvedValueOnce(importRecord({ status: 'DUPLICADA' }));

    await expect(service.create(1, pdfFile())).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.import.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'DUPLICADA' }),
      }),
    );
  });

  it('registra falha do extrator e retorna 502', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.import.findFirst.mockResolvedValueOnce(null);
    prisma.import.create.mockResolvedValueOnce(importRecord({ status: 'FALHA' }));
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({ ok: false, status: 503 } as Response);

    await expect(service.create(1, pdfFile())).rejects.toBeInstanceOf(BadGatewayException);
    expect(prisma.import.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FALHA' }),
      }),
    );
  });

  it('persiste itens extraidos e normaliza inconsistencias estruturadas do extrator', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.import.findFirst.mockResolvedValueOnce(null);
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        method: 'native',
        pages: 1,
        items: [
          {
            page: 1,
            row_index: 1,
            columns: ['REF123', 'Cafe Torrado 500g', 'UN', '2', '10,50'],
            raw_text: 'REF123 | Cafe Torrado 500g | UN | 2 | 10,50',
          },
        ],
        inconsistencies: [
          {
            page: 1,
            row_index: 4,
            reason: 'Linha tabular com apenas uma coluna preenchida',
          },
        ],
      }),
    } as Response);

    prisma.import.create.mockImplementationOnce(
      ({ data }: { data: Record<string, unknown> }) => {
        const items = (data.items as { create: Array<Record<string, unknown>> }).create;
        return importRecord({
          ...(data as Partial<Import>),
          items: items.map((item, index) =>
            importItem({
              id: index + 1,
              importId: 7,
              productId: null,
              page: item.page as number,
              rowIndex: item.rowIndex as number,
              rawText: item.rawText as string,
              columns: item.columns as Prisma.JsonArray,
              reference: item.reference as string,
              description: item.description as string,
              unit: item.unit as string,
              quantity: item.quantity as Prisma.Decimal,
              price: item.price as Prisma.Decimal,
              notes: item.notes as Prisma.JsonArray,
            }),
          ),
        });
      },
    );

    const result = await service.create(1, pdfFile());

    const createArgs = prisma.import.create.mock.calls[0][0] as {
      data: { items: { create: Array<Record<string, unknown>> } };
    };
    expect(createArgs.data.items.create[0]).toMatchObject({
      reference: 'REF123',
      unit: 'UN',
      description: 'Cafe Torrado 500g',
    });
    expect(result.status).toBe('EXTRAIDA');
    expect(result.itemCount).toBe(1);
    expect(result.items[0].price).toBe('10.50');
    expect(result.inconsistencies).toEqual([
      'Pagina 1, linha 4: Linha tabular com apenas uma coluna preenchida',
    ]);
  });

  it('atualiza item com produto e preco validados', async () => {
    prisma.importItem.findUnique.mockResolvedValueOnce({
      ...importItem(),
      import: importRecord(),
    });
    prisma.product.findUnique.mockResolvedValueOnce(product);
    prisma.importItem.update.mockResolvedValueOnce(
      importItem({ productId: 1, status: 'VALIDADO', product }),
    );

    const result = await service.updateItem(7, 11, {
      productId: 1,
      price: 12.5,
      status: 'VALIDADO',
    });

    expect(result.status).toBe('VALIDADO');
    expect(prisma.import.updateMany).toHaveBeenCalledWith({
      where: {
        id: 7,
        status: { notIn: ['CONCLUIDA', 'FALHA', 'DUPLICADA'] },
      },
      data: { status: 'EM_CONFERENCIA' },
    });
    expect(prisma.supplierItemMapping.upsert).toHaveBeenCalledWith({
      where: {
        supplierId_matchKey: { supplierId: 1, matchKey: 'REF:REF123|DESC:CAFE|UN' },
      },
      create: expect.objectContaining({
        supplierId: 1,
        productId: 1,
        matchKey: 'REF:REF123|DESC:CAFE|UN',
      }),
      update: expect.objectContaining({
        productId: 1,
      }),
    });
  });

  it('permite desvincular produto e limpar quantidade/preco via null', async () => {
    prisma.importItem.findUnique.mockResolvedValueOnce({
      ...importItem({ productId: 1, status: 'PENDENTE' }),
      import: importRecord({ status: 'EM_CONFERENCIA' }),
    });
    prisma.importItem.update.mockResolvedValueOnce(
      importItem({ productId: null, quantity: null, price: null, status: 'PENDENTE', product: null }),
    );

    const result = await service.updateItem(7, 11, {
      productId: null,
      quantity: null,
      price: null,
      status: 'PENDENTE',
    });

    expect(result.product).toBeNull();
    expect(result.quantity).toBeNull();
    expect(result.price).toBeNull();
    expect(prisma.supplierItemMapping.upsert).not.toHaveBeenCalled();
  });

  it('associa automaticamente produto quando existe vinculo previo para a chave comercial', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.import.findFirst.mockResolvedValueOnce(null);
    prisma.supplierItemMapping.findMany.mockResolvedValueOnce([
      {
        id: 1,
        supplierId: 1,
        productId: 1,
        matchKey: 'REF:REF123|DESC:CAFETORRADO500G|UN',
        reference: 'REF123',
        description: 'Cafe Torrado 500g',
        unit: 'UN',
      },
    ]);
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        method: 'native',
        pages: 1,
        items: [
          {
            page: 1,
            row_index: 1,
            columns: ['REF123', 'Cafe Torrado 500g', 'UN', '2', '10,50'],
            raw_text: 'REF123 | Cafe Torrado 500g | UN | 2 | 10,50',
          },
        ],
        inconsistencies: [],
      }),
    } as Response);

    prisma.import.create.mockImplementationOnce(
      ({ data }: { data: Record<string, unknown> }) => {
        const items = (data.items as { create: Array<Record<string, unknown>> }).create;
        return importRecord({
          ...(data as Partial<Import>),
          items: items.map((item, index) =>
            importItem({
              id: index + 1,
              importId: 7,
              productId: (item.productId as number | null) ?? null,
              product: item.productId ? product : null,
              page: item.page as number,
              rowIndex: item.rowIndex as number,
              rawText: item.rawText as string,
              columns: item.columns as Prisma.JsonArray,
              reference: item.reference as string,
              description: item.description as string,
              unit: item.unit as string,
              quantity: item.quantity as Prisma.Decimal,
              price: item.price as Prisma.Decimal,
              notes: item.notes as Prisma.JsonArray,
            }),
          ),
        });
      },
    );

    const result = await service.create(1, pdfFile());

    expect(result.items[0].product?.id).toBe(1);
    expect(result.items[0].status).toBe('PENDENTE');
    expect(result.items[0].notes).toContain(
      'Produto associado automaticamente pelo historico de conferencia.',
    );
  });

  it('mantem item sem produto associado quando nao ha vinculo previo (nao reconhecido)', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.import.findFirst.mockResolvedValueOnce(null);
    prisma.supplierItemMapping.findMany.mockResolvedValueOnce([]);
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        method: 'native',
        pages: 1,
        items: [
          {
            page: 1,
            row_index: 1,
            columns: ['NOVO99', 'Produto Desconhecido', 'CX', '1', '25,00'],
            raw_text: 'NOVO99 | Produto Desconhecido | CX | 1 | 25,00',
          },
        ],
        inconsistencies: [],
      }),
    } as Response);

    prisma.import.create.mockImplementationOnce(
      ({ data }: { data: Record<string, unknown> }) => {
        const items = (data.items as { create: Array<Record<string, unknown>> }).create;
        return importRecord({
          ...(data as Partial<Import>),
          items: items.map((item, index) =>
            importItem({
              id: index + 1,
              importId: 7,
              productId: (item.productId as number | null) ?? null,
              product: null,
              page: item.page as number,
              rowIndex: item.rowIndex as number,
              rawText: item.rawText as string,
              columns: item.columns as Prisma.JsonArray,
              reference: item.reference as string,
              description: item.description as string,
              unit: item.unit as string,
              quantity: item.quantity as Prisma.Decimal,
              price: item.price as Prisma.Decimal,
              notes: item.notes as Prisma.JsonArray,
            }),
          ),
        });
      },
    );

    const result = await service.create(1, pdfFile());

    expect(result.items[0].product).toBeNull();
    expect(result.items[0].status).toBe('PENDENTE');
  });

  it('exige produto e preco para marcar item como validado', async () => {
    prisma.importItem.findUnique.mockResolvedValueOnce({
      ...importItem({ price: null }),
      import: importRecord(),
    });

    await expect(service.updateItem(7, 11, { status: 'VALIDADO' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('nao permite alterar item de importacao concluida', async () => {
    prisma.importItem.findUnique.mockResolvedValueOnce({
      ...importItem(),
      import: importRecord({ status: 'CONCLUIDA' }),
    });

    await expect(service.updateItem(7, 11, { price: 10 })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('conclui importacao criando historico de precos', async () => {
    const validatedItem = importItem({ productId: 1, status: 'VALIDADO' });
    prisma.import.findUnique
      .mockResolvedValueOnce({ ...importRecord(), items: [validatedItem] })
      .mockResolvedValueOnce({
        ...importRecord({ status: 'CONCLUIDA' }),
        items: [{ ...validatedItem, product }],
        inconsistencies: [],
      });

    const result = await service.complete(7);

    expect(prisma.priceRecord.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        productId: 1,
        supplierId: 1,
        importId: 7,
        importItemId: 11,
        unit: 'UN',
      }),
    });
    expect(prisma.import.updateMany).toHaveBeenCalledWith({
      where: { id: 7, status: { in: ['EXTRAIDA', 'EM_CONFERENCIA'] } },
      data: { status: 'CONCLUIDA' },
    });
    expect(result.status).toBe('CONCLUIDA');
  });

  it('rejeita conclusao concorrente quando transicao atomica nao afeta linhas', async () => {
    const validatedItem = importItem({ productId: 1, status: 'VALIDADO' });
    prisma.import.findUnique.mockResolvedValueOnce({ ...importRecord(), items: [validatedItem] });
    prisma.import.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.complete(7)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.priceRecord.create).not.toHaveBeenCalled();
  });

  it('nao conclui importacao sem itens validados', async () => {
    prisma.import.findUnique.mockResolvedValueOnce({ ...importRecord(), items: [importItem()] });

    await expect(service.complete(7)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.priceRecord.create).not.toHaveBeenCalled();
  });
});
