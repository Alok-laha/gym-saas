import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

type Body = Record<string, any>;

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async recordPayment(tenantId: string, body: Body) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }

    const method = String(body.method ?? 'CASH').toUpperCase();
    if (!['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'ONLINE'].includes(method)) {
      throw new BadRequestException('Payment method is invalid');
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: body.invoiceId, tenantId },
        include: { payments: true },
      });
      if (!invoice) throw new NotFoundException('Invoice not found');

      if (body.transactionReference) {
        const existing = await tx.payment.findFirst({
          where: { tenantId, transactionReference: String(body.transactionReference) },
          include: { invoice: { include: { student: true } } },
        });
        if (existing) return { payment: existing, balance: Number(invoice.outstandingAmount), duplicate: true };
      }

      const paid = invoice.payments
        .filter((payment) => payment.status !== 'FAILED' && payment.status !== 'REFUNDED')
        .reduce((total, payment) => total + Number(payment.amount), 0);
      const paidAmount = paid + amount;
      if (paidAmount > Number(invoice.amount)) {
        throw new BadRequestException('Payment amount cannot exceed the outstanding balance');
      }

      const status = method === 'ONLINE' && body.status !== 'SUCCESSFUL'
        ? 'PENDING'
        : 'SUCCESSFUL';
      const payment = await tx.payment.create({
        data: {
          tenantId,
          invoiceId: invoice.id,
          studentId: invoice.studentId,
          amount,
          method: method as any,
          status: status as any,
          transactionReference: body.transactionReference ? String(body.transactionReference) : null,
          paidOn: body.paidOn ? new Date(body.paidOn) : new Date(),
        },
      });

      if (status === 'SUCCESSFUL') {
        const outstanding = Math.max(0, Number(invoice.amount) - paidAmount);
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: paidAmount,
            outstandingAmount: outstanding,
            status: outstanding === 0
              ? 'PAID'
              : paidAmount > 0
                ? 'PARTIAL'
                : 'OPEN',
          },
        });
        await tx.student.update({
          where: { id: invoice.studentId },
          data: { lastPaidAt: payment.paidOn },
        });
        await tx.billingEvent.create({
          data: {
            tenantId,
            type: 'PAYMENT_RECEIVED',
            studentId: invoice.studentId,
            invoiceId: invoice.id,
            paymentId: payment.id,
          },
        });
      }

      return { payment, balance: Math.max(0, Number(invoice.amount) - paidAmount) };
    });
  }

  async upcoming(tenantId: string) {
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const end = new Date(today);
    end.setDate(end.getDate() + 30);
    end.setHours(23, 59, 59, 999);

    return this.prisma.invoice.findMany({
      where: {
        tenantId,
        outstandingAmount: { gt: 0 },
        status: { notIn: ['CANCELLED', 'PAID', 'REFUNDED'] },
        dueDate: { gte: today, lte: end },
      },
      include: { student: true, membership: { include: { package: true } }, enrollment: { include: { package: true } }, payments: true },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async overdue(tenantId: string) {
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    return this.prisma.invoice.findMany({
      where: {
        tenantId,
        outstandingAmount: { gt: 0 },
        status: { notIn: ['CANCELLED', 'PAID', 'REFUNDED'] },
        dueDate: { lt: today },
      },
      include: { student: true, membership: { include: { package: true } }, enrollment: { include: { package: true } }, payments: true },
      orderBy: { dueDate: 'asc' },
    });
  }
}
