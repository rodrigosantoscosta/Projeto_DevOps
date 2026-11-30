import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiInfoResponse, AppService, HealthResponse } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('health')
  async getHealth(): Promise<HealthResponse> {
    const health = await this.appService.getHealth();
    if (health.database !== 'up') {
      throw new ServiceUnavailableException(health);
    }
    return health;
  }

  @Get('info')
  getInfo(): ApiInfoResponse {
    return this.appService.getInfo();
  }
}
