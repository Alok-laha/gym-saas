import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma.service.js';

describe('AppService student package requirement', () => {
  const packageRecord = {
    id: 'package-1',
    tenantId: 'tenant-1',
    name: 'Monthly',
    durationDays: 30,
    price: 1000,
    discount: 0,
    archived: false,
  };

  function makeService(availablePackages: typeof packageRecord[]) {
    const tx = {
      student: {
        create: vi.fn().mockResolvedValue({ id: 'student-1', tenantId: 'tenant-1' }),
        findUnique: vi.fn().mockResolvedValue({ id: 'student-1' }),
      },
      enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1' }) },
      invoice: { create: vi.fn().mockResolvedValue({ id: 'invoice-1' }) },
    };
    const prisma = {
      tenant: { upsert: vi.fn() },
      package: {
        findMany: vi.fn().mockResolvedValue(availablePackages),
        findFirst: vi.fn().mockResolvedValue(availablePackages[0] ?? null),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    return { service: new AppService(prisma as unknown as PrismaService), prisma, tx };
  }

  function makeConversionService(availablePackages: typeof packageRecord[]) {
    const tx = {
      student: { update: vi.fn().mockResolvedValue({ id: 'lead-1', status: 'ACTIVE' }) },
      enrollment: { create: vi.fn().mockResolvedValue({ id: 'enrollment-1' }) },
      invoice: { create: vi.fn().mockResolvedValue({ id: 'invoice-1' }) },
    };
    const prisma = {
      tenant: { upsert: vi.fn() },
      student: { findFirst: vi.fn().mockResolvedValue({ id: 'lead-1', gender: null, lastPaidAt: null }) },
      package: {
        findMany: vi.fn().mockResolvedValue(availablePackages),
        findFirst: vi.fn().mockResolvedValue(availablePackages[0] ?? null),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    return { service: new AppService(prisma as unknown as PrismaService), prisma, tx };
  }

  const student = { name: 'Test Student', phone: '9876543210', status: 'ACTIVE' };

  it('auto-assigns the only active package to a new student', async () => {
    const { service, prisma, tx } = makeService([packageRecord]);
    await service.createStudent('tenant-1', student);

    expect(prisma.package.findFirst).toHaveBeenCalledWith({
      where: { id: packageRecord.id, tenantId: 'tenant-1', archived: false },
    });
    expect(tx.enrollment.create).toHaveBeenCalledOnce();
    expect(tx.invoice.create).toHaveBeenCalledOnce();
  });

  it('uses the selected plan start date to calculate the enrollment end date', async () => {
    const { service, tx } = makeService([packageRecord]);
    await service.createStudent('tenant-1', { ...student, startDate: '2026-12-04' });

    expect(tx.enrollment.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant-1',
        studentId: 'student-1',
        packageId: packageRecord.id,
        startDate: new Date('2026-12-04'),
        endDate: new Date('2027-01-03'),
      },
    });
  });

  it('rejects invalid plan start dates', async () => {
    const { service, tx } = makeService([packageRecord]);

    await expect(service.createStudent('tenant-1', {
      ...student,
      startDate: '2026-02-31',
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.student.create).not.toHaveBeenCalled();
  });

  it('requires a package when none is available', async () => {
    const { service } = makeService([]);
    await expect(service.createStudent('tenant-1', student)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires an explicit choice when multiple packages are available', async () => {
    const { service } = makeService([packageRecord, { ...packageRecord, id: 'package-2' }]);
    await expect(service.createStudent('tenant-1', student)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('auto-assigns the only active package when converting a lead', async () => {
    const { service, prisma, tx } = makeConversionService([packageRecord]);
    await service.convertLead('tenant-1', 'lead-1', { amountPaid: 0 });

    expect(prisma.package.findFirst).toHaveBeenCalledWith({
      where: { id: packageRecord.id, tenantId: 'tenant-1', archived: false },
    });
    expect(tx.enrollment.create).toHaveBeenCalledOnce();
    expect(tx.invoice.create).toHaveBeenCalledOnce();
  });

  it('uses the selected plan start date when converting a lead', async () => {
    const { service, tx } = makeConversionService([packageRecord]);
    await service.convertLead('tenant-1', 'lead-1', {
      amountPaid: 0,
      startDate: '2026-12-04',
    });

    expect(tx.enrollment.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'tenant-1',
        studentId: 'lead-1',
        packageId: packageRecord.id,
        startDate: new Date('2026-12-04'),
        endDate: new Date('2027-01-03'),
      },
    });
  });

  it('prevents converting a lead until a package is created', async () => {
    const { service } = makeConversionService([]);
    await expect(service.convertLead('tenant-1', 'lead-1', { amountPaid: 0 }))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('shows students whose latest plan ends within 30 days, regardless of invoice payment status', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const inRangeEnd = new Date(today);
      inRangeEnd.setDate(inRangeEnd.getDate() + 30);
      inRangeEnd.setHours(20, 0, 0, 0);
      const outOfRangeEnd = new Date(today);
      outOfRangeEnd.setDate(outOfRangeEnd.getDate() + 31);
      const records = [
        {
          id: 'student-due-soon',
          name: 'Due Soon',
          enrollments: [{ endDate: inRangeEnd }],
        },
        {
          id: 'student-paid',
          name: 'Already Paid',
          enrollments: [{ endDate: inRangeEnd }],
          invoices: [{ status: 'PAID', payments: [{ amount: 1000 }] }],
        },
        {
          id: 'student-renewed',
          name: 'Recently Renewed',
          enrollments: [
            { endDate: outOfRangeEnd },
            { endDate: inRangeEnd },
          ],
        },
      ];
      const prisma = {
        tenant: { upsert: vi.fn() },
        student: {
          findMany: vi.fn().mockResolvedValue(records),
        },
      };
      const service = new AppService(prisma as unknown as PrismaService);

      const result = await service.students('tenant-1', { dueFilter: 'upcoming' });

      expect(result.items.map((item) => item.id)).toEqual(['student-due-soon', 'student-paid']);
      expect(result.total).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses plan end dates for dashboard upcoming bills, including paid invoices', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const inRangeEnd = new Date(today);
      inRangeEnd.setDate(inRangeEnd.getDate() + 30);
      inRangeEnd.setHours(20, 0, 0, 0);
      const outOfRangeEnd = new Date(today);
      outOfRangeEnd.setDate(outOfRangeEnd.getDate() + 31);
      const records = [
        {
          id: 'student-paid',
          name: 'Already Paid',
          phone: '5550100',
          enrollments: [{
            id: 'paid-enrollment',
            endDate: inRangeEnd,
            package: { price: 1000, discount: 0 },
          }],
          invoices: [{
            enrollmentId: 'paid-enrollment',
            amount: 1000,
            status: 'PAID',
            payments: [{ amount: 1000 }],
          }],
        },
        {
          id: 'student-outside-window',
          name: 'Outside Window',
          phone: '5550101',
          enrollments: [{
            id: 'later-enrollment',
            endDate: outOfRangeEnd,
            package: { price: 1000, discount: 0 },
          }],
          invoices: [],
        },
      ];
      const prisma = {
        tenant: { upsert: vi.fn() },
        payment: { findMany: vi.fn().mockResolvedValue([]) },
        expense: { findMany: vi.fn().mockResolvedValue([]) },
        invoice: { findMany: vi.fn().mockResolvedValue([]) },
        student: {
          findMany: vi.fn()
            .mockResolvedValueOnce([{
              createdAt: new Date(),
              joinedOn: new Date(2025, 0, 1),
              status: 'ACTIVE',
            }])
            .mockResolvedValueOnce(records),
        },
      };
      const service = new AppService(prisma as unknown as PrismaService);

      const result = await service.dashboard('tenant-1');

      expect(result.upcomingBills.map((bill) => bill.studentId)).toEqual(['student-paid']);
      expect(result.newStudents).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('marks subscriptions overdue one day after the plan end date without checking the prior invoice', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    try {
      const expiredOn = new Date(2026, 11, 25, 12);
      const notOverdueYet = new Date(2026, 11, 28, 13);
      const records = [
        {
          id: 'student-overdue',
          name: 'Overdue',
          phone: '5550102',
          enrollments: [{
            id: 'expired-enrollment',
            endDate: expiredOn,
            package: { price: 1000, discount: 100 },
          }],
          invoices: [{ status: 'PAID', payments: [{ amount: 900 }] }],
        },
        {
          id: 'student-not-overdue',
          name: 'Not Overdue Yet',
          phone: '5550103',
          enrollments: [{
            id: 'recently-ended-enrollment',
            endDate: notOverdueYet,
            package: { price: 1000, discount: 100 },
          }],
          invoices: [],
        },
      ];
      const prisma = {
        tenant: { upsert: vi.fn() },
        payment: { findMany: vi.fn().mockResolvedValue([]) },
        expense: { findMany: vi.fn().mockResolvedValue([]) },
        invoice: { findMany: vi.fn().mockResolvedValue([]) },
        student: {
          findMany: vi.fn()
            .mockResolvedValueOnce([])
            .mockResolvedValueOnce(records),
        },
      };
      const service = new AppService(prisma as unknown as PrismaService);

      const result = await service.dashboard('tenant-1');

      expect(result.overdue.map((bill) => bill.studentId)).toEqual(['student-overdue']);
      expect(result.overdue[0]).toMatchObject({ amount: 900, balance: 900, status: 'OVERDUE' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not require an unpaid invoice for the overdue student filter', async () => {
    const prisma = {
      tenant: { upsert: vi.fn() },
      student: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
    };
    const service = new AppService(prisma as unknown as PrismaService);

    await service.students('tenant-1', { dueFilter: 'overdue' });

    const query = prisma.student.findMany.mock.calls[0][0];
    expect(query.where.AND).toHaveLength(2);
    expect(query.where.AND.some((filter: object) => 'invoices' in filter)).toBe(false);
  });

  it('allows editing an expense only while it belongs to the tenant current month', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T12:00:00.000Z'));
    try {
      const prisma = {
        tenant: {
          upsert: vi.fn(),
          findUnique: vi.fn().mockResolvedValue({ timezone: 'UTC' }),
        },
        expense: {
          findFirst: vi.fn().mockResolvedValue({ id: 'expense-1', spentOn: new Date('2026-12-01T00:00:00.000Z') }),
          update: vi.fn().mockResolvedValue({ id: 'expense-1' }),
        },
      };
      const service = new AppService(prisma as unknown as PrismaService);

      await service.updateExpense('tenant-1', 'expense-1', { amount: 125 });

      expect(prisma.expense.update).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects editing past-month expenses or moving an expense into a past month', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T12:00:00.000Z'));
    try {
      const prisma = {
        tenant: {
          upsert: vi.fn(),
          findUnique: vi.fn().mockResolvedValue({ timezone: 'UTC' }),
        },
        expense: {
          findFirst: vi.fn().mockResolvedValue({ id: 'expense-1', spentOn: new Date('2026-11-30T00:00:00.000Z') }),
          update: vi.fn(),
        },
      };
      const service = new AppService(prisma as unknown as PrismaService);

      await expect(service.updateExpense('tenant-1', 'expense-1', { amount: 125 }))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.expense.update).not.toHaveBeenCalled();
      prisma.expense.findFirst.mockResolvedValue({ id: 'expense-1', spentOn: new Date('2026-12-01T00:00:00.000Z') });
      await expect(service.updateExpense('tenant-1', 'expense-1', { spentOn: '2026-11-30' }))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.expense.update).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
