import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

export interface ProductResponse {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: string;
  salePrice: string;
  currentStock: number;
  minStock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function toProductResponse(product: Product): ProductResponse {
  return {
    id: product.id,
    code: product.code,
    name: product.name,
    category: product.category,
    unit: product.unit,
    purchasePrice: product.purchasePrice.toFixed(2),
    salePrice: product.salePrice.toFixed(2),
    currentStock: product.currentStock,
    minStock: product.minStock,
    active: product.active,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(search?: string): Promise<ProductResponse[]> {
    const term = search?.trim();
    const where: Prisma.ProductWhereInput = term
      ? {
          OR: [
            { code: { contains: term, mode: 'insensitive' } },
            { name: { contains: term, mode: 'insensitive' } },
          ],
        }
      : {};

    const products = await this.prisma.product.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return products.map(toProductResponse);
  }

  async findOne(id: number): Promise<ProductResponse> {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) {
      throw new NotFoundException(`Produto ${id} nao encontrado.`);
    }
    return toProductResponse(product);
  }

  async create(dto: CreateProductDto): Promise<ProductResponse> {
    try {
      const product = await this.prisma.product.create({
        data: {
          code: dto.code,
          name: dto.name,
          category: dto.category,
          unit: dto.unit,
          purchasePrice: new Prisma.Decimal(dto.purchasePrice),
          salePrice: new Prisma.Decimal(dto.salePrice),
          currentStock: dto.currentStock,
          minStock: dto.minStock,
          active: dto.active ?? true,
        },
      });
      return toProductResponse(product);
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  async update(id: number, dto: UpdateProductDto): Promise<ProductResponse> {
    await this.findOne(id);

    try {
      const product = await this.prisma.product.update({
        where: { id },
        data: {
          ...(dto.code !== undefined ? { code: dto.code } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.purchasePrice !== undefined
            ? { purchasePrice: new Prisma.Decimal(dto.purchasePrice) }
            : {}),
          ...(dto.salePrice !== undefined
            ? { salePrice: new Prisma.Decimal(dto.salePrice) }
            : {}),
          ...(dto.currentStock !== undefined ? { currentStock: dto.currentStock } : {}),
          ...(dto.minStock !== undefined ? { minStock: dto.minStock } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
        },
      });
      return toProductResponse(product);
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  async remove(id: number): Promise<void> {
    await this.findOne(id);
    try {
      await this.prisma.product.delete({ where: { id } });
    } catch (error) {
      throw this.toWriteException(error);
    }
  }

  private toWriteException(error: unknown): Error {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return new ConflictException('Ja existe um produto com este codigo.');
      }
      if (error.code === 'P2003') {
        return new ConflictException(
          'Produto possui historico ou vinculos e nao pode ser removido.',
        );
      }
    }
    return error instanceof Error ? error : new Error(String(error));
  }
}
