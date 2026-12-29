import { BadRequestException, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookup, resolveMx } from 'node:dns/promises';
import { AuthService } from './auth.service.js';
import { PrismaService } from './prisma.service.js';

vi.mock('node:dns/promises', () => ({
  lookup: vi.fn(),
  resolveMx: vi.fn().mockResolvedValue([{ exchange: 'mx.example.com', priority: 10 }]),
}));

describe('AuthService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const email = 'owner@example.com';
  const tenant = {
    id: 'tenant-1',
    name: 'Complete gym setup',
    phone: null,
    timezone: 'Asia/Kolkata',
    onboardingCompletedAt: null,
    status: 'ACTIVE',
  };
  let user: {
    id: string;
    tenantId: string;
    name: string;
    email: string;
    role: string;
    passwordHash: string | null;
    emailVerifiedAt: Date | null;
    tenant: typeof tenant;
  };
  let challenge: {
    email: string;
    codeHash: string;
    purpose: 'REGISTRATION' | 'LOGIN';
    expiresAt: Date;
    attempts: number;
  } | null;
  let prisma: Record<string, any>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let consumeOtp: ReturnType<typeof vi.fn>;
  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('OTP_TRANSPORT', 'resend');
    vi.stubEnv('RESEND_API_KEY', 'test-resend-key');
    user = {
      id: 'owner-1',
      tenantId: tenant.id,
      name: 'Gym Owner',
      email,
      role: 'OWNER',
      passwordHash: null,
      emailVerifiedAt: null,
      tenant,
    };
    challenge = null;
    consumeOtp = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      tenant: { create: vi.fn().mockResolvedValue(tenant) },
      user: {
        create: vi.fn(async ({ data }: { data: { passwordHash: string } }) => {
          user.passwordHash = data.passwordHash;
          return user;
        }),
        findUnique: vi.fn(async () => user),
        update: vi.fn(async ({ data }: { data: { emailVerifiedAt: Date } }) => {
          user.emailVerifiedAt = data.emailVerifiedAt;
          return user;
        }),
      },
      emailOtp: {
        deleteMany: consumeOtp,
      },
    };
    prisma = {
      tenant: { upsert: vi.fn() },
      user: {
        findUnique: vi.fn(async () => user.emailVerifiedAt ? user : null),
        findFirst: vi.fn(async () => user),
        delete: vi.fn(),
      },
      emailOtp: {
        upsert: vi.fn(async ({ create, update }: { create: typeof challenge; update: typeof challenge }) => {
          challenge = { ...(create ?? update)! };
        }),
        findUnique: vi.fn(async () => challenge),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    service = new AuthService(prisma as unknown as PrismaService);
  });

  it('creates a verified session only after registration email OTP verification', async () => {
    await expect(service.register({ name: 'Gym Owner', email, password: 'a-strong-password-123' }))
      .resolves.toEqual({ otpRequired: true, email });
    expect(fetchMock).toHaveBeenCalledOnce();

    const mail = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as { text: string };
    const code = mail.text.match(/\b\d{6}\b/)?.[0];
    expect(code).toBeDefined();
    const session = await service.verifyOtp({ email, code, purpose: 'registration' });
    const accessClaims = service.verifyAccessToken(session.accessToken);
    const refreshClaims = JSON.parse(Buffer.from(session.refreshToken.split('.')[1], 'base64url').toString()) as { iat: number; exp: number };

    expect(accessClaims.tenantId).toBe(tenant.id);
    expect(accessClaims.exp - accessClaims.iat).toBe(24 * 60 * 60);
    expect(refreshClaims.exp - refreshClaims.iat).toBe(48 * 60 * 60);
    expect(session.user.tenant.onboardingCompleted).toBe(false);
    expect(consumeOtp).toHaveBeenCalledOnce();

    await service.login({ email, password: 'a-strong-password-123' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prisma.emailOtp.upsert.mock.calls.at(-1)?.[0].update.purpose).toBe('LOGIN');
  });

  it('rejects invalid email syntax before querying email DNS', async () => {
    await expect(service.register({ name: 'Owner', email: 'not-an-email', password: 'a-strong-password-123' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(resolveMx).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('rejects an incorrect OTP and increments the attempt counter', async () => {
    await service.register({ name: 'Gym Owner', email, password: 'a-strong-password-123' });
    await expect(service.verifyOtp({ email, code: '000000', purpose: 'registration' }))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.emailOtp.updateMany).toHaveBeenCalledOnce();
  });

  it('prints OTPs to the backend terminal only when the explicit development transport is enabled', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('OTP_TRANSPORT', 'console');
    const warning = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(service.register({ name: 'Gym Owner', email, password: 'a-strong-password-123' }))
      .resolves.toEqual({ otpRequired: true, email });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(expect.stringMatching(/development only.*o\*\*\*@example\.com: \d{6}/));
    warning.mockRestore();
  });

  it('rejects console OTP delivery outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('OTP_TRANSPORT', 'console');
    vi.stubEnv('JWT_SECRET', 'a-production-access-secret-with-32-bytes-minimum');
    vi.stubEnv('JWT_REFRESH_SECRET', 'a-production-refresh-secret-with-32-bytes-minimum');
    service = new AuthService(prisma as unknown as PrismaService);

    await expect(service.register({ name: 'Gym Owner', email, password: 'a-strong-password-123' }))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.user.delete).toHaveBeenCalledOnce();
  });
});
