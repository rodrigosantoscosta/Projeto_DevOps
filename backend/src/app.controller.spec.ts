import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

describe('AppController', () => {
  let controller: AppController;
  let prismaService: { checkConnection: jest.Mock<Promise<boolean>, []> };

  beforeEach(async () => {
    prismaService = {
      checkConnection: jest.fn(),
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: prismaService,
        },
      ],
    }).compile();

    controller = moduleRef.get<AppController>(AppController);
  });

  it('retorna status ok e database up sem expor URLs internas quando PostgreSQL responde', async () => {
    prismaService.checkConnection.mockResolvedValueOnce(true);

    const result = await controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('backend');
    expect(result.database).toBe('up');
    expect(result).not.toHaveProperty('extractorUrl');
    expect(Date.parse(result.timestamp)).not.toBeNaN();
  });

  it('lanca ServiceUnavailableException (503) quando PostgreSQL falha', async () => {
    prismaService.checkConnection.mockResolvedValueOnce(false);

    try {
      await controller.getHealth();
      throw new Error('Era esperado ServiceUnavailableException');
    } catch (error) {
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      const response = (error as ServiceUnavailableException).getResponse();
      expect(response).toMatchObject({
        status: 'degraded',
        service: 'backend',
        database: 'degraded',
      });
    }
  });

  it('retorna metadados dos modulos em /api/info', () => {
    const info = controller.getInfo();

    expect(info.version).toBe('0.1.0');
    expect(info.modules).toEqual(['products', 'suppliers', 'imports', 'comparisons']);
  });
});
