import { describe, expect, it, vi } from 'vitest';
import { MembershipService } from './membership.service.js';
import { PrismaService } from './prisma.service.js';

describe('MembershipService lifecycle', () => {
  it('creates a scheduled membership and invoice for a future start date', async () => {
    const tx = {
      membership: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'membership-1' }),
      },
      enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1' }) },
      invoice: { create: vi.fn().mockResolvedValue({ id: 'invoice-1' }) },
      student: { update: vi.fn().mockResolvedValue({}) },
      billingEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      student: { findFirst: vi.fn().mockResolvedValue({ id: 'student-1', joinedOn: null }) },
      package: { findFirst: vi.fn().mockResolvedValue({ id: 'package-1', durationDays: 30, price: 1000, discount: 100 }) },
      withTenant: vi.fn(async (_tenantId: string, callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new MembershipService(prisma as unknown as PrismaService);

    const result = await service.create('tenant-1', {
      studentId: 'student-1',
      packageId: 'package-1',
      startDate: '2099-01-01',
    });

    expect(tx.membership.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'SCHEDULED', changeType: 'NEW' }),
    }));
    expect(tx.invoice.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ amount: 900, outstandingAmount: 900 }),
    }));
    expect(result).toEqual(expect.objectContaining({ duplicate: false }));
  });

  it('does not create duplicate memberships for the same billing period', async () => {
    const existing = { id: 'membership-existing' };
    const tx = {
      membership: {
        findFirst: vi.fn().mockResolvedValue(existing),
      },
    };
    const prisma = {
      student: { findFirst: vi.fn().mockResolvedValue({ id: 'student-1', joinedOn: null }) },
      package: { findFirst: vi.fn().mockResolvedValue({ id: 'package-1', durationDays: 30, price: 1000, discount: 0 }) },
      withTenant: vi.fn(async (_tenantId: string, callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    const service = new MembershipService(prisma as unknown as PrismaService);
    const result = await service.create('tenant-1', {
      studentId: 'student-1',
      packageId: 'package-1',
      startDate: '2027-01-01',
      billingPeriodRef: 'BP-SAME',
    });
    expect(result).toEqual({ membership: existing, invoice: null, duplicate: true });
  });
});
