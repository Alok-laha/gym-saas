import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { BillingService } from './billing.service.js';
import { PrismaService } from './prisma.service.js';

describe('BillingService payment reconciliation', () => {
  function makeService(invoice: any, existingPayment: any = null) {
    const tx = {
      invoice: {
        findFirst: vi.fn().mockResolvedValue(invoice),
        update: vi.fn().mockResolvedValue({}),
      },
      payment: {
        findFirst: vi.fn().mockResolvedValue(existingPayment),
        create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'payment-1', ...data })),
      },
      student: { update: vi.fn().mockResolvedValue({}) },
      billingEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    const prisma = {
      withTenant: vi.fn(async (_tenantId: string, callback: (client: typeof tx) => unknown) => callback(tx)),
    };
    return { service: new BillingService(prisma as unknown as PrismaService), tx };
  }

  it('supports partial payments and recalculates the outstanding balance', async () => {
    const { service, tx } = makeService({
      id: 'invoice-1',
      studentId: 'student-1',
      amount: 1000,
      outstandingAmount: 1000,
      payments: [],
    });
    const result = await service.recordPayment('tenant-1', { invoiceId: 'invoice-1', amount: 400, method: 'UPI' });
    expect(result.balance).toBe(600);
    expect(tx.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ paidAmount: 400, outstandingAmount: 600, status: 'PARTIAL' }),
    }));
  });

  it('marks an invoice paid after the remaining balance is collected', async () => {
    const { service, tx } = makeService({
      id: 'invoice-1',
      studentId: 'student-1',
      amount: 1000,
      outstandingAmount: 400,
      payments: [{ amount: 600, status: 'SUCCESSFUL' }],
    });
    await service.recordPayment('tenant-1', { invoiceId: 'invoice-1', amount: 400, method: 'CASH' });
    expect(tx.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ paidAmount: 1000, outstandingAmount: 0, status: 'PAID' }),
    }));
  });

  it('returns an existing payment for duplicate transaction references', async () => {
    const existing = { id: 'payment-existing', transactionReference: 'gateway-123' };
    const { service, tx } = makeService({
      id: 'invoice-1',
      studentId: 'student-1',
      amount: 1000,
      outstandingAmount: 600,
      payments: [],
    }, existing);
    const result = await service.recordPayment('tenant-1', {
      invoiceId: 'invoice-1',
      amount: 400,
      method: 'ONLINE',
      transactionReference: 'gateway-123',
    });
    expect(result).toEqual(expect.objectContaining({ duplicate: true }));
    expect(tx.payment.create).not.toHaveBeenCalled();
  });

  it('rejects payments above the outstanding balance', async () => {
    const { service } = makeService({
      id: 'invoice-1',
      studentId: 'student-1',
      amount: 100,
      outstandingAmount: 100,
      payments: [],
    });
    await expect(service.recordPayment('tenant-1', { invoiceId: 'invoice-1', amount: 101 }))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
