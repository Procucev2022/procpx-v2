export const COST_CENTRE_SEARCH_MAX_LENGTH = 120;
export const COST_CENTRE_LOOKUP_MAX_OPTIONS = 100;

export const TENANT_COST_CENTRE_INSERT_SQL = `
  INSERT INTO "tenant_cost_centres" (
    "id", "tenantId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
  )
  SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  WHERE EXISTS (
    SELECT 1 FROM "tenants" WHERE "id" = ?
  )
    AND NOT EXISTS (
      SELECT 1 FROM "tenant_cost_centres" existing
      WHERE existing."tenantId" = ? AND lower(trim(existing."code")) = lower(trim(?))
    )
  ON CONFLICT DO NOTHING
  RETURNING "id", "tenantId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
`;

export const TENANT_COST_CENTRE_CODE_EXISTS_SQL = `
  SELECT "id" FROM "tenant_cost_centres"
  WHERE "tenantId" = ? AND lower(trim("code")) = lower(trim(?))
  LIMIT 1
`;

export const TENANT_COST_CENTRE_UPSERT_BEFORE_PROJECT_LINK_SQL = `
  INSERT INTO "tenant_cost_centres" (
    "id", "tenantId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
  )
  SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  WHERE EXISTS (
    SELECT 1 FROM "projects" WHERE "id" = ? AND "tenantId" = ?
  )
  ON CONFLICT ("tenantId", "code") DO NOTHING
`;

export const COST_CENTRE_INSERT_IF_PROJECT_EXISTS_SQL = `
  INSERT INTO "cost_centres" (
    "id", "tenantId", "projectId", "tenantCostCentreId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
  )
  SELECT ?, ?, ?, (
    SELECT master."id" FROM "tenant_cost_centres" master
    WHERE master."tenantId" = ? AND master."code" = ?
    LIMIT 1
  ), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
  WHERE EXISTS (
    SELECT 1 FROM "projects" WHERE "id" = ? AND "tenantId" = ?
  )
  ON CONFLICT DO NOTHING
  RETURNING "id", "tenantId", "projectId", "tenantCostCentreId", "code", "name", "description", "areaSqFt",
    "location", "floorZone", "status", "createdAt", "updatedAt", "createdBy"
`;

export const COST_CENTRE_NORMALIZED_NAME_EXISTS_SQL = `
  SELECT "id" FROM "cost_centres"
  WHERE "tenantId" = ? AND "projectId" = ? AND lower(trim("name")) = lower(trim(?))
  LIMIT 1
`;
