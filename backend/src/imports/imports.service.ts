import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Import, ImportItem, Prisma, Product, Supplier } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { mapColumns } from './column-mapper';
import { UpdateImportItemDto } from './dto/update-import-item.dto';

interface ExtractorItem {
  page?: unknown;
  row_index?: unknown;
  columns?: unknown;
  raw_text?: unknown;
}

interface ExtractorResult {
  method?: unknown;
  pages?: unknown;
  items?: unknown;
  inconsistencies?: unknown;
}

export interface ImportSummaryResponse {
  id: number;
  supplier: { id: number; name: string };
  fileName: string;
  status: Import['status'];
  method: string | null;
  pageCount: number | null;
  itemCount: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportItemResponse {
  id: number;
  page: number | null;
  rowIndex: number | null;
  rawText: string;
  columns: string[];
  reference: string | null;
  description: string | null;
  unit: string | null;
  quantity: string | null;
  price: string | null;
  status: ImportItem['status'];
  notes: string[];
  product: { id: number; code: string; name: string } | null;
}

export interface ImportDetailResponse extends ImportSummaryResponse {
  inconsistencies: string[];
  items: ImportItemResponse[];
}

type ImportWithSupplier = Import & { supplier: Supplier };
type ImportWithRelations = ImportWithSupplier & {
  items: Array<ImportItem & { product: Product | null }>;
};

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const EXTRACTOR_TIMEOUT_MS = 120_000;
const AUTO_ASSOCIATION_NOTE = 'Produto associado automaticamente pelo historico de conferencia.';

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function normalizeInconsistencies(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const messages: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const trimmed = entry.trim();
      if (trimmed) {
        messages.push(trimmed);
      }
      continue;
    }

    if (entry && typeof entry === 'object') {
      const record = entry as { page?: unknown; row_index?: unknown; reason?: unknown };
      const reason = typeof record.reason === 'string' ? record.reason.trim() : '';
      if (!reason) {
        continue;
      }
      const page = typeof record.page === 'number' ? record.page : null;
      const rowIndex = typeof record.row_index === 'number' ? record.row_index : null;
      if (page !== null) {
        const rowSuffix = rowIndex !== null ? `, linha ${rowIndex}` : '';
        messages.push(`Pagina ${page}${rowSuffix}: ${reason}`);
      } else {
        messages.push(reason);
      }
    }
  }

  return messages;
}

function sanitizeFilename(rawName: string | undefined): string {
  const clean = basename(rawName || 'documento.pdf').trim() || 'documento.pdf';
  return clean.slice(0, 255);
}

