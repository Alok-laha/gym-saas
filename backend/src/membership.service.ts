import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

type Body = Record<string, any>;

@Injectable()
export class MembershipService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string) {
    return this.prisma.membership.findMany({
      where: { tenantId },
      include: { student: true, package: true, invoices: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listTransitions(tenantId: string) {
    return this.prisma.membershipTransition.findMany({
      where: { tenantId },
      include: { student: true, currentMembership: true, newPackage: true, scheduledMembership: true },
      orderBy: { effectiveDate: 'asc' },
    });
  }

  private endDate(startDate: Date, durationDays: number) {
    return new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000);
  }

  private parseDate(value: unknown, fallback = new Date()) {
    if (value === undefined || value === null || value === '') return fallback;
    const date = typeof value === 'string' || value instanceof Date ? new Date(value as any) : null;
    if (!date || Number.isNaN(date.getTime())) throw new BadRequestException('Membership date is invalid');
    return date;
  }

  async create(tenantId: string, body: Body) {
    const [student, pkg] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: body.studentId, tenantId } }),
      this.prisma.package.findFirst({ where: { id: body.packageId, tenantId, archived: false, isActive: true } }),
    ]);
    if (!student) throw new NotFoundException('Student not found');
    if (!pkg) throw new NotFoundException('Active package not found');

    const startDate = this.parseDate(body.startDate);
    const endDate = this.endDate(startDate, pkg.durationDays);
    const amount = Math.max(0, Number(pkg.price) - Number(pkg.discount));
    const billingPeriodRef = body.billingPeriodRef
      ? String(body.billingPeriodRef)
      : `BP-${student.id}-${startDate.toISOString().slice(0, 10)}`;

    return this.prisma.withTenant(tenantId, async (tx) => {
      const duplicate = await tx.membership.findFirst({ where: { tenantId, billingPeriodRef } });
      if (duplicate) return { membership: duplicate, invoice: null, duplicate: true };

      const membership = await tx.membership.create({
        data: {
          tenantId,
          studentId: student.id,
          packageId: pkg.id,
          startDate,
          endDate,
          status: startDate > new Date() ? 'SCHEDULED' : 'ACTIVE',
          changeType: 'NEW',
          autoRenew: body.autoRenew === true,
          billingPeriodRef,
        },
      });
      const enrollment = await tx.enrollment.create({
        data: { tenantId, studentId: student.id, packageId: pkg.id, startDate, endDate },
      });
      const invoiceNumber = body.invoiceNumber ?? `INV-${membership.id}`;
      const invoice = await tx.invoice.create({
        data: {
          tenantId,
          studentId: student.id,
          enrollmentId: enrollment.id,
          membershipId: membership.id,
          invoiceNumber,
          invoiceDate: new Date(),
          amount,
          paidAmount: 0,
          outstandingAmount: amount,
          dueDate: body.dueDate ? this.parseDate(body.dueDate) : startDate,
          status: 'OPEN',
        },
      });
      await tx.student.update({
        where: { id: student.id },
        data: { tenantId, status: 'ACTIVE', joinedOn: student.joinedOn ?? startDate },
      });
      await tx.billingEvent.create({
        data: {
          tenantId,
          type: 'INVOICE_GENERATED',
          studentId: student.id,
          membershipId: membership.id,
          invoiceId: invoice.id,
        },
      });
      return { membership, invoice, duplicate: false };
    });
  }

  async renew(tenantId: string, membershipId: string, body: Body) {
    const current = await this.prisma.membership.findFirst({
      where: { id: membershipId, tenantId },
      include: { student: true },
    });
    if (!current) throw new NotFoundException('Membership not found');

    const pkg = await this.prisma.package.findFirst({
      where: { id: body.packageId ?? current.packageId, tenantId, archived: false, isActive: true },
    });
    if (!pkg) throw new NotFoundException('Active package not found');

    const startDate = this.parseDate(body.startDate, new Date(current.endDate.getTime() + 24 * 60 * 60 * 1000));
    return this.create(tenantId, {
      studentId: current.studentId,
      packageId: pkg.id,
      startDate,
      dueDate: body.dueDate ?? startDate,
      autoRenew: body.autoRenew ?? current.autoRenew,
      billingPeriodRef: body.billingPeriodRef
        ?? `RENEW-${membershipId}-${startDate.toISOString().slice(0, 10)}`,
    }).then(async (result) => {
      if (!result.duplicate) {
        await this.prisma.membership.update({
          where: { id: result.membership.id },
          data: { previousMembershipId: membershipId, changeType: 'RENEWAL' },
        });
        await this.prisma.billingEvent.create({
          data: {
            tenantId,
            type: 'MEMBERSHIP_RENEWED',
            studentId: current.studentId,
            membershipId: result.membership.id,
          },
        });
      }
      return result;
    });
  }

  async transition(tenantId: string, membershipId: string, body: Body) {
    const current = await this.prisma.membership.findFirst({
      where: { id: membershipId, tenantId },
    });
    if (!current) throw new NotFoundException('Membership not found');
    const pkg = await this.prisma.package.findFirst({
      where: { id: body.newPackageId, tenantId, archived: false, isActive: true },
    });
    if (!pkg) throw new NotFoundException('Active package not found');

    const effectiveDate = body.immediate
      ? this.parseDate(body.effectiveDate)
      : this.parseDate(body.effectiveDate, new Date(current.endDate.getTime() + 24 * 60 * 60 * 1000));
    const changeType = Number(pkg.price) < Number(
      (await this.prisma.package.findUnique({ where: { id: current.packageId }, select: { price: true } }))?.price ?? 0,
    ) ? 'DOWNGRADE' : 'UPGRADE';

    return this.prisma.membershipTransition.create({
      data: {
        tenantId,
        studentId: current.studentId,
        currentMembershipId: current.id,
        newPackageId: pkg.id,
        changeType,
        effectiveDate,
      },
    });
  }

  async cancelTransition(tenantId: string, transitionId: string) {
    const transition = await this.prisma.membershipTransition.findFirst({
      where: { id: transitionId, tenantId, status: 'SCHEDULED' },
    });
    if (!transition) throw new NotFoundException('Scheduled transition not found');
    return this.prisma.membershipTransition.update({
      where: { id: transition.id },
      data: { status: 'CANCELLED' },
    });
  }

  async processScheduled(now = new Date()) {
    const transitions = await this.prisma.membershipTransition.findMany({
      where: { status: 'SCHEDULED', effectiveDate: { lte: now } },
    });
    let applied = 0;
    for (const transition of transitions) {
      await this.prisma.withTenant(transition.tenantId, async (tx) => {
        const existing = await tx.membership.findFirst({
          where: { id: transition.scheduledMembershipId ?? '', tenantId: transition.tenantId },
        });
        if (existing) {
          await tx.membershipTransition.update({
            where: { id: transition.id },
            data: { status: 'APPLIED' },
          });
          return;
        }
        const pkg = await tx.package.findFirst({
          where: { id: transition.newPackageId, tenantId: transition.tenantId, archived: false, isActive: true },
        });
        if (!pkg) return;
        const startDate = transition.effectiveDate;
        const endDate = this.endDate(startDate, pkg.durationDays);
        const membership = await tx.membership.create({
          data: {
            tenantId: transition.tenantId,
            studentId: transition.studentId,
            packageId: pkg.id,
            previousMembershipId: transition.currentMembershipId,
            startDate,
            endDate,
            status: 'ACTIVE',
            changeType: transition.changeType,
            billingPeriodRef: `TRANS-${transition.id}`,
          },
        });
        const enrollment = await tx.enrollment.create({
          data: { tenantId: transition.tenantId, studentId: transition.studentId, packageId: pkg.id, startDate, endDate },
        });
        const amount = Math.max(0, Number(pkg.price) - Number(pkg.discount));
        const invoice = await tx.invoice.create({
          data: {
            tenantId: transition.tenantId,
            studentId: transition.studentId,
            enrollmentId: enrollment.id,
            membershipId: membership.id,
            invoiceNumber: `INV-${membership.id}`,
            amount,
            paidAmount: 0,
            outstandingAmount: amount,
            dueDate: startDate,
            status: 'OPEN',
          },
        });
        await tx.membership.update({
          where: { id: transition.currentMembershipId },
          data: { status: 'EXPIRED' },
        });
        await tx.membershipTransition.update({
          where: { id: transition.id },
          data: { status: 'APPLIED', scheduledMembershipId: membership.id },
        });
        await tx.student.update({
          where: { id: transition.studentId },
          data: { status: 'ACTIVE' },
        });
        await tx.billingEvent.create({
          data: {
            tenantId: transition.tenantId,
            type: transition.changeType === 'UPGRADE' ? 'PACKAGE_UPGRADED' : 'PACKAGE_DOWNGRADED',
            studentId: transition.studentId,
            membershipId: membership.id,
            invoiceId: invoice.id,
            transitionId: transition.id,
          },
        });
        applied += 1;
      });
    }
    return { applied };
  }

  async processExpired(now = new Date()) {
    const expired = await this.prisma.membership.updateMany({
      where: { status: { in: ['ACTIVE', 'SCHEDULED'] }, endDate: { lt: now } },
      data: { status: 'EXPIRED' },
    });
    return { expired: expired.count };
  }
}
