import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET) is public', () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', service: 'gym-saas-backend' });
  });

  it('does not trust a caller-supplied tenant header for protected routes', () => {
    return request(app.getHttpServer())
      .get('/students')
      .set('x-tenant-id', 'another-gym')
      .expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