function normalizeKeyPart(value: string | null | undefined): string {
  return (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function buildMatchKey(
  reference: string | null,
  description: string | null,
  unit: string | null,
): string | null {
  const normalizedReference = normalizeKeyPart(reference);
  const normalizedDescription = normalizeKeyPart(description);

  if (!normalizedReference && !normalizedDescription) {
    return null;
  }

  const unitPart = normalizeKeyPart(unit) || 'UN';
  if (normalizedReference && normalizedDescription) {
    return `REF:${normalizedReference}|DESC:${normalizedDescription.slice(0, 40)}|${unitPart}`;
  }

  const base = normalizedReference
    ? `REF:${normalizedReference}`
    : `DESC:${normalizedDescription.slice(0, 60)}`;

  return `${base}|${unitPart}`;
}

function toSummary(record: ImportWithSupplier): ImportSummaryResponse {
  return {
    id: record.id,
    supplier: { id: record.supplier.id, name: record.supplier.name },
    fileName: record.fileName,
    status: record.status,
    method: record.method,
    pageCount: record.pageCount,
    itemCount: record.itemCount,
    errorMessage: record.errorMessage,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toItemResponse(item: ImportItem & { product: Product | null }): ImportItemResponse {
  return {
    id: item.id,
    page: item.page,
    rowIndex: item.rowIndex,
    rawText: item.rawText,
    columns: toStringArray(item.columns),
    reference: item.reference,
    description: item.description,
    unit: item.unit,
    quantity: item.quantity ? item.quantity.toFixed(3) : null,
    price: item.price ? item.price.toFixed(2) : null,
    status: item.status,
    notes: toStringArray(item.notes),
    product: item.product
      ? { id: item.product.id, code: item.product.code, name: item.product.name }
      : null,
  };
}

function toDetail(record: ImportWithRelations): ImportDetailResponse {
  return {
    ...toSummary(record),
    inconsistencies: normalizeInconsistencies(record.inconsistencies),
    items: record.items.map(toItemResponse),
  };
}

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ImportSummaryResponse[]> {
    const records = await this.prisma.import.findMany({
      include: { supplier: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return records.map(toSummary);
  }

  async findOne(id: number): Promise<ImportDetailResponse> {
    const record = await this.prisma.import.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: {
          include: { product: true },
          orderBy: [{ page: 'asc' }, { rowIndex: 'asc' }],
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Importacao ${id} nao encontrada.`);
    }

    return toDetail(record);
  }

  async create(supplierId: number, file?: Express.Multer.File): Promise<ImportDetailResponse> {
    if (!file) {
      throw new BadRequestException('Arquivo PDF obrigatorio.');
    }
    if (!file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Arquivo PDF vazio.');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Arquivo excede o limite de 15 MB.');
    }

    const fileName = sanitizeFilename(file.originalname);
    const signature = file.buffer.subarray(0, 1024).toString('latin1').trimStart();
    if (!signature.startsWith('%PDF-')) {
      throw new BadRequestException('Formato invalido: envie um arquivo PDF.');
    }

    const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      throw new NotFoundException(`Fornecedor ${supplierId} nao encontrado.`);
    }

    const fileHash = createHash('sha256').update(file.buffer).digest('hex');

    const duplicate = await this.prisma.import.findFirst({
      where: { supplierId, fileHash, status: { notIn: ['FALHA', 'DUPLICADA'] } },
      orderBy: { id: 'desc' },
    });

    if (duplicate) {
      const message = `Arquivo ja importado para este fornecedor na importacao #${duplicate.id}.`;
      await this.prisma.import.create({
        data: {
          supplierId,
          fileName,
          fileHash,
          fileSize: file.size,
          status: 'DUPLICADA',
          errorMessage: message,
        },
      });
      throw new ConflictException(message);
    }

    let extraction: ExtractorResult;
    try {
      extraction = await this.callExtractor(file, fileName);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.import.create({
        data: {
          supplierId,
          fileName,
          fileHash,
          fileSize: file.size,
          status: 'FALHA',
          errorMessage: message,
        },
      });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new BadGatewayException(`Falha ao extrair o PDF: ${message}`);
    }

    const rawItems = Array.isArray(extraction.items) ? (extraction.items as ExtractorItem[]) : [];
    const mappings = await this.prisma.supplierItemMapping.findMany({ where: { supplierId } });
    const productByMatchKey = new Map(
      mappings.map((mapping) => [mapping.matchKey, mapping.productId]),
    );

    const items = rawItems
      .map((rawItem, index) => {
        const columns = toStringArray(rawItem.columns);
        const mapped = mapColumns(columns);
        const rawText =
          typeof rawItem.raw_text === 'string' ? rawItem.raw_text : columns.join(' | ');

        if (!rawText.trim() && columns.length === 0) {
          return null;
        }

        const matchKey = buildMatchKey(mapped.reference, mapped.description, mapped.unit);
        const autoProductId = matchKey ? (productByMatchKey.get(matchKey) ?? null) : null;

        return {
          page: typeof rawItem.page === 'number' ? rawItem.page : null,
          rowIndex: typeof rawItem.row_index === 'number' ? rawItem.row_index : index + 1,
          rawText,
          columns,
          reference: mapped.reference,
          description: mapped.description,
          unit: mapped.unit,
          quantity: mapped.quantity !== null ? new Prisma.Decimal(mapped.quantity) : null,
          price: mapped.price !== null ? new Prisma.Decimal(mapped.price) : null,
          productId: autoProductId,
          notes: autoProductId ? [...mapped.notes, AUTO_ASSOCIATION_NOTE] : mapped.notes,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const record = await this.prisma.import.create({
      data: {
        supplierId,
        fileName,
        fileHash,
        fileSize: file.size,
        status: 'EXTRAIDA',
        method: typeof extraction.method === 'string' ? extraction.method : null,
        pageCount: typeof extraction.pages === 'number' ? extraction.pages : null,
        itemCount: items.length,
        inconsistencies: normalizeInconsistencies(extraction.inconsistencies),
        items: { create: items },
      },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    return toDetail(record);
  }

  async updateItem(
    importId: number,
    itemId: number,
    dto: UpdateImportItemDto,
  ): Promise<ImportItemResponse> {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.importItem.findUnique({
        where: { id: itemId },
        include: { import: true },
      });

      if (!item || item.importId !== importId) {
        throw new NotFoundException(`Item ${itemId} nao encontrado na importacao ${importId}.`);
      }
      if (item.import.status === 'CONCLUIDA') {
        throw new ConflictException('Importacao ja concluida; itens nao podem ser alterados.');
      }

      if (dto.productId !== undefined && dto.productId !== null) {
        const product = await tx.product.findUnique({ where: { id: dto.productId } });
        if (!product) {
          throw new NotFoundException(`Produto ${dto.productId} nao encontrado.`);
        }
      }

      const productId = dto.productId !== undefined ? dto.productId : item.productId;
      const price =
        dto.price !== undefined
          ? dto.price === null
            ? null
            : new Prisma.Decimal(dto.price)
          : item.price;
      const status = dto.status ?? item.status;

      if (status === 'VALIDADO' && (productId === null || price === null || price.lte(0))) {
        throw new BadRequestException(
          'Item validado exige produto associado e preco maior que zero.',
        );
      }

      const transition = await tx.import.updateMany({
        where: {
          id: importId,
          status: { notIn: ['CONCLUIDA', 'FALHA', 'DUPLICADA'] },
        },
        data: { status: 'EM_CONFERENCIA' },
      });
      if (transition.count === 0) {
        throw new ConflictException('Importacao nao pode mais ser alterada.');
      }

      const updated = await tx.importItem.update({
        where: { id: itemId },
        data: {
          ...(dto.productId !== undefined ? { productId: dto.productId } : {}),
          ...(dto.columns !== undefined ? { columns: dto.columns } : {}),
          ...(dto.reference !== undefined ? { reference: dto.reference || null } : {}),
          ...(dto.description !== undefined ? { description: dto.description || null } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit || null } : {}),
          ...(dto.quantity !== undefined
            ? {
                quantity: dto.quantity === null ? null : new Prisma.Decimal(dto.quantity),
              }
            : {}),
          ...(dto.price !== undefined
            ? {
                price: dto.price === null ? null : new Prisma.Decimal(dto.price),
              }
            : {}),
          status,
        },
        include: { product: true },
      });

      if (
        dto.productId !== undefined &&
        updated.productId !== null &&
        updated.status !== 'IGNORADO'
      ) {
        const matchKey = buildMatchKey(updated.reference, updated.description, updated.unit);
        if (matchKey) {
          await tx.supplierItemMapping.upsert({
            where: {
              supplierId_matchKey: { supplierId: item.import.supplierId, matchKey },
            },
            create: {
              supplierId: item.import.supplierId,
              productId: updated.productId,
              matchKey,
              reference: updated.reference,
              description: updated.description,
              unit: updated.unit,
            },
            update: {
              productId: updated.productId,
              reference: updated.reference,
              description: updated.description,
              unit: updated.unit,
            },
          });
        }
      }

      return toItemResponse(updated);
    });
  }

  async complete(id: number): Promise<ImportDetailResponse> {
    await this.prisma.$transaction(async (tx) => {
      const record = await tx.import.findUnique({
        where: { id },
        include: { items: true },
      });

      if (!record) {
        throw new NotFoundException(`Importacao ${id} nao encontrada.`);
      }
      if (record.status === 'CONCLUIDA') {
        throw new ConflictException('Importacao ja concluida.');
      }
      if (record.status === 'FALHA' || record.status === 'DUPLICADA') {
        throw new BadRequestException('Importacao sem dados validos para conclusao.');
      }

      const validated = record.items.filter(
        (item) =>
          item.status === 'VALIDADO' &&
          item.productId !== null &&
          item.price !== null &&
          item.price.gt(0),
      );

      if (validated.length === 0) {
        throw new BadRequestException(
          'Valide ao menos um item com produto associado e preco maior que zero.',
        );
      }

      const transition = await tx.import.updateMany({
        where: { id, status: { in: ['EXTRAIDA', 'EM_CONFERENCIA'] } },
        data: { status: 'CONCLUIDA' },
      });
      if (transition.count === 0) {
        throw new ConflictException('Importacao ja concluida ou em estado invalido.');
      }

      for (const item of validated) {
        await tx.priceRecord.create({
          data: {
            productId: item.productId as number,
            supplierId: record.supplierId,
            importId: record.id,
            importItemId: item.id,
            reference: item.reference,
            unit: item.unit ?? 'UN',
            price: item.price as Prisma.Decimal,
          },
        });
      }
    });

    return this.findOne(id);
  }

  private async callExtractor(
    file: Express.Multer.File,
    fileName: string,
  ): Promise<ExtractorResult> {
    const baseUrl = (process.env.EXTRACTOR_URL || 'http://localhost:8000').replace(/\/$/, '');
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype || 'application/pdf' }),
      fileName,
    );

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/extract`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(EXTRACTOR_TIMEOUT_MS),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Servico extrator indisponivel: ${message}`);
    }

    if (!response.ok) {
      let detail = '';
      if (typeof response.json === 'function') {
        try {
          const payload = (await response.json()) as { detail?: unknown };
          if (typeof payload?.detail === 'string') {
            detail = payload.detail;
          }
        } catch {
          detail = '';
        }
      }

      if (response.status === 400) {
        throw new BadRequestException(detail || 'Arquivo PDF invalido.');
      }
      if (response.status === 413) {
        throw new PayloadTooLargeException(detail || 'Arquivo excede o limite de 15 MB.');
      }
      throw new Error(detail || `Servico extrator respondeu HTTP ${response.status}.`);
    }

    return (await response.json()) as ExtractorResult;
  }
}
