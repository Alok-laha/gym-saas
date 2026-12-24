import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from './prisma.service.js';

type Body = Record<string, any>;

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private async tenant(id: string) {
    const tenantId = id || 'demo-gym';
    await this.prisma.tenant.upsert({
      where: { id: tenantId },
      create: { id: tenantId, name: 'IronCore Fitness' },
      update: {},
    });
    return tenantId;
  }

  async dashboard(id: string, range = 'year') {
    const tenantId = await this.tenant(id);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    const startMonth = range === '3months'
      ? new Date(now.getFullYear(), now.getMonth() - 2, 1)
      : range === '6months'
        ? new Date(now.getFullYear(), now.getMonth() - 5, 1)
        : new Date(now.getFullYear(), 0, 1);
    const [payments, expenses, invoices, students] = await Promise.all([
      this.prisma.payment.findMany({ where: { tenantId, paidOn: { gte: monthStart, lte: monthEnd } } }),
      this.prisma.expense.findMany({ where: { tenantId, spentOn: { gte: monthStart, lte: monthEnd } } }),
      this.prisma.invoice.findMany({ where: { tenantId }, include: { payments: true } }),
      this.prisma.student.findMany({ where: { tenantId } }),
    ]);
    const sum = (values: Array<{ amount: unknown }>) =>
      values.reduce((total, value) => total + Number(value.amount), 0);
    const income = sum(payments);
    const expenseTotal = sum(expenses);
    const unpaid = invoices.reduce((total, invoice) => {
      const paid = sum(invoice.payments ?? []);
      return total + Math.max(0, Number(invoice.amount) - paid);
    }, 0);
    const [chartPayments, chartExpenses, billStudents] = await Promise.all([
      this.prisma.payment.findMany({ where: { tenantId, paidOn: { gte: startMonth, lte: monthEnd } } }),
      this.prisma.expense.findMany({ where: { tenantId, spentOn: { gte: startMonth, lte: monthEnd } } }),
      this.prisma.student.findMany({
        where: { tenantId },
        include: {
          enrollments: { orderBy: { endDate: 'desc' }, take: 1 },
          invoices: { include: { payments: true, enrollment: true } },
        },
      }),
    ]);
    const monthly = new Map<string, { month: string; income: number; expense: number }>();
    for (let date = new Date(startMonth); date <= now; date = new Date(date.getFullYear(), date.getMonth() + 1, 1)) {
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthly.set(key, {
        month: date.toLocaleDateString('en-US', { month: 'short' }),
        income: 0,
        expense: 0,
      });
    }
    for (const payment of chartPayments) {
      const key = `${payment.paidOn.getFullYear()}-${String(payment.paidOn.getMonth() + 1).padStart(2, '0')}`;
      const point = monthly.get(key);
      if (point) point.income += Number(payment.amount);
    }
    for (const expense of chartExpenses) {
      const key = `${expense.spentOn.getFullYear()}-${String(expense.spentOn.getMonth() + 1).padStart(2, '0')}`;
      const point = monthly.get(key);
      if (point) point.expense += Number(expense.amount);
    }
    const upcomingLimit = new Date(now);
    upcomingLimit.setDate(upcomingLimit.getDate() + 30);
    const upcomingBills = billStudents.flatMap((student) => student.invoices
      .filter((invoice) => invoice.dueDate >= now && invoice.dueDate <= upcomingLimit)
      .map((invoice) => ({
        studentId: student.id,
        name: student.name,
        phone: student.phone,
        dueDate: invoice.dueDate,
        amount: Number(invoice.amount),
        balance: Math.max(0, Number(invoice.amount) - sum(invoice.payments)),
        status: invoice.status,
      }))
      .filter((bill) => bill.balance > 0));
    const overdueLimit = new Date(now);
    overdueLimit.setDate(overdueLimit.getDate() - 1);
    const overdue = billStudents.flatMap((student) => {
      const lastEnrollment = student.enrollments[0];
      if (!lastEnrollment || lastEnrollment.endDate >= overdueLimit) return [];
      return student.invoices
        .filter((invoice) => invoice.enrollmentId === lastEnrollment.id)
        .map((invoice) => ({
          studentId: student.id,
          name: student.name,
          phone: student.phone,
          dueDate: lastEnrollment.endDate,
          amount: Number(invoice.amount),
          balance: Math.max(0, Number(invoice.amount) - sum(invoice.payments)),
          daysOverdue: Math.floor((now.getTime() - lastEnrollment.endDate.getTime()) / 86400000),
          status: invoice.status,
        }))
        .filter((bill) => bill.balance > 0);
    });
    return {
      tenantId,
      monthlyIncome: income,
      monthlyEstimate: income + unpaid,
      profit: income - expenseTotal,
      newStudents: students.filter((student) => student.joinedOn && student.joinedOn >= monthStart && student.joinedOn <= monthEnd).length,
      activeStudents: students.filter((student) => student.status === 'ACTIVE').length,
      inactiveStudents: students.filter((student) => student.status === 'INACTIVE').length,
      leads: students.filter((student) => student.status === 'LEAD').length,
      upcomingBills,
      overdue,
      chart: Array.from(monthly.values()),
    };
  }

  async students(id: string, filters: Record<string, string> = {}) {
    const tenantId = await this.tenant(id);
    const page = Math.max(1, Number(filters.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize ?? 20)));
    const now = new Date();
    const upcomingLimit = new Date(now);
    upcomingLimit.setDate(upcomingLimit.getDate() + 30);
    const overdueLimit = new Date(now);
    overdueLimit.setDate(overdueLimit.getDate() - 1);
    const where: any = {
      tenantId,
      ...(filters.search ? {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { phone: { contains: filters.search } },
        ],
      } : {}),
      ...(filters.status && filters.status !== 'all' ? { status: filters.status.toUpperCase() } : {}),
      ...(filters.gender && filters.gender !== 'all' ? { gender: filters.gender } : {}),
      ...(filters.packageId ? { enrollments: { some: { packageId: filters.packageId } } } : {}),
      ...(filters.dueFilter === 'upcoming' ? {
        invoices: { some: { dueDate: { gte: now, lte: upcomingLimit }, status: { in: ['OPEN', 'PARTIAL'] } } },
      } : {}),
      ...(filters.dueFilter === 'overdue' ? {
        AND: [{ enrollments: { some: { endDate: { lt: overdueLimit } } } }],
        NOT: { enrollments: { some: { endDate: { gte: overdueLimit } } } },
        invoices: {
          some: {
            status: { in: ['OPEN', 'PARTIAL', 'OVERDUE'] },
            enrollment: { endDate: { lt: overdueLimit } },
          },
        },
      } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.student.findMany({
      where,
      include: { enrollments: { include: { package: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { name: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
      }),
      this.prisma.student.count({ where }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async createStudent(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    const age = body.age === undefined || body.age === null || body.age === '' ? null : Number(body.age);
    if (age !== null && (!Number.isInteger(age) || age < 1 || age > 120)) {
      throw new BadRequestException('Age must be a whole number between 1 and 120');
    }
    const pkg = body.packageId
      ? await this.prisma.package.findFirst({ where: { id: body.packageId, tenantId, archived: false } })
      : null;
    if (body.packageId && !pkg) throw new NotFoundException('Package not found');
    if (body.status === 'ACTIVE' && !pkg) throw new BadRequestException('Select a package for an active student');
    const createdAt = new Date();
    const joinedOn = body.joinedOn ? new Date(body.joinedOn) : pkg ? createdAt : null;
    return this.prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          tenantId,
          name: body.name,
          phone: body.phone,
          gender: body.gender,
          age,
          status: body.status === 'LEAD' ? 'LEAD' : pkg ? 'ACTIVE' : 'INACTIVE',
          photo: body.photo,
          joinedOn,
          interest: body.interest,
          followUpOn: body.followUpOn ? new Date(body.followUpOn) : null,
          notes: body.notes,
          whatsappConsent: body.whatsappConsent ?? false,
          lastPaidAt: body.lastPaidAt ? new Date(body.lastPaidAt) : null,
        },
      });
      if (!pkg) return student;
      const endDate = new Date(joinedOn!);
      endDate.setDate(endDate.getDate() + pkg.durationDays);
      const enrollment = await tx.enrollment.create({
        data: { tenantId, studentId: student.id, packageId: pkg.id, startDate: joinedOn!, endDate },
      });
      await tx.invoice.create({
        data: {
          tenantId,
          studentId: student.id,
          enrollmentId: enrollment.id,
          amount: Number(pkg.price) - Number(pkg.discount),
          dueDate: joinedOn!,
          status: 'OPEN',
        },
      });
      return tx.student.findUnique({
        where: { id: student.id },
        include: { enrollments: { include: { package: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });
  }

  async updateStudent(id: string, studentId: string, body: Body) {
    const tenantId = await this.tenant(id);
    const existing = await this.prisma.student.findFirst({
      where: { id: studentId, tenantId },
      include: { enrollments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!existing) {
      throw new NotFoundException('Student not found');
    }
    const age = body.age === undefined
      ? undefined
      : body.age === null || body.age === '' ? null : Number(body.age);
    if (age !== undefined && age !== null && (!Number.isInteger(age) || age < 1 || age > 120)) {
      throw new BadRequestException('Age must be a whole number between 1 and 120');
    }
    const pkg = body.packageId
      ? await this.prisma.package.findFirst({ where: { id: body.packageId, tenantId, archived: false } })
      : null;
    if (body.packageId && !pkg) throw new NotFoundException('Package not found');
    const updateData = {
        name: body.name,
        phone: body.phone,
        gender: body.gender,
        age,
        status: pkg ? 'ACTIVE' : body.status,
        interest: body.interest,
        followUpOn: body.followUpOn ? new Date(body.followUpOn) : undefined,
        notes: body.notes,
        whatsappConsent: body.whatsappConsent,
        joinedOn: body.joinedOn ? new Date(body.joinedOn) : undefined,
        lastPaidAt: body.lastPaidAt ? new Date(body.lastPaidAt) : body.lastPaidAt === null ? null : undefined,
        tenantId,
    };
    const currentPackageId = existing.enrollments[0]?.packageId;
    if (!pkg || currentPackageId === pkg.id) {
      return this.prisma.student.update({
        where: { id: studentId },
        data: updateData,
        include: { enrollments: { include: { package: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    }
    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + pkg.durationDays);
    return this.prisma.$transaction(async (tx) => {
      const student = await tx.student.update({ where: { id: studentId }, data: { ...updateData, status: 'ACTIVE', joinedOn: existing.joinedOn ?? startDate } });
      const enrollment = await tx.enrollment.create({ data: { tenantId, studentId, packageId: pkg.id, startDate, endDate } });
      await tx.invoice.create({
        data: {
          tenantId,
          studentId,
          enrollmentId: enrollment.id,
          amount: Number(pkg.price) - Number(pkg.discount),
          dueDate: startDate,
          status: 'OPEN',
        },
      });
      return tx.student.findUnique({
        where: { id: student.id },
        include: { enrollments: { include: { package: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      });
    });
  }

  async convertLead(id: string, studentId: string, body: Body) {
    const tenantId = await this.tenant(id);
    const [student, pkg] = await Promise.all([
      this.prisma.student.findFirst({ where: { id: studentId, tenantId } }),
      this.prisma.package.findFirst({ where: { id: body.packageId, tenantId, archived: false } }),
    ]);
    if (!student) throw new NotFoundException('Lead not found');
    if (!pkg) throw new NotFoundException('Package not found');
    const now = new Date();
    const endDate = new Date(now);
    endDate.setDate(endDate.getDate() + pkg.durationDays);
    const invoiceAmount = Number(pkg.price) - Number(pkg.discount);
    const paidAmount = Number(body.amountPaid ?? 0);
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > invoiceAmount) {
      throw new BadRequestException('Amount paid must be between zero and the package price after discount');
    }
    return this.prisma.$transaction(async (tx) => {
      const updatedStudent = await tx.student.update({
        where: { id: studentId },
        data: {
          status: 'ACTIVE',
          joinedOn: now,
          gender: body.gender ?? student.gender,
          lastPaidAt: body.lastPaidAt ? new Date(body.lastPaidAt) : paidAmount > 0 ? now : student.lastPaidAt,
        },
      });
      const enrollment = await tx.enrollment.create({
        data: { tenantId, studentId, packageId: pkg.id, startDate: now, endDate },
      });
      const invoice = await tx.invoice.create({
        data: { tenantId, studentId, enrollmentId: enrollment.id, amount: invoiceAmount, dueDate: now, status: paidAmount >= invoiceAmount ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'OPEN' },
      });
      const payment = paidAmount > 0
        ? await tx.payment.create({
          data: { tenantId, invoiceId: invoice.id, amount: paidAmount, method: body.method === 'UPI' ? 'UPI' : 'CASH', paidOn: body.lastPaidAt ? new Date(body.lastPaidAt) : now },
        })
        : null;
      return { student: updatedStudent, enrollment, invoice, payment };
    });
  }

  async deleteStudent(id: string, studentId: string) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.student.findFirst({ where: { id: studentId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Student not found');
    }
    return this.prisma.student.delete({ where: { id: studentId } });
  }

  async packages(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.package.findMany({ where: { tenantId }, orderBy: { name: 'asc' } });
  }

  async createPackage(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.package.create({
      data: {
        tenantId,
        name: body.name,
        durationDays: Number(body.durationDays),
        price: Number(body.price),
        discount: Number(body.discount ?? 0),
        archived: body.archived ?? false,
      },
    });
  }

  async updatePackage(id: string, packageId: string, body: Body) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.package.findFirst({ where: { id: packageId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Package not found');
    }
    return this.prisma.package.update({
      where: { id: packageId },
      data: {
        tenantId,
        name: body.name,
        durationDays: body.durationDays ? Number(body.durationDays) : undefined,
        price: body.price ? Number(body.price) : undefined,
        discount: body.discount !== undefined ? Number(body.discount) : undefined,
        archived: body.archived,
      },
    });
  }

  async archivePackage(id: string, packageId: string) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.package.findFirst({ where: { id: packageId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Package not found');
    }
    return this.prisma.package.update({
      where: { id: packageId },
      data: { tenantId, archived: true },
    });
  }

  async enroll(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    const [pkg, student] = await Promise.all([
      this.prisma.package.findFirst({ where: { id: body.packageId, tenantId, archived: false } }),
      this.prisma.student.findFirst({ where: { id: body.studentId, tenantId } }),
    ]);
    if (!pkg) throw new NotFoundException('Package not found');
    if (!student) throw new NotFoundException('Student not found');
    const startDate = body.startDate ? new Date(body.startDate) : new Date();
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + pkg.durationDays);
    const amount = Number(pkg.price) - Number(pkg.discount);
    return this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.create({
        data: { tenantId, studentId: body.studentId, packageId: pkg.id, startDate, endDate },
      });
      await tx.student.update({ where: { id: body.studentId }, data: { tenantId, status: 'ACTIVE', joinedOn: startDate } });
      const invoice = await tx.invoice.create({
        data: { tenantId, studentId: body.studentId, enrollmentId: enrollment.id, amount, dueDate: startDate, status: 'OPEN' },
      });
      return { enrollment, invoice };
    });
  }

  async billing(id: string) {
    const tenantId = await this.tenant(id);
    return {
      invoices: await this.prisma.invoice.findMany({
        where: { tenantId },
        include: { student: true, payments: true },
        orderBy: { dueDate: 'asc' },
      }),
      payments: await this.prisma.payment.findMany({
        where: { tenantId },
        include: { invoice: { include: { student: true } } },
        orderBy: { paidOn: 'desc' },
      }),
    };
  }

  async createPayment(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({ where: { id: body.invoiceId, tenantId }, include: { payments: true } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      const paid = invoice.payments.reduce((total, payment) => total + Number(payment.amount), 0);
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > Number(invoice.amount) - paid) {
        throw new BadRequestException('Payment amount must be greater than zero and cannot exceed the outstanding balance');
      }
      const paidOn = body.paidOn ? new Date(body.paidOn) : new Date();
      const payment = await tx.payment.create({
        data: { tenantId, invoiceId: invoice.id, amount, method: body.method === 'UPI' ? 'UPI' : 'CASH', paidOn },
      });
      const balance = Math.max(0, Number(invoice.amount) - paid - amount);
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: balance === 0 ? 'PAID' : 'PARTIAL' },
      });
      await tx.student.update({ where: { id: invoice.studentId }, data: { lastPaidAt: paidOn } });
      return { payment, balance };
    });
  }

  async expenses(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.expense.findMany({ where: { tenantId }, orderBy: { spentOn: 'desc' } });
  }

  async createExpense(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.expense.create({
      data: {
        tenantId,
        category: body.category,
        amount: Number(body.amount),
        spentOn: body.spentOn ? new Date(body.spentOn) : new Date(),
        recurring: body.recurring ?? false,
        receipt: body.receipt,
      },
    });
  }

  async updateExpense(id: string, expenseId: string, body: Body) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.expense.findFirst({ where: { id: expenseId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Expense not found');
    }
    return this.prisma.expense.update({
      where: { id: expenseId },
      data: {
        tenantId,
        category: body.category,
        amount: body.amount !== undefined ? Number(body.amount) : undefined,
        spentOn: body.spentOn ? new Date(body.spentOn) : undefined,
        recurring: body.recurring,
        receipt: body.receipt,
      },
    });
  }

  async deleteExpense(id: string, expenseId: string) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.expense.findFirst({ where: { id: expenseId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Expense not found');
    }
    return this.prisma.expense.delete({ where: { id: expenseId } });
  }

  async equipment(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.equipment.findMany({ where: { tenantId }, orderBy: { serviceOn: 'asc' } });
  }

  async createEquipment(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.equipment.create({
      data: {
        tenantId,
        name: body.name,
        category: body.category,
        quantity: Number(body.quantity ?? 1),
        purchasedOn: body.purchasedOn ? new Date(body.purchasedOn) : new Date(),
        cost: Number(body.cost),
        vendor: body.vendor,
        warrantyUntil: body.warrantyUntil ? new Date(body.warrantyUntil) : null,
        condition: body.condition,
        serviceOn: body.serviceOn ? new Date(body.serviceOn) : null,
      },
    });
  }

  async updateEquipment(id: string, equipmentId: string, body: Body) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.equipment.findFirst({ where: { id: equipmentId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Equipment not found');
    }
    return this.prisma.equipment.update({
      where: { id: equipmentId },
      data: {
        tenantId,
        name: body.name,
        category: body.category,
        quantity: body.quantity !== undefined ? Number(body.quantity) : undefined,
        purchasedOn: body.purchasedOn ? new Date(body.purchasedOn) : undefined,
        cost: body.cost !== undefined ? Number(body.cost) : undefined,
        vendor: body.vendor,
        warrantyUntil: body.warrantyUntil ? new Date(body.warrantyUntil) : undefined,
        condition: body.condition,
        serviceOn: body.serviceOn ? new Date(body.serviceOn) : undefined,
      },
    });
  }

  async deleteEquipment(id: string, equipmentId: string) {
    const tenantId = await this.tenant(id);
    if (!await this.prisma.equipment.findFirst({ where: { id: equipmentId, tenantId }, select: { id: true } })) {
      throw new NotFoundException('Equipment not found');
    }
    return this.prisma.equipment.delete({ where: { id: equipmentId } });
  }

  async campaigns(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.campaign.findMany({ where: { tenantId }, include: { messages: true }, orderBy: { createdAt: 'desc' } });
  }

  async createCampaign(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.campaign.create({
      data: {
        tenantId,
        name: body.name,
        template: body.template,
        audience: body.audience ?? 'ALL',
        offerPrice: body.offerPrice ? Number(body.offerPrice) : null,
        validity: body.validity ? new Date(body.validity) : null,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
        status: body.status ?? 'DRAFT',
      },
    });
  }

  async sendMessage(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.message.create({
      data: {
        tenantId,
        studentId: body.studentId,
        campaignId: body.campaignId,
        type: body.type ?? 'FOLLOW_UP',
        status: 'SENT',
        cost: Number(body.cost ?? 0),
        sentAt: new Date(),
      },
    });
  }

  async report(id: string, month: string, startDate?: string, endDate?: string) {
    const tenantId = await this.tenant(id);
    const start = startDate
      ? new Date(`${startDate}T00:00:00.000Z`)
      : month ? new Date(`${month}-01T00:00:00.000Z`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = endDate
      ? new Date(`${endDate}T00:00:00.000Z`)
      : new Date(start);
    if (!endDate) end.setMonth(end.getMonth() + 1);
    else end.setUTCDate(end.getUTCDate() + 1);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start >= end) {
      throw new BadRequestException('Provide a valid report date range');
    }
    const [invoices, payments, expenses] = await Promise.all([
      this.prisma.invoice.findMany({ where: { tenantId, dueDate: { gte: start, lt: end } }, include: { student: true, enrollment: { include: { package: true } }, payments: true } }),
      this.prisma.payment.findMany({ where: { tenantId, paidOn: { gte: start, lt: end } }, include: { invoice: { include: { student: true } } } }),
      this.prisma.expense.findMany({ where: { tenantId, spentOn: { gte: start, lt: end } } }),
    ]);
    const billed = invoices.reduce((sum, invoice) => sum + Number(invoice.amount), 0);
    const collected = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const expenseTotal = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const outstanding = invoices.reduce((sum, invoice) => sum + Math.max(0, Number(invoice.amount) - invoice.payments.reduce((paid, payment) => paid + Number(payment.amount), 0)), 0);
    const overdue = invoices
      .filter((invoice) => Number(invoice.amount) > invoice.payments.reduce((paid, payment) => paid + Number(payment.amount), 0) && invoice.dueDate < new Date())
      .reduce((sum, invoice) => sum + Math.max(0, Number(invoice.amount) - invoice.payments.reduce((paid, payment) => paid + Number(payment.amount), 0)), 0);
    return { summary: { billed, collected, outstanding, overdue, expenses: expenseTotal, profit: collected - expenseTotal }, invoices, payments };
  }

  async tenantSettings(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.tenant.findUnique({ where: { id: tenantId } });
  }

  async updateTenant(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    if (body.logo !== undefined && body.logo !== null) {
      const match = typeof body.logo === 'string'
        ? body.logo.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/)
        : null;
      const image = match ? Buffer.from(match[2], 'base64') : null;
      const hasValidSignature = match?.[1] === 'png'
        ? image?.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : match?.[1] === 'jpeg'
          ? image?.[0] === 255 && image?.[1] === 216 && image?.[2] === 255
          : false;
      if (!match || !image?.length || image.length > 2 * 1024 * 1024 || !hasValidSignature) {
        throw new BadRequestException('Gym logo must be a PNG, JPG, or JPEG image smaller than 2 MB');
      }
    }
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        name: body.name,
        logo: body.logo,
        timezone: body.timezone,
        plan: body.plan,
      },
    });
  }

  async monthlyXlsx(id: string, month: string, startDate?: string, endDate?: string) {
    const data = await this.report(id, month, startDate, endDate);
    const workbook = new ExcelJS.Workbook();

    const summary = workbook.addWorksheet('Summary');
    summary.columns = [{ header: 'Metric', key: 'metric', width: 24 }, { header: 'Value', key: 'value', width: 18 }];
    for (const [metric, value] of Object.entries(data.summary)) {
      summary.addRow({ metric, value: Number(value) });
    }

    const invoices = workbook.addWorksheet('Invoices');
    invoices.columns = [
      { header: 'Student', key: 'student', width: 24 },
      { header: 'Phone', key: 'phone', width: 16 },
      { header: 'Package', key: 'package', width: 18 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Due date', key: 'dueDate', width: 14 },
      { header: 'Paid', key: 'paid', width: 14 },
      { header: 'Balance', key: 'balance', width: 14 },
      { header: 'Status', key: 'status', width: 12 },
    ];
    for (const invoice of data.invoices as any[]) {
      const paid = invoice.payments.reduce((sum: number, payment: any) => sum + Number(payment.amount), 0);
      invoices.addRow({
        student: invoice.student.name,
        phone: invoice.student.phone,
        package: invoice.enrollment.package.name,
        amount: Number(invoice.amount),
        dueDate: invoice.dueDate,
        paid,
        balance: Math.max(0, Number(invoice.amount) - paid),
        status: invoice.status,
      });
    }

    const payments = workbook.addWorksheet('Payments');
    payments.columns = [
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Student', key: 'student', width: 24 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Method', key: 'method', width: 12 },
    ];
    for (const payment of data.payments as any[]) {
      payments.addRow({
        date: payment.paidOn,
        student: payment.invoice.student.name,
        amount: Number(payment.amount),
        method: payment.method,
      });
    }

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
