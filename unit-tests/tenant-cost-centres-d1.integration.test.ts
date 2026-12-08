import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TENANT_COST_CENTRE_CODE_EXISTS_SQL,
  TENANT_COST_CENTRE_INSERT_SQL,
} from '../src/app/api/cost-centres/route.constants';
import {
  PROJECT_INSERT_IF_CODE_AVAILABLE_SQL,
  PROJECT_MATERIALIZE_COST_CENTRE_SQL,
} from '../src/lib/d1-batch.constants';

interface LocalSQLiteStatement {
  all(...values: unknown[]): Record<string, unknown>[];
  get(...values: unknown[]): Record<string, unknown> | undefined;
  run(...values: unknown[]): { changes: number | bigint };
}

interface LocalSQLiteDatabase {
  exec(sql: string): void;
  prepare(sql: string): LocalSQLiteStatement;
  close(): void;
}

const { DatabaseSync } = createRequire(`${process.cwd()}/package.json`)('node:sqlite') as {
  DatabaseSync: new (path: string) => LocalSQLiteDatabase;
};

const migration0037Sql = readFileSync(
  join(process.cwd(), 'migrations', '0037_tenant_cost_centres.sql'),
  'utf8',
);

function createLegacyDatabase(): LocalSQLiteDatabase {
  const database = new DatabaseSync(':memory:');
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE "tenants" ("id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL);
    CREATE TABLE "projects" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "tenantId" TEXT NOT NULL,
      "projectCode" TEXT NOT NULL,
      "name" TEXT NOT NULL,
      "description" TEXT,
      "sector" TEXT NOT NULL,
      "projectType" TEXT NOT NULL,
      "location" TEXT,
      "address" TEXT,
      "city" TEXT,
      "state" TEXT,
      "country" TEXT DEFAULT 'India',
      "areaSqFt" REAL,
      "costCentre" TEXT,
      "projectOwner" TEXT,
      "budget" REAL,
      "currency" TEXT DEFAULT 'INR',
      "businessUnit" TEXT,
      "numberOfFloors" INTEGER,
      "numberOfUnits" INTEGER,
      "startDate" DATETIME,
      "targetCompletion" DATETIME,
      "status" TEXT NOT NULL DEFAULT 'DRAFT',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL,
      "createdBy" TEXT NOT NULL,
      FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE UNIQUE INDEX "projects_tenantId_projectCode_key" ON "projects"("tenantId", "projectCode");
    CREATE TABLE "cost_centres" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "tenantId" TEXT NOT NULL,
      "projectId" TEXT NOT NULL,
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
      FOREIGN KEY ("tenantId") REFERENCES "tenants" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY ("projectId") REFERENCES "projects" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE UNIQUE INDEX "cost_centres_tenantId_projectId_code_key" ON "cost_centres"("tenantId", "projectId", "code");
  `);
  return database;
}

describe('0037 tenant cost centres D1 workflow & migration semantics', () => {
  let database: LocalSQLiteDatabase;

  beforeEach(() => {
    database = createLegacyDatabase();
    database.exec(`
      INSERT INTO "tenants" VALUES ('tenant-a', 'Tenant A'), ('tenant-b', 'Tenant B');
      INSERT INTO "projects" ("id", "tenantId", "projectCode", "name", "sector", "projectType", "updatedAt", "createdBy")
      VALUES
        ('legacy-p1', 'tenant-a', 'CPX-P-000001', 'Legacy Project 1', 'RETAIL', 'FIT_OUT', '2026-01-01', 'u1'),
        ('legacy-p2', 'tenant-a', 'CPX-P-000002', 'Legacy Project 2', 'RETAIL', 'FIT_OUT', '2026-01-02', 'u1');
      INSERT INTO "cost_centres" ("id", "tenantId", "projectId", "code", "name", "updatedAt", "createdBy")
      VALUES
        ('legacy-cc1', 'tenant-a', 'legacy-p1', 'CC-001', 'Retail Store Fitout', '2026-01-01', 'u1'),
        ('legacy-cc2', 'tenant-a', 'legacy-p2', 'CC-001', 'Retail Duplicate Code', '2026-01-02', 'u1');
    `);
    database.exec(migration0037Sql);
  });

  afterEach(() => {
    database.close();
  });

  it('preserves existing legacy rows across duplicate codes during 0037 migration', () => {
    expect(database.prepare('SELECT COUNT(*) AS count FROM "cost_centres"').get()).toEqual({ count: 2 });
    expect(database.prepare('SELECT COUNT(*) AS count FROM "tenant_cost_centres"').get()).toEqual({ count: 1 });
    expect(database.prepare('SELECT "id", "code", "name" FROM "tenant_cost_centres"').get()).toEqual({
      id: 'legacy-cc1',
      code: 'CC-001',
      name: 'Retail Store Fitout',
    });
    expect(database.prepare('SELECT "tenantCostCentreId" FROM "cost_centres" ORDER BY "id"').all()).toEqual([
      { tenantCostCentreId: 'legacy-cc1' },
      { tenantCostCentreId: 'legacy-cc1' },
    ]);
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('creates standalone tenant Cost Centres first, links them on Project creation, and blocks cross-tenant access', () => {
    const now = '2026-11-26T18:00:00.000Z';
    const createdMaster = database.prepare(TENANT_COST_CENTRE_INSERT_SQL).get(
      'tcc-new-a', 'tenant-a', 'CC-MUM-01', 'Mumbai Flagship Zone', 'Main retail wing',
      4500, 'Mumbai', 'Ground Floor', 'ACTIVE', now, now, 'user-a',
      'tenant-a', 'tenant-a', 'CC-MUM-01',
    );
    expect(createdMaster).toMatchObject({ id: 'tcc-new-a', tenantId: 'tenant-a', code: 'CC-MUM-01' });

    const caseDup = database.prepare(TENANT_COST_CENTRE_INSERT_SQL).get(
      'tcc-dup-a', 'tenant-a', 'cc-mum-01', 'Duplicate Code', null,
      null, null, null, 'ACTIVE', now, now, 'user-a',
      'tenant-a', 'tenant-a', ' cc-mum-01 ',
    );
    expect(caseDup).toBeUndefined();
    expect(database.prepare(TENANT_COST_CENTRE_CODE_EXISTS_SQL).get('tenant-a', ' cc-mum-01 '))
      .toEqual({ id: 'tcc-new-a' });

    // Cross-tenant project creation referencing tenant-a cost centre is rejected at the SQL guard.
    const crossTenantProject = database.prepare(PROJECT_INSERT_IF_CODE_AVAILABLE_SQL).get(
      'p-cross', 'tenant-b', 'CPX-P-000001', 'Cross Tenant Attempt', null, 'RETAIL', 'FIT_OUT',
      null, null, null, null, 'India', null, 'CC-MUM-01', 'tcc-new-a', null, null, 'INR',
      null, null, null, null, null, now, now, 'user-b',
    );
    expect(crossTenantProject).toBeUndefined();

    // Valid same-tenant project creation inserts the project and materializes cost_centres.
    const validProject = database.prepare(PROJECT_INSERT_IF_CODE_AVAILABLE_SQL).get(
      'p-a-1', 'tenant-a', 'CPX-P-000003', 'Mumbai Store Launch', null, 'RETAIL', 'FIT_OUT',
      null, null, 'Mumbai', 'MH', 'India', 4500, 'CC-MUM-01', 'tcc-new-a', null, 1000000, 'INR',
      null, null, null, null, null, now, now, 'user-a',
    );
    expect(validProject).toEqual({ id: 'p-a-1', projectCode: 'CPX-P-000003' });

    const materialized = database.prepare(PROJECT_MATERIALIZE_COST_CENTRE_SQL).run(
      'cc-project-a-1', now, now, 'user-a', 'tcc-new-a', 'p-a-1', 'tenant-a',
    );
    expect(materialized.changes).toBe(1);
    expect(database.prepare('SELECT "id", "projectId", "tenantCostCentreId", "code" FROM "cost_centres" WHERE "projectId" = ?').get('p-a-1')).toEqual({
      id: 'cc-project-a-1',
      projectId: 'p-a-1',
      tenantCostCentreId: 'tcc-new-a',
      code: 'CC-MUM-01',
    });
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});
