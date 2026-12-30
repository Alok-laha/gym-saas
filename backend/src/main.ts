import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { json } from 'express';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const otpTransport = process.env.OTP_TRANSPORT ?? 'resend';
  if (!['resend', 'console'].includes(otpTransport)) {
    throw new Error('OTP_TRANSPORT must be either "resend" or "console"');
  }
  if (otpTransport === 'console' && process.env.NODE_ENV !== 'development') {
    throw new Error('Console OTP delivery is only available in development');
  }

  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: '3mb' }));
  app.enableCors({
    origin: [
      process.env.FRONTEND_URL ??
      'http://localhost:3000',
    ],
    credentials: true,
  });
  const port = Number(process.env.PORT ?? 8080);
  const host = '0.0.0.0';
    // process.env.HOST ??
    // (otpTransport === 'console' ? '127.0.0.1' : '0.0.0.0');

  await app.listen(port, host);
}
await bootstrap();
