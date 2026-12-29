import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma.service.js';
import { MembershipService } from './membership.service.js';
import { BillingService } from './billing.service.js';
import { SchedulerService } from './scheduler.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, PrismaService, MembershipService, BillingService, SchedulerService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('health', () => {
    it('returns service status', () => {
      expect(appController.health()).toEqual({
        status: 'ok',
        service: 'gym-saas-backend',
      });
    });
  });

});
