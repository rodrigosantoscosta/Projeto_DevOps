import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateImportDto } from './dto/create-import.dto';
import { UpdateImportItemDto } from './dto/update-import-item.dto';
import {
  ImportDetailResponse,
  ImportItemResponse,
  ImportsService,
  ImportSummaryResponse,
} from './imports.service';

@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Get()
  async findAll(): Promise<ImportSummaryResponse[]> {
    return this.importsService.list();
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number): Promise<ImportDetailResponse> {
    return this.importsService.findOne(id);
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }))
  async create(
    @Body() dto: CreateImportDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ImportDetailResponse> {
    return this.importsService.create(dto.supplierId, file);
  }

  @Patch(':importId/items/:itemId')
  async updateItem(
    @Param('importId', ParseIntPipe) importId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateImportItemDto,
  ): Promise<ImportItemResponse> {
    return this.importsService.updateItem(importId, itemId, dto);
  }

  @Post(':id/complete')
  async complete(@Param('id', ParseIntPipe) id: number): Promise<ImportDetailResponse> {
    return this.importsService.complete(id);
  }
}
