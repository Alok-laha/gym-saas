CREATE TYPE "OtpPurpose" AS ENUM ('REGISTRATION', 'LOGIN');

ALTER TABLE "tenants"
ADD COLUMN "phone" TEXT,
ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);

DROP INDEX IF EXISTS "users_cognitoId_key";
DROP INDEX IF EXISTS "users_tenantId_email_key";
ALTER TABLE "users" DROP COLUMN IF EXISTS "cognitoId";
ALTER TABLE "users" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "users" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "email_otps" (
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "email_otps_pkey" PRIMARY KEY ("email")
);

CREATE INDEX "email_otps_expiresAt_idx" ON "email_otps"("expiresAt");
