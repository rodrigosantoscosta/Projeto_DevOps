import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Supplier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';

export interface SupplierResponse {
  id: number;
  name: string;
  document: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function toSupplierResponse(supplier: Supplier): SupplierResponse {
  return {
    id: supplier.id,
    name: supplier.name,
    document: supplier.document,
    active: supplier.active,
    createdAt: supplier.createdAt.toISOString(),
    updatedAt: supplier.updatedAt.toISOString(),
  };
}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string): Promise<SupplierResponse[]> {
    const term = search?.trim();
    const where: Prisma.SupplierWhereInput = term
      ? {
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { document: { contains: term, mode: 'insensitive' } },
          ],
        }
      : {};

    const suppliers = await this.prisma.supplier.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return suppliers.map(toSupplierResponse);
  }

  async findOne(id: number): Promise<SupplierResponse> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException(`Fornecedor ${id} nao encontrado.`);
    }
    return toSupplierResponse(supplier);
  }

  async create(dto: CreateSupplierDto): Promise<SupplierResponse> {
    try {
      const supplier = await this.prisma.supplier.create({
        data: {
          name: dto.name,
          document: dto.document ? dto.document : null,
          active: dto.active ?? true,
        },
      });
      return toSupplierResponse(supplier);
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  async update(id: number, dto: UpdateSupplierDto): Promise<SupplierResponse> {
    await this.findOne(id);

    try {
      const supplier = await this.prisma.supplier.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.document !== undefined ? { document: dto.document ? dto.document : null } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
        },
      });
      return toSupplierResponse(supplier);
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  async remove(id: number): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.supplier.delete({ where: { id } });
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  private toWriteException(error: unknown): Error {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return new ConflictException('Ja existe um fornecedor com este nome.');
      }
      if (error.code === 'P2003') {
        return new ConflictException(
          'Fornecedor possui importacoes ou historico e nao pode ser removido.',
        );
      }
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
