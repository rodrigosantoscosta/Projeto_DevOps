import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Supplier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SuppliersService } from './suppliers.service';

const supplier: Supplier = {
  id: 1,
  name: 'Distribuidora Central',
  document: '12.345.678/0001-90',
  active: true,
  createdAt: new Date('2026-11-28T12:00:00.000Z'),
  updatedAt: new Date('2026-11-28T12:00:00.000Z'),
};

function uniqueConstraintError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed on the fields: (`name`)', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('SuppliersService', () => {
  let service: SuppliersService;
  let prisma: {
    supplier: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      supplier: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new SuppliersService(prisma as unknown as PrismaService);
  });

  it('lista fornecedores ordenados por nome', async () => {
    prisma.supplier.findMany.mockResolvedValueOnce([supplier]);

    const result = await service.findAll();

    expect(prisma.supplier.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { name: 'asc' },
    });
    expect(result[0]).toMatchObject({
      name: 'Distribuidora Central',
      document: '12.345.678/0001-90',
      active: true,
    });
  });

  it('busca por nome ou documento', async () => {
    prisma.supplier.findMany.mockResolvedValueOnce([]);

    await service.findAll(' central ');

    expect(prisma.supplier.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { name: { contains: 'central', mode: 'insensitive' } },
          { document: { contains: 'central', mode: 'insensitive' } },
        ],
      },
      orderBy: { name: 'asc' },
    });
  });

  it('lanca NotFoundException ao consultar fornecedor inexistente', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(null);

    await expect(service.findOne(99)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cadastra fornecedor com documento opcional', async () => {
    prisma.supplier.create.mockResolvedValueOnce({ ...supplier, document: null });

    await service.create({ name: 'Distribuidora Central' });

    expect(prisma.supplier.create).toHaveBeenCalledWith({
      data: { name: 'Distribuidora Central', document: null, active: true },
    });
  });

  it('retorna ConflictException quando o nome ja existe', async () => {
    prisma.supplier.create.mockRejectedValueOnce(uniqueConstraintError());

    await expect(service.create({ name: 'Distribuidora Central' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('atualiza apenas os campos informados', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.supplier.update.mockResolvedValueOnce({ ...supplier, active: false });

    const result = await service.update(1, { active: false });

    expect(prisma.supplier.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { active: false },
    });
    expect(result.active).toBe(false);
  });

  it('lanca NotFoundException ao atualizar fornecedor inexistente', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(null);

    await expect(service.update(99, { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.supplier.update).not.toHaveBeenCalled();
  });

  it('remove fornecedor existente', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.supplier.delete.mockResolvedValueOnce(supplier);

    await service.remove(1);

    expect(prisma.supplier.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });

  it('lanca ConflictException ao remover fornecedor com vinculos (P2003)', async () => {
    prisma.supplier.findUnique.mockResolvedValueOnce(supplier);
    prisma.supplier.delete.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('FK violation', {
        code: 'P2003',
        clientVersion: '6.19.3',
      }),
    );

    await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictException);
  });
});
