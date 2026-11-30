import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from './products.service';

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

function uniqueConstraintError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`code`)', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('ProductsService', () => {
  let service: ProductsService;
  let prisma: {
    product: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      product: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new ProductsService(prisma as unknown as PrismaService);
  });

  it('lista produtos ordenados por nome e serializa precos com duas casas', async () => {
    prisma.product.findMany.mockResolvedValueOnce([product]);

    const result = await service.findAll();

    expect(prisma.product.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { name: 'asc' },
    });
    expect(result).toEqual([
      {
        id: 1,
        code: 'P001',
        name: 'Cafe Torrado',
        category: 'Bebidas',
        unit: 'UN',
        purchasePrice: '10.00',
        salePrice: '15.50',
        currentStock: 10,
        minStock: 2,
        active: true,
        createdAt: '2026-11-28T12:00:00.000Z',
        updatedAt: '2026-11-28T12:00:00.000Z',
      },
    ]);
  });

  it('busca por codigo ou nome sem diferenciar maiusculas', async () => {
    prisma.product.findMany.mockResolvedValueOnce([]);

    await service.findAll('  cafe ');

    expect(prisma.product.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { code: { contains: 'cafe', mode: 'insensitive' } },
          { name: { contains: 'cafe', mode: 'insensitive' } },
        ],
      },
      orderBy: { name: 'asc' },
    });
  });

  it('lanca NotFoundException ao consultar produto inexistente', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);

    await expect(service.findOne(99)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cadastra produto convertendo precos para Decimal', async () => {
    prisma.product.create.mockResolvedValueOnce(product);

    const result = await service.create({
      code: 'P001',
      name: 'Cafe Torrado',
      category: 'Bebidas',
      unit: 'UN',
      purchasePrice: 10,
      salePrice: 15.5,
      currentStock: 10,
      minStock: 2,
    });

    const createArgs = prisma.product.create.mock.calls[0][0] as {
      data: { purchasePrice: Prisma.Decimal; salePrice: Prisma.Decimal; active: boolean };
    };
    expect(createArgs.data.purchasePrice.toFixed(2)).toBe('10.00');
    expect(createArgs.data.salePrice.toFixed(2)).toBe('15.50');
    expect(createArgs.data.active).toBe(true);
    expect(result.code).toBe('P001');
  });

  it('retorna ConflictException quando o codigo ja existe', async () => {
    prisma.product.create.mockRejectedValueOnce(uniqueConstraintError());

    await expect(
      service.create({
        code: 'P001',
        name: 'Cafe Torrado',
        category: 'Bebidas',
        unit: 'UN',
        purchasePrice: 10,
        salePrice: 15.5,
        currentStock: 10,
        minStock: 2,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('atualiza apenas os campos informados', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(product);
    prisma.product.update.mockResolvedValueOnce({ ...product, name: 'Cafe Especial' });

    const result = await service.update(1, { name: 'Cafe Especial' });

    const updateArgs = prisma.product.update.mock.calls[0][0] as {
      where: { id: number };
      data: Record<string, unknown>;
    };
    expect(updateArgs.where).toEqual({ id: 1 });
    expect(updateArgs.data).toEqual({ name: 'Cafe Especial' });
    expect(result.name).toBe('Cafe Especial');
  });

  it('lanca NotFoundException ao atualizar produto inexistente', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);

    await expect(service.update(99, { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.product.update).not.toHaveBeenCalled();
  });

  it('remove produto existente', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(product);
    prisma.product.delete.mockResolvedValueOnce(product);

    await service.remove(1);

    expect(prisma.product.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('lanca NotFoundException ao remover produto inexistente', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(null);

    await expect(service.remove(99)).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.product.delete).not.toHaveBeenCalled();
  });

  it('lanca ConflictException ao remover produto com vinculos (P2003)', async () => {
    prisma.product.findUnique.mockResolvedValueOnce(product);
    prisma.product.delete.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('FK violation', {
        code: 'P2003',
        clientVersion: '6.19.3',
      }),
    );

    await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictException);
  });
});
