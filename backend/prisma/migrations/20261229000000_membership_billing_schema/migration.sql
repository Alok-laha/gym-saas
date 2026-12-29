-- Core package and billing lifecycle enums
CREATE TYPE "MembershipStatus" AS ENUM ('SCHEDULED', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED');
CREATE TYPE "MembershipChangeType" AS ENUM ('NEW', 'RENEWAL', 'UPGRADE', 'DOWNGRADE');
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY', 'CUSTOM');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED');
CREATE TYPE "TransitionStatus" AS ENUM ('SCHEDULED', 'APPLIED', 'CANCELLED');
CREATE TYPE "BillingEventType" AS ENUM (
  'INVOICE_GENERATED',
  'PAYMENT_RECEIVED',
  'PAYMENT_FAILED',
  'INVOICE_OVERDUE',
  'MEMBERSHIP_ACTIVATED',
  'MEMBERSHIP_EXPIRED',
  'MEMBERSHIP_RENEWED',
  'PACKAGE_UPGRADED',
  'PACKAGE_DOWNGRADED',
  'REFUND_PROCESSED'
);

ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED';
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'UNPAID';
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_PAID';
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'CARD';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'BANK_TRANSFER';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'ONLINE';

ALTER TABLE "packages"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "billingCycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

UPDATE "packages" SET "isActive" = NOT "archived";

ALTER TABLE "invoices"
  ADD COLUMN "membershipId" TEXT,
  ADD COLUMN "invoiceNumber" TEXT,
  ADD COLUMN "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "outstandingAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;

ALTER TABLE "payments"
  ADD COLUMN "studentId" TEXT,
  ADD COLUMN "status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESSFUL',
  ADD COLUMN "transactionReference" TEXT;

CREATE TABLE "memberships" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "packageId" TEXT NOT NULL,
  "previousMembershipId" TEXT,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "status" "MembershipStatus" NOT NULL DEFAULT 'SCHEDULED',
  "changeType" "MembershipChangeType" NOT NULL DEFAULT 'NEW',
  "autoRenew" BOOLEAN NOT NULL DEFAULT false,
  "billingPeriodRef" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "membership_transitions" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "currentMembershipId" TEXT NOT NULL,
  "newPackageId" TEXT NOT NULL,
  "scheduledMembershipId" TEXT,
  "changeType" "MembershipChangeType" NOT NULL,
  "effectiveDate" TIMESTAMP(3) NOT NULL,
  "status" "TransitionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "membership_transitions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "billing_events" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "type" "BillingEventType" NOT NULL,
  "studentId" TEXT,
  "membershipId" TEXT,
  "invoiceId" TEXT,
  "paymentId" TEXT,
  "transitionId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

-- Preserve existing enrollment periods as immutable membership history.
INSERT INTO "memberships" (
  "id", "tenantId", "studentId", "packageId", "startDate", "endDate",
  "status", "changeType", "billingPeriodRef", "createdAt", "updatedAt"
)
SELECT
  'membership-' || "id",
  "tenantId",
  "studentId",
  "packageId",
  "startDate",
  "endDate",
  CASE
    WHEN "startDate" > CURRENT_TIMESTAMP THEN 'SCHEDULED'::"MembershipStatus"
    WHEN "endDate" < CURRENT_TIMESTAMP THEN 'EXPIRED'::"MembershipStatus"
    ELSE 'ACTIVE'::"MembershipStatus"
  END,
  'NEW',
  'BP-' || "id",
  "createdAt",
  CURRENT_TIMESTAMP
FROM "enrollments";

UPDATE "invoices" i
SET "membershipId" = 'membership-' || e."id",
    "invoiceNumber" = 'INV-' || i."id",
    "invoiceDate" = i."createdAt",
    "paidAmount" = COALESCE((SELECT SUM(p."amount") FROM "payments" p WHERE p."invoiceId" = i."id"), 0),
    "outstandingAmount" = GREATEST(i."amount" - COALESCE((SELECT SUM(p."amount") FROM "payments" p WHERE p."invoiceId" = i."id"), 0), 0)
FROM "enrollments" e
WHERE i."enrollmentId" = e."id";

UPDATE "payments" p
SET "studentId" = i."studentId"
FROM "invoices" i
WHERE p."invoiceId" = i."id";

CREATE UNIQUE INDEX "memberships_tenantId_billingPeriodRef_key"
  ON "memberships"("tenantId", "billingPeriodRef");
CREATE INDEX "memberships_tenantId_studentId_idx"
  ON "memberships"("tenantId", "studentId");
CREATE INDEX "memberships_tenantId_status_idx"
  ON "memberships"("tenantId", "status");
CREATE INDEX "memberships_tenantId_startDate_endDate_idx"
  ON "memberships"("tenantId", "startDate", "endDate");

CREATE UNIQUE INDEX "invoices_tenantId_invoiceNumber_key"
  ON "invoices"("tenantId", "invoiceNumber");
CREATE UNIQUE INDEX "payments_tenantId_transactionReference_key"
  ON "payments"("tenantId", "transactionReference");
CREATE INDEX "payments_tenantId_status_idx"
  ON "payments"("tenantId", "status");

CREATE INDEX "membership_transitions_tenantId_status_effectiveDate_idx"
  ON "membership_transitions"("tenantId", "status", "effectiveDate");
CREATE INDEX "membership_transitions_tenantId_studentId_idx"
  ON "membership_transitions"("tenantId", "studentId");
CREATE INDEX "billing_events_tenantId_type_createdAt_idx"
  ON "billing_events"("tenantId", "type", "createdAt");

ALTER TABLE "memberships"
  ADD CONSTRAINT "memberships_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "memberships_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "memberships_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "memberships_previousMembershipId_fkey" FOREIGN KEY ("previousMembershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "membership_transitions"
  ADD CONSTRAINT "membership_transitions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "membership_transitions_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "membership_transitions_currentMembershipId_fkey" FOREIGN KEY ("currentMembershipId") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "membership_transitions_newPackageId_fkey" FOREIGN KEY ("newPackageId") REFERENCES "packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "membership_transitions_scheduledMembershipId_fkey" FOREIGN KEY ("scheduledMembershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "billing_events"
  ADD CONSTRAINT "billing_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "billing_events_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "billing_events_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "billing_events_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "billing_events_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "billing_events_transitionId_fkey" FOREIGN KEY ("transitionId") REFERENCES "membership_transitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership_transitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "billing_events" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_memberships ON "memberships"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), ''));
CREATE POLICY tenant_isolation_membership_transitions ON "membership_transitions"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), ''));
CREATE POLICY tenant_isolation_billing_events ON "billing_events"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), ''));
