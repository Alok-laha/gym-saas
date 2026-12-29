import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import { lookup, resolveMx } from 'node:dns/promises';
import { PrismaService } from './prisma.service.js';

const ACCESS_SECONDS = 24 * 60 * 60;
const REFRESH_SECONDS = 48 * 60 * 60;
const OTP_SECONDS = 10 * 60;
const MAX_OTP_ATTEMPTS = 5;
const dummyPasswordHash = hashSecret('not-a-real-password');

export type OtpPurpose = 'REGISTRATION' | 'LOGIN';

export interface AuthClaims {
  sub: string;
  tenantId: string;
  email: string;
  role: string;
  typ: 'access' | 'refresh';
  iat: number;
  exp: number;
}

function hashSecret(secret: string, salt = randomBytes(16).toString('base64url')) {
  return `scrypt$${salt}$${scryptSync(secret, salt, 64).toString('base64url')}`;
}

function matchesSecret(secret: string, encoded: string | null | undefined) {
  if (!encoded) return false;
  const [algorithm, salt, digest] = encoded.split('$');
  if (algorithm !== 'scrypt' || !salt || !digest) return false;
  const expected = Buffer.from(digest, 'base64url');
  if (expected.length !== 64) return false;
  const actual = scryptSync(secret, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function normalizeEmail(value: unknown) {
  if (typeof value !== 'string') throw new BadRequestException('Enter a valid email address');
  const email = value.trim().toLowerCase();
  const [local, domain, extra] = email.split('@');
  if (
    extra !== undefined ||
    !local ||
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
    !domain ||
    domain.length > 253 ||
    !domain.includes('.') ||
    domain.split('.').some((label) => !/^(?!-)[a-z0-9-]{1,63}(?<!-)$/i.test(label))
  ) {
    throw new BadRequestException('Enter a valid email address');
  }
  return email;
}

async function assertEmailDomainExists(email: string) {
  const domain = email.slice(email.lastIndexOf('@') + 1);
  try {
    const records = await resolveMx(domain);
    if (records.length) return;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (!['ENODATA', 'ENOTFOUND'].includes(code ?? '')) {
      throw new ServiceUnavailableException('Email domain validation is temporarily unavailable');
    }
  }
  try {
    await lookup(domain);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOTFOUND' || code === 'ENODATA') {
      throw new BadRequestException('Email domain does not exist');
    }
    throw new ServiceUnavailableException('Email domain validation is temporarily unavailable');
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessSecret: string;
  private readonly refreshSecret: string;

  constructor(private readonly prisma: PrismaService) {
    const developmentSecret = randomBytes(48).toString('base64url');
    this.accessSecret = process.env.JWT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : developmentSecret);
    this.refreshSecret = process.env.JWT_REFRESH_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : randomBytes(48).toString('base64url'));
  }

  async register(body: Record<string, unknown>) {
    this.ensureSigningSecrets();
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.length < 2 || name.length > 100) throw new BadRequestException('Name must be between 2 and 100 characters');
    if (password.length < 12 || password.length > 128) {
      throw new BadRequestException('Password must be between 12 and 128 characters');
    }
    await assertEmailDomainExists(email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('An account already exists for this email. Please sign in.');

    let userId: string;
    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.tenant.create({ data: { name: 'Complete gym setup' } });
        return tx.user.create({
          data: {
            tenantId: tenant.id,
            name,
            email,
            passwordHash: hashSecret(password),
            role: 'OWNER',
          },
          include: { tenant: true },
        });
      });
      userId = user.id;
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new BadRequestException('An account already exists for this email. Please sign in.');
      }
      throw error;
    }
    try {
      await this.issueOtp(email, 'REGISTRATION');
    } catch (error) {
      await this.prisma.user.delete({ where: { id: userId } });
      throw error;
    }
    return { otpRequired: true, email };
  }

  async login(body: Record<string, unknown>) {
    this.ensureSigningSecrets();
    const email = normalizeEmail(body.email);
    const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';
    await assertEmailDomainExists(email);
    const user = await this.prisma.user.findUnique({ where: { email }, include: { tenant: true } });
    const passwordMatches = matchesSecret(password, user?.passwordHash ?? dummyPasswordHash);
    if (!user || !passwordMatches || !user.passwordHash) {
      throw new UnauthorizedException('Email or password is incorrect');
    }
    if (user.tenant.status !== 'ACTIVE') throw new UnauthorizedException('This gym account is not active');
    const purpose = user.emailVerifiedAt ? 'LOGIN' : 'REGISTRATION';
    await this.issueOtp(email, purpose);
    return { otpRequired: true, email, purpose: purpose.toLowerCase() };
  }

  async verifyOtp(body: Record<string, unknown>) {
    this.ensureSigningSecrets();
    const email = normalizeEmail(body.email);
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const purpose = body.purpose === 'registration' ? 'REGISTRATION' : body.purpose === 'login' ? 'LOGIN' : null;
    if (!purpose || !/^\d{6}$/.test(code)) throw new BadRequestException('Enter the six-digit email code');
    const challenge = await this.prisma.emailOtp.findUnique({ where: { email } });
    if (!challenge || challenge.purpose !== purpose || challenge.expiresAt <= new Date() || challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw new UnauthorizedException('This code has expired or is no longer valid. Request a new one.');
    }
    if (!matchesSecret(code, challenge.codeHash)) {
      await this.prisma.emailOtp.updateMany({
        where: { email, purpose, expiresAt: { gt: new Date() }, attempts: { lt: MAX_OTP_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      throw new UnauthorizedException('The email code is incorrect');
    }

    const user = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.emailOtp.deleteMany({
        where: {
          email,
          purpose,
          codeHash: challenge.codeHash,
          expiresAt: { gt: new Date() },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
      });
      if (consumed.count !== 1) throw new UnauthorizedException('This code has already been used');
      const account = await tx.user.findUnique({ where: { email }, include: { tenant: true } });
      if (!account || !account.passwordHash || account.tenant.status !== 'ACTIVE') {
        throw new UnauthorizedException('This account is not available');
      }
      if (purpose === 'REGISTRATION') {
        return tx.user.update({
          where: { id: account.id },
          data: { emailVerifiedAt: account.emailVerifiedAt ?? new Date() },
          include: { tenant: true },
        });
      }
      if (!account.emailVerifiedAt) throw new UnauthorizedException('Verify your email before signing in');
      return account;
    });

    const tokens = this.createTokens(user);
    return {
      ...tokens,
      user: this.publicUser(user),
    };
  }

  async refresh(rawToken: string | undefined) {
    this.ensureSigningSecrets();
    const claims = this.verifyToken(rawToken, 'refresh');
    const user = await this.prisma.user.findFirst({
      where: { id: claims.sub, tenantId: claims.tenantId, email: claims.email, emailVerifiedAt: { not: null } },
      include: { tenant: true },
    });
    if (!user || user.tenant.status !== 'ACTIVE') throw new UnauthorizedException('Sign in again to continue');
    return { accessToken: this.signToken(user, 'access', ACCESS_SECONDS, this.accessSecret) };
  }

  async currentUser(claims: AuthClaims) {
    const user = await this.prisma.user.findFirst({
      where: { id: claims.sub, tenantId: claims.tenantId, emailVerifiedAt: { not: null } },
      include: { tenant: true },
    });
    if (!user || user.tenant.status !== 'ACTIVE') throw new UnauthorizedException('Sign in again to continue');
    return this.publicUser(user);
  }

  verifyAccessToken(token: string | undefined) {
    return this.verifyToken(token, 'access');
  }

  accessMaxAge() {
    return ACCESS_SECONDS * 1000;
  }

  refreshMaxAge() {
    return REFRESH_SECONDS * 1000;
  }

  private async issueOtp(email: string, purpose: OtpPurpose) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.emailOtp.upsert({
      where: { email },
      create: {
        email,
        purpose,
        codeHash: hashSecret(code),
        expiresAt: new Date(Date.now() + OTP_SECONDS * 1000),
      },
      update: {
        purpose,
        codeHash: hashSecret(code),
        expiresAt: new Date(Date.now() + OTP_SECONDS * 1000),
        attempts: 0,
        createdAt: new Date(),
      },
    });
    try {
      await this.sendOtp(email, code);
    } catch (error) {
      await this.prisma.emailOtp.deleteMany({ where: { email } });
      throw error;
    }
  }

  private async sendOtp(email: string, code: string) {
    const transport = process.env.OTP_TRANSPORT ?? 'resend';
    if (transport === 'console') {
      if (process.env.NODE_ENV !== 'development') {
        throw new ServiceUnavailableException('Console OTP delivery is only available in development');
      }
      const maskedEmail = email.replace(/^(.).+(@.*)$/, '$1***$2');
      this.logger.warn(`[development only] Email OTP for ${maskedEmail}: ${code}`);
      return;
    }
    if (transport !== 'resend') {
      throw new ServiceUnavailableException('OTP_TRANSPORT must be either "resend" or "console"');
    }
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new ServiceUnavailableException('Email delivery is not configured');
    const from = process.env.RESEND_FROM_EMAIL ?? 'Gym SaaS <onboarding@resend.dev>';
    if (process.env.NODE_ENV === 'production' && !process.env.RESEND_FROM_EMAIL) {
      throw new ServiceUnavailableException('A verified Resend sender address is not configured');
    }
    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Your Gym SaaS sign-in code',
          text: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
          html: `<p>Your Gym SaaS verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>`,
        }),
      });
    } catch {
      throw new ServiceUnavailableException('Email could not be sent. Please try again shortly.');
    }
    if (!response.ok) throw new ServiceUnavailableException('Email could not be sent. Please check the email service configuration.');
  }

  private createTokens(user: { id: string; tenantId: string; email: string; role: string }) {
    this.ensureSigningSecrets();
    return {
      accessToken: this.signToken(user, 'access', ACCESS_SECONDS, this.accessSecret),
      refreshToken: this.signToken(user, 'refresh', REFRESH_SECONDS, this.refreshSecret),
    };
  }

  private ensureSigningSecrets() {
    if (Buffer.byteLength(this.accessSecret) < 32 || Buffer.byteLength(this.refreshSecret) < 32) {
      throw new ServiceUnavailableException('JWT signing secrets must each contain at least 32 bytes');
    }
  }

  private signToken(user: { id: string; tenantId: string; email: string; role: string }, typ: AuthClaims['typ'], ttl: number, secret: string) {
    if (!secret) throw new ServiceUnavailableException('JWT signing secrets are not configured');
    const now = Math.floor(Date.now() / 1000);
    const payload: AuthClaims = {
      sub: user.id,
      tenantId: user.tenantId,
      email: user.email,
      role: user.role,
      typ,
      iat: now,
      exp: now + ttl,
    };
    const unsigned = `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
    const key = typ === 'access' ? this.accessSecret : this.refreshSecret;
    const signature = createHmac('sha256', key).update(unsigned).digest('base64url');
    return `${unsigned}.${signature}`;
  }

  private verifyToken(token: string | undefined, expectedType: AuthClaims['typ']): AuthClaims {
    this.ensureSigningSecrets();
    const secret = expectedType === 'access' ? this.accessSecret : this.refreshSecret;
    if (!secret || !token) throw new UnauthorizedException('Sign in again to continue');
    const parts = token.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Sign in again to continue');
    const unsigned = `${parts[0]}.${parts[1]}`;
    const expected = createHmac('sha256', secret).update(unsigned).digest();
    const actual = Buffer.from(parts[2], 'base64url');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new UnauthorizedException('Sign in again to continue');
    }
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as { alg?: string };
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as AuthClaims;
      const now = Math.floor(Date.now() / 1000);
      if (
        header.alg !== 'HS256' ||
        claims.typ !== expectedType ||
        !claims.sub ||
        !claims.tenantId ||
        !claims.email ||
        !Number.isInteger(claims.exp) ||
        claims.exp <= now
      ) {
        throw new Error('Invalid JWT claims');
      }
      return claims;
    } catch {
      throw new UnauthorizedException('Sign in again to continue');
    }
  }

  private publicUser(user: {
    id: string;
    name: string;
    email: string;
    role: string;
    tenant: {
      id: string;
      name: string;
      phone: string | null;
      timezone: string;
      onboardingCompletedAt: Date | null;
    };
  }) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        phone: user.tenant.phone,
        timezone: user.tenant.timezone,
        onboardingCompleted: Boolean(user.tenant.onboardingCompletedAt),
      },
    };
  }
}
