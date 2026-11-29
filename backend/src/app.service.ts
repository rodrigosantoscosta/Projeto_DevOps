import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: 'backend';
  database: 'up' | 'degraded';
  timestamp: string;
}

export interface ApiInfoResponse {
  name: string;
  version: string;
  modules: string[];
}

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  async getHealth(): Promise<HealthResponse> {
    const dbConnected = await this.prisma.checkConnection();
    return {
      status: dbConnected ? 'ok' : 'degraded',
      service: 'backend',
      database: dbConnected ? 'up' : 'degraded',
      timestamp: new Date().toISOString(),
    };
  }

  getInfo(): ApiInfoResponse {
    return {
      name: 'Sistema de Monitoramento de Precos, Estoque e Compras',
      version: '0.1.0',
      modules: ['products', 'suppliers', 'imports', 'comparisons'],
    };
  }
}
