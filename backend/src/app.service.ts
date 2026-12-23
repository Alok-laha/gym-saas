import { Injectable } from '@nestjs/common';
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

  async dashboard(id: string) {
    const tenantId = await this.tenant(id);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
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
      return total + Number(invoice.amount) - paid;
    }, 0);
    return {
      tenantId,
      monthlyIncome: income,
      monthlyEstimate: income + unpaid,
      profit: income - expenseTotal,
      newStudents: students.filter((student) => student.joinedOn && student.joinedOn >= monthStart && student.joinedOn <= monthEnd).length,
      activeStudents: students.filter((student) => student.status === 'ACTIVE').length,
      inactiveStudents: students.filter((student) => student.status === 'INACTIVE').length,
      leads: students.filter((student) => student.status === 'LEAD').length,
      upcomingBills: await this.prisma.invoice.findMany({
        where: { tenantId, status: { in: ['OPEN', 'PARTIAL'] }, dueDate: { gte: now } },
        include: { student: true },
        orderBy: { dueDate: 'asc' },
      }),
      overdue: await this.prisma.invoice.findMany({
        where: { tenantId, dueDate: { lt: now }, status: { in: ['OPEN', 'PARTIAL', 'OVERDUE'] } },
        include: { student: true },
        orderBy: { dueDate: 'asc' },
      }),
    };
  }

  async students(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.student.findMany({
      where: { tenantId },
      include: { enrollments: { include: { package: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { name: 'asc' },
    });
  }

  async createStudent(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.student.create({
      data: {
        tenantId,
        name: body.name,
        phone: body.phone,
        status: body.status ?? 'LEAD',
        photo: body.photo,
        joinedOn: body.joinedOn ? new Date(body.joinedOn) : null,
        interest: body.interest,
        followUpOn: body.followUpOn ? new Date(body.followUpOn) : null,
        notes: body.notes,
        whatsappConsent: body.whatsappConsent ?? false,
      },
    });
  }

  async updateStudent(id: string, studentId: string, body: Body) {
    const tenantId = await this.tenant(id);
    return this.prisma.student.update({
      where: { id: studentId },
      data: {
        name: body.name,
        phone: body.phone,
        status: body.status,
        interest: body.interest,
        followUpOn: body.followUpOn ? new Date(body.followUpOn) : undefined,
        notes: body.notes,
        whatsappConsent: body.whatsappConsent,
        joinedOn: body.joinedOn ? new Date(body.joinedOn) : undefined,
        tenantId,
      },
    });
  }

  async convertLead(id: string, studentId: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.student.update({
      where: { id: studentId },
      data: { tenantId, status: 'ACTIVE', joinedOn: new Date() },
    });
  }

  async deleteStudent(id: string, studentId: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.student.delete({ where: { id: studentId } }).catch(async () => {
      await this.prisma.student.update({ where: { id: studentId }, data: { tenantId, status: 'INACTIVE' } });
      return { id: studentId, status: 'INACTIVE' };
    });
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
    return this.prisma.package.update({
      where: { id: packageId },
      data: { tenantId, archived: true },
    });
  }

  async enroll(id: string, body: Body) {
    const tenantId = await this.tenant(id);
    const pkg = await this.prisma.package.findFirst({ where: { id: body.packageId, tenantId } });
    if (!pkg) throw new Error('Package not found');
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
      if (!invoice) throw new Error('Invoice not found');
      const paid = invoice.payments.reduce((total, payment) => total + Number(payment.amount), 0);
      const amount = Number(body.amount);
      const payment = await tx.payment.create({
        data: { tenantId, invoiceId: invoice.id, amount, method: body.method === 'UPI' ? 'UPI' : 'CASH', paidOn: body.paidOn ? new Date(body.paidOn) : new Date() },
      });
      const balance = Math.max(0, Number(invoice.amount) - paid - amount);
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: balance === 0 ? 'PAID' : 'PARTIAL' },
      });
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
    await this.tenant(id);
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
    await this.tenant(id);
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

  async report(id: string, month: string) {
    const tenantId = await this.tenant(id);
    const start = month ? new Date(`${month}-01T00:00:00.000Z`) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);
    const [invoices, payments, expenses] = await Promise.all([
      this.prisma.invoice.findMany({ where: { tenantId, dueDate: { gte: start, lt: end } }, include: { student: true, enrollment: { include: { package: true } }, payments: true } }),
      this.prisma.payment.findMany({ where: { tenantId, paidOn: { gte: start, lt: end } }, include: { invoice: { include: { student: true } } } }),
      this.prisma.expense.findMany({ where: { tenantId, spentOn: { gte: start, lt: end } } }),
    ]);
    const billed = invoices.reduce((sum, invoice) => sum + Number(invoice.amount), 0);
    const collected = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const expenseTotal = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const outstanding = invoices.reduce((sum, invoice) => sum + Math.max(0, Number(invoice.amount) - invoice.payments.reduce((paid, payment) => paid + Number(payment.amount), 0)), 0);
    const overdue = invoices.filter((invoice) => Number(invoice.amount) > invoice.payments.reduce((paid, payment) => paid + Number(payment.amount), 0) && invoice.dueDate < new Date()).reduce((sum, invoice) => sum + Number(invoice.amount), 0);
    return { summary: { billed, collected, outstanding, overdue, expenses: expenseTotal, profit: collected - expenseTotal }, invoices, payments };
  }

  async tenantSettings(id: string) {
    const tenantId = await this.tenant(id);
    return this.prisma.tenant.findUnique({ where: { id: tenantId } });
  }

  async updateTenant(id: string, body: Body) {
    const tenantId = await this.tenant(id);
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

  async monthlyXlsx(id: string, month: string) {
    const data = await this.report(id, month);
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
