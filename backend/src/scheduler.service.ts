import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MembershipService } from './membership.service.js';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly memberships: MembershipService) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      void this.run().catch((error) => this.logger.error('Scheduled billing task failed', error));
    }, 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async run() {
    const expired = await this.memberships.processExpired();
    const transitions = await this.memberships.processScheduled();
    return { expired, transitions };
  }
}
