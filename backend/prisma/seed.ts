import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { id: 'demo-gym' },
    create: { id: 'demo-gym', name: 'IronCore Fitness', timezone: 'Asia/Kolkata' },
    update: { name: 'IronCore Fitness' },
  });

  await prisma.user.upsert({
    where: { cognitoId: 'demo-owner' },
    create: { tenantId: tenant.id, cognitoId: 'demo-owner', name: 'Rahul Kapoor', email: 'owner@ironcore.demo', role: 'OWNER' },
    update: {},
  });

  const packages = await Promise.all([
    prisma.package.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Premium 12M' } },
      create: { tenantId: tenant.id, name: 'Premium 12M', durationDays: 365, price: 24000, discount: 2000 },
      update: {},
    }),
    prisma.package.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: 'Standard 6M' } },
      create: { tenantId: tenant.id, name: 'Standard 6M', durationDays: 180, price: 12000, discount: 1000 },
      update: {},
    }),
  ]);

  const aarav = await prisma.student.upsert({
    where: { tenantId_phone: { tenantId: tenant.id, phone: '9876543210' } },
    create: { tenantId: tenant.id, name: 'Aarav Sharma', phone: '9876543210', status: 'ACTIVE', joinedOn: new Date('2026-12-02'), whatsappConsent: true },
    update: {},
  });
  const ananya = await prisma.student.upsert({
    where: { tenantId_phone: { tenantId: tenant.id, phone: '9876501234' } },
    create: { tenantId: tenant.id, name: 'Ananya Verma', phone: '9876501234', status: 'ACTIVE', joinedOn: new Date('2026-11-18'), whatsappConsent: true, followUpOn: new Date('2026-12-28') },
    update: {},
  });
  await prisma.student.upsert({
    where: { tenantId_phone: { tenantId: tenant.id, phone: '9876512345' } },
    create: { tenantId: tenant.id, name: 'Kabir Singh', phone: '9876512345', status: 'INACTIVE', joinedOn: new Date('2026-08-10'), notes: 'Former member' },
    update: {},
  });
  await prisma.student.upsert({
    where: { tenantId_phone: { tenantId: tenant.id, phone: '9876523456' } },
    create: { tenantId: tenant.id, name: 'Riya Patel', phone: '9876523456', status: 'LEAD', interest: 'Weight training', followUpOn: new Date('2026-12-24'), whatsappConsent: true },
    update: {},
  });

  const enrollment = await prisma.enrollment.upsert({
    where: { id: 'demo-enrollment-ananya' },
    create: { id: 'demo-enrollment-ananya', tenantId: tenant.id, studentId: ananya.id, packageId: packages[1].id, startDate: new Date('2026-11-18'), endDate: new Date('2027-05-17') },
    update: {},
  });
  const invoice = await prisma.invoice.upsert({
    where: { id: 'demo-invoice-ananya' },
    create: { id: 'demo-invoice-ananya', tenantId: tenant.id, studentId: ananya.id, enrollmentId: enrollment.id, amount: 12000, dueDate: new Date('2026-12-28'), status: 'PARTIAL' },
    update: {},
  });
  await prisma.payment.createMany({
    data: [
      { tenantId: tenant.id, invoiceId: invoice.id, amount: 8500, method: 'UPI', paidOn: new Date('2026-12-20') },
    ],
    skipDuplicates: true,
  });

  await prisma.expense.createMany({
    data: [
      { tenantId: tenant.id, category: 'Rent', amount: 18000, spentOn: new Date('2026-12-01'), recurring: true },
      { tenantId: tenant.id, category: 'Electricity', amount: 4200, spentOn: new Date('2026-12-08'), recurring: true },
      { tenantId: tenant.id, category: 'Maintenance', amount: 2800, spentOn: new Date('2026-12-15'), recurring: false },
    ],
    skipDuplicates: true,
  });

  await prisma.equipment.createMany({
    data: [
      { tenantId: tenant.id, name: 'Treadmill Pro', category: 'Cardio', quantity: 4, purchasedOn: new Date('2025-01-10'), cost: 180000, condition: 'Good', serviceOn: new Date('2027-01-10') },
      { tenantId: tenant.id, name: 'Olympic Bench', category: 'Strength', quantity: 3, purchasedOn: new Date('2025-03-02'), cost: 45000, condition: 'Good', serviceOn: new Date('2027-02-02') },
    ],
    skipDuplicates: true,
  });

  console.log({ tenant: tenant.name, aarav: aarav.name, ananya: ananya.name });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
