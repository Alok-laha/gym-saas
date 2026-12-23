ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "students" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "packages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "enrollments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "equipment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;

-- The application sets app.tenant_id inside its transaction.
CREATE POLICY tenant_isolation_tenants ON "tenants"
  USING ("id" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_users ON "users"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_students ON "students"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_packages ON "packages"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_enrollments ON "enrollments"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_invoices ON "invoices"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_payments ON "payments"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_campaigns ON "campaigns"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_messages ON "messages"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_equipment ON "equipment"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
CREATE POLICY tenant_isolation_expenses ON "expenses"
  USING ("tenantId" = NULLIF(current_setting('app.tenant_id', true), '') );
