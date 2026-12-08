-- Tenant-scoped Cost Centre master catalog so Cost Centres are created at the tenant
-- level before Project creation, without dropping or altering existing cost_centres rows
-- or their project/BOQ/budget/PR/PPO foreign keys.
CREATE TABLE IF NOT EXISTS "tenant_cost_centres" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "areaSqFt" REAL,
    "location" TEXT,
    "floorZone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "createdBy" TEXT NOT NULL,
    CONSTRAINT "tenant_cost_centres_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_cost_centres_tenantId_code_key"
    ON "tenant_cost_centres" ("tenantId", "code");

CREATE INDEX IF NOT EXISTS "tenant_cost_centres_tenantId_idx"
    ON "tenant_cost_centres" ("tenantId");

ALTER TABLE "projects"
    ADD COLUMN "costCentreId" TEXT REFERENCES "tenant_cost_centres" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "projects_costCentreId_idx"
    ON "projects" ("costCentreId");

ALTER TABLE "cost_centres"
    ADD COLUMN "tenantCostCentreId" TEXT REFERENCES "tenant_cost_centres" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "cost_centres_tenantCostCentreId_idx"
    ON "cost_centres" ("tenantCostCentreId");

-- Preserve existing Cost Centres into the tenant master catalog idempotently so
-- existing tenants see their Cost Centres in Project creation without data loss.
INSERT OR IGNORE INTO "tenant_cost_centres" (
    "id", "tenantId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
)
SELECT
    "id", "tenantId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
FROM "cost_centres"
ORDER BY "createdAt" ASC, "id" ASC;

UPDATE "cost_centres"
SET "tenantCostCentreId" = (
    SELECT master."id"
    FROM "tenant_cost_centres" master
    WHERE master."tenantId" = "cost_centres"."tenantId"
      AND master."code" = "cost_centres"."code"
    LIMIT 1
)
WHERE "tenantCostCentreId" IS NULL;
