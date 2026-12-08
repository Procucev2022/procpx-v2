// src/app/api/cost-centres/route.ts - Cost Centre Management API
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, isApiContext, apiSuccess, apiError, getListPageWindow } from '@/lib/api-utils';
import { UI_STRINGS } from "@/lib/ui-strings.constants";
import { interpolateUiString } from "@/lib/i18n";
import { writeStructuredLog } from '@/lib/observability/server-logger';
import {
  COST_CENTRE_INSERT_IF_PROJECT_EXISTS_SQL,
  COST_CENTRE_LOOKUP_MAX_OPTIONS,
  COST_CENTRE_NORMALIZED_NAME_EXISTS_SQL,
  COST_CENTRE_SEARCH_MAX_LENGTH,
  TENANT_COST_CENTRE_CODE_EXISTS_SQL,
  TENANT_COST_CENTRE_INSERT_SQL,
  TENANT_COST_CENTRE_UPSERT_BEFORE_PROJECT_LINK_SQL,
} from './route.constants';
import { AUDIT_LOG_INSERT_AFTER_CHANGE_SQL } from '@/lib/d1-batch.constants';
import { writeD1BatchAtomically } from '@/lib/d1-batch';
import type { Prisma } from '@prisma/client';
import { readByD1FilterChunks } from '@/lib/d1-query';

function buildCostCentreSearchOr(search: string) {
  return [
    { code: { contains: search } },
    { name: { contains: search } },
    { location: { contains: search } },
    { floorZone: { contains: search } },
  ];
}

function summarizeCostCentreBudgets(
  rows: Array<{ id: string; areaSqFt: number | null; project?: { id: string; projectCode: string; name: string } | null }>,
  budgetByCostCentre: Map<string | null, { totalAmount: number | null; approvedAmount: number | null; pendingAmount: number | null }>,
) {
  return rows.map((costCentre) => {
    const budgets = budgetByCostCentre.get(costCentre.id);
    const totalBudget = budgets?.totalAmount || 0;
    const approvedBudget = budgets?.approvedAmount || 0;
    const pendingBudget = budgets?.pendingAmount || 0;
    const ratePerSqFt = costCentre.areaSqFt && costCentre.areaSqFt > 0 ? approvedBudget / costCentre.areaSqFt : null;
    return {
      ...costCentre,
      totalBudget,
      approvedBudget,
      pendingBudget,
      ratePerSqFt: ratePerSqFt === null ? null : Math.round(ratePerSqFt * 100) / 100,
    };
  });
}

async function loadBudgetSumsForCostCentres(tenantId: string, costCentreIds: string[]) {
  if (costCentreIds.length === 0) {
    return new Map<string | null, { totalAmount: number | null; approvedAmount: number | null; pendingAmount: number | null }>();
  }
  const budgetGroups = await readByD1FilterChunks(costCentreIds, (chunk) => prisma.budget.groupBy({
    by: ['costCentreId'],
    where: { tenantId, costCentreId: { in: chunk } },
    _sum: { totalAmount: true, approvedAmount: true, pendingAmount: true },
  }));
  return new Map(budgetGroups.map((group) => [group.costCentreId, group._sum]));
}


export async function GET(req: NextRequest) {
  const ctx = await requireAuth('COST_CENTRE_VIEW');
  if (!isApiContext(ctx)) return ctx;

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get('projectId')?.trim() || '';
  const costCentreId = searchParams.get('costCentreId')?.trim() || '';
  const scope = searchParams.get('scope')?.trim() || '';
  const search = (searchParams.get('search') || '').trim().slice(0, COST_CENTRE_SEARCH_MAX_LENGTH);

  const startedAt = Date.now();
  try {
    if (scope === 'tenant') {
      const tenantWhere: Prisma.TenantCostCentreWhereInput = {
        tenantId: ctx.tenantId,
        status: 'ACTIVE',
        ...(costCentreId ? { id: costCentreId } : {}),
        ...(search ? { OR: buildCostCentreSearchOr(search) } : {}),
      };
      if (searchParams.has('page') || searchParams.has('pageSize')) {
        const pageWindow = getListPageWindow(searchParams);
        const [rows, total] = await Promise.all([
          prisma.tenantCostCentre.findMany({
            where: tenantWhere,
            skip: pageWindow.skip,
            take: pageWindow.pageSize + 1,
            select: {
              id: true,
              tenantId: true,
              code: true,
              name: true,
              description: true,
              areaSqFt: true,
              location: true,
              floorZone: true,
              status: true,
            },
            orderBy: [{ code: 'asc' }, { id: 'asc' }],
          }),
          prisma.tenantCostCentre.count({ where: tenantWhere }),
        ]);
        const hasMore = rows.length > pageWindow.pageSize;
        const costCentres = (hasMore ? rows.slice(0, pageWindow.pageSize) : rows).map((row) => ({
          ...row,
          projectId: null,
          project: null,
        }));
        return apiSuccess({
          costCentres,
          pagination: { page: pageWindow.page, pageSize: pageWindow.pageSize, total, hasMore },
        });
      }

      const lookupRows = await prisma.tenantCostCentre.findMany({
        where: tenantWhere,
        orderBy: [{ code: 'asc' }, { id: 'asc' }],
        take: COST_CENTRE_LOOKUP_MAX_OPTIONS + 1,
        select: {
          id: true,
          tenantId: true,
          code: true,
          name: true,
          description: true,
          areaSqFt: true,
          location: true,
          floorZone: true,
          status: true,
        },
      });
      const hasMore = lookupRows.length > COST_CENTRE_LOOKUP_MAX_OPTIONS;
      const costCentres = (hasMore ? lookupRows.slice(0, COST_CENTRE_LOOKUP_MAX_OPTIONS) : lookupRows).map((row) => ({
        ...row,
        projectId: null,
        project: null,
      }));
      if (hasMore) {
        await writeStructuredLog('warn', 'cost_centre.lookup_truncated', {
          operation: 'load_tenant_cost_centre_lookup', route: '/api/cost-centres',
          requestId: req.headers.get('x-request-id'), tenantId: ctx.tenantId,
          userId: ctx.userId, projectId: null, searchLength: search.length,
          limit: COST_CENTRE_LOOKUP_MAX_OPTIONS,
        });
      }
      const response = apiSuccess(costCentres);
      response.headers.set('x-cost-centre-has-more', String(hasMore));
      response.headers.set('x-cost-centre-limit', String(COST_CENTRE_LOOKUP_MAX_OPTIONS));
      return response;
    }

    const isPaged = searchParams.has('page') || searchParams.has('pageSize');
    if (isPaged && !projectId) {
      const pageWindow = getListPageWindow(searchParams);
      const tenantWhere: Prisma.TenantCostCentreWhereInput = {
        tenantId: ctx.tenantId,
        ...(costCentreId ? { id: costCentreId } : {}),
        ...(search ? { OR: buildCostCentreSearchOr(search) } : {}),
      };
      const budgetWhere: Prisma.BudgetWhereInput = {
        tenantId: ctx.tenantId,
        costCentre: {
          is: {
            tenantId: ctx.tenantId,
            ...(costCentreId ? { OR: [{ id: costCentreId }, { tenantCostCentreId: costCentreId }] } : {}),
            ...(search ? { OR: buildCostCentreSearchOr(search) } : {}),
          },
        },
      };
      const [rows, total, areaAggregate, budgetAggregate] = await Promise.all([
        prisma.tenantCostCentre.findMany({
          where: tenantWhere,
          skip: pageWindow.skip,
          take: pageWindow.pageSize + 1,
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            areaSqFt: true,
            location: true,
            floorZone: true,
            status: true,
            costCentres: {
              select: {
                id: true,
                projectId: true,
                project: { select: { id: true, projectCode: true, name: true } },
              },
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: 10,
            },
            _count: { select: { costCentres: true } },
          },
          orderBy: [{ code: 'asc' }, { id: 'asc' }],
        }),
        prisma.tenantCostCentre.count({ where: tenantWhere }),
        prisma.tenantCostCentre.aggregate({ where: tenantWhere, _sum: { areaSqFt: true } }),
        prisma.budget.aggregate({
          where: budgetWhere,
          _sum: { totalAmount: true, approvedAmount: true, pendingAmount: true },
        }),
      ]);
      const hasMore = rows.length > pageWindow.pageSize;
      const masterRows = hasMore ? rows.slice(0, pageWindow.pageSize) : rows;
      const linkedCostCentreIds = masterRows.flatMap((row) => row.costCentres.map((cc) => cc.id));
      const budgetByCostCentre = await loadBudgetSumsForCostCentres(ctx.tenantId, linkedCostCentreIds);

      return apiSuccess({
        costCentres: masterRows.map((master) => {
          const linked = master.costCentres;
          const primary = linked[0] || null;
          let totalBudget = 0;
          let approvedBudget = 0;
          let pendingBudget = 0;
          for (const cc of linked) {
            const sums = budgetByCostCentre.get(cc.id);
            totalBudget += sums?.totalAmount || 0;
            approvedBudget += sums?.approvedAmount || 0;
            pendingBudget += sums?.pendingAmount || 0;
          }
          const ratePerSqFt = master.areaSqFt && master.areaSqFt > 0 ? approvedBudget / master.areaSqFt : null;
          return {
            id: master.id,
            tenantCostCentreId: master.id,
            projectId: primary?.projectId || null,
            linkedCostCentreId: primary?.id || null,
            linkedProjectsCount: master._count?.costCentres ?? linked.length,
            linkedProjects: linked.map((cc) => cc.project),
            code: master.code,
            name: master.name,
            description: master.description,
            areaSqFt: master.areaSqFt,
            location: master.location,
            floorZone: master.floorZone,
            status: master.status,
            project: primary?.project || null,
            totalBudget,
            approvedBudget,
            pendingBudget,
            ratePerSqFt: ratePerSqFt === null ? null : Math.round(ratePerSqFt * 100) / 100,
          };
        }),
        pagination: { page: pageWindow.page, pageSize: pageWindow.pageSize, total, hasMore },
        summary: {
          totalAreaSqFt: areaAggregate._sum.areaSqFt || 0,
          totalBudget: budgetAggregate._sum.totalAmount || 0,
          approvedBudget: budgetAggregate._sum.approvedAmount || 0,
          pendingBudget: budgetAggregate._sum.pendingAmount || 0,
        },
      });
    }

    const where: Prisma.CostCentreWhereInput = {
      tenantId: ctx.tenantId,
    };

    if (projectId) where.projectId = projectId;
    if (costCentreId) where.id = costCentreId;
    if (search) {
      where.OR = buildCostCentreSearchOr(search);
    }

    if (isPaged) {
      const pageWindow = getListPageWindow(searchParams);
      const budgetWhere: Prisma.BudgetWhereInput = {
        tenantId: ctx.tenantId,
        costCentre: { is: where },
      };
      const [rows, total, areaAggregate, budgetAggregate] = await Promise.all([
        prisma.costCentre.findMany({
          where,
          skip: pageWindow.skip,
          take: pageWindow.pageSize + 1,
          select: {
            id: true,
            projectId: true,
            tenantCostCentreId: true,
            code: true,
            name: true,
            description: true,
            areaSqFt: true,
            location: true,
            floorZone: true,
            status: true,
            project: { select: { id: true, projectCode: true, name: true } },
          },
          orderBy: [{ code: 'asc' }, { id: 'asc' }],
        }),
        prisma.costCentre.count({ where }),
        prisma.costCentre.aggregate({ where, _sum: { areaSqFt: true } }),
        prisma.budget.aggregate({
          where: budgetWhere,
          _sum: { totalAmount: true, approvedAmount: true, pendingAmount: true },
        }),
      ]);
      const hasMore = rows.length > pageWindow.pageSize;
      const costCentres = hasMore ? rows.slice(0, pageWindow.pageSize) : rows;
      const budgetByCostCentre = await loadBudgetSumsForCostCentres(ctx.tenantId, costCentres.map(({ id }) => id));

      return apiSuccess({
        costCentres: summarizeCostCentreBudgets(costCentres, budgetByCostCentre),
        pagination: { page: pageWindow.page, pageSize: pageWindow.pageSize, total, hasMore },
        summary: {
          totalAreaSqFt: areaAggregate._sum.areaSqFt || 0,
          totalBudget: budgetAggregate._sum.totalAmount || 0,
          approvedBudget: budgetAggregate._sum.approvedAmount || 0,
          pendingBudget: budgetAggregate._sum.pendingAmount || 0,
        },
      });
    }

    // Project-scoped form dropdowns keep their array contract, but budget history
    // is reduced in D1 and never expanded into every option response.
    const lookupRows = await prisma.costCentre.findMany({
      where,
      orderBy: [{ code: 'asc' }, { id: 'asc' }],
      take: COST_CENTRE_LOOKUP_MAX_OPTIONS + 1,
      select: {
        id: true, tenantId: true, projectId: true, code: true, name: true, description: true,
        areaSqFt: true, location: true, floorZone: true, status: true,
        project: { select: { id: true, projectCode: true, name: true, areaSqFt: true } },
      },
    });
    const hasMore = lookupRows.length > COST_CENTRE_LOOKUP_MAX_OPTIONS;
    const costCentres = hasMore ? lookupRows.slice(0, COST_CENTRE_LOOKUP_MAX_OPTIONS) : lookupRows;
    const budgetByCostCentre = await loadBudgetSumsForCostCentres(ctx.tenantId, costCentres.map(({ id }) => id));

    if (hasMore) {
      await writeStructuredLog('warn', 'cost_centre.lookup_truncated', {
        operation: 'load_cost_centre_lookup', route: '/api/cost-centres',
        requestId: req.headers.get('x-request-id'), tenantId: ctx.tenantId,
        userId: ctx.userId, projectId: projectId || null, searchLength: search.length,
        limit: COST_CENTRE_LOOKUP_MAX_OPTIONS,
      });
    }
    const enriched = summarizeCostCentreBudgets(costCentres, budgetByCostCentre);
    const response = apiSuccess(enriched);
    response.headers.set('x-cost-centre-has-more', String(hasMore));
    response.headers.set('x-cost-centre-limit', String(COST_CENTRE_LOOKUP_MAX_OPTIONS));
    return response;
  } catch (error) {
    await writeStructuredLog('error', 'cost_centre.list_read_failed', {
      operation: 'list_cost_centres',
      route: '/api/cost-centres',
      requestId: req.headers.get('x-request-id'),
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      projectId: projectId || null,
      searchLength: search.length,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error
        ? { name: error.name, message: error.message.slice(0, 400) }
        : { type: typeof error },
    });
    return apiError(UI_STRINGS.common.userMessages.failedToFetchCostCentres, 500);
  }
}

export async function POST(req: NextRequest) {
  const ctx = await requireAuth('COST_CENTRE_CREATE');
  if (!isApiContext(ctx)) return ctx;

  const startedAt = Date.now();
  let projectId: string | null = null;
  let costCentreCode: string | null = null;
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return apiError(UI_STRINGS.common.invalidRequestBody, 400);
    }
    const payload = body as Record<string, unknown>;
    const { projectId: rawProjectId, code, name, description, areaSqFt, location, floorZone } = payload;

    if (rawProjectId !== undefined && rawProjectId !== null && typeof rawProjectId !== 'string') {
      return apiError(UI_STRINGS.common.invalidRequestBody, 400);
    }
    if (typeof code !== 'string' || !code.trim() || typeof name !== 'string' || !name.trim()) {
      return apiError(UI_STRINGS.appApiCostCentresRoute.costCentreCodeAndNameAreMandatory, 400);
    }
    const normalizedProjectId = typeof rawProjectId === 'string' && rawProjectId.trim() ? rawProjectId.trim() : null;
    const normalizedCode = code.trim();
    const normalizedName = name.trim();
    projectId = normalizedProjectId;
    costCentreCode = normalizedCode;
    const parsedArea = areaSqFt === null || areaSqFt === undefined || areaSqFt === '' ? null : Number(areaSqFt);
    if (parsedArea !== null && (!Number.isFinite(parsedArea) || parsedArea < 0)) {
      return apiError(UI_STRINGS.common.invalidRequestBody, 400);
    }

    const normalizedDescription = typeof description === 'string' ? description.trim() || null : null;
    const normalizedLocation = typeof location === 'string' ? location.trim() || null : null;
    const normalizedFloorZone = typeof floorZone === 'string' ? floorZone.trim() || null : null;
    const now = new Date();

    // Primary tenant-first creation flow: create standalone Cost Centre without requiring a project.
    if (!normalizedProjectId) {
      const existingMaster = await prisma.tenantCostCentre.findFirst({
        where: { tenantId: ctx.tenantId, code: normalizedCode },
        select: { id: true },
      });
      if (existingMaster) {
        return apiError(interpolateUiString(UI_STRINGS.appApiCostCentresRoute.costCentreCodeCodeAlreadyExistsForThisTenant, { code: normalizedCode }), 409);
      }

      const tenantCostCentre = {
        id: crypto.randomUUID(),
        tenantId: ctx.tenantId,
        code: normalizedCode,
        name: normalizedName,
        description: normalizedDescription,
        areaSqFt: parsedArea,
        location: normalizedLocation,
        floorZone: normalizedFloorZone,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.userId,
      };
      const descriptionText = interpolateUiString(UI_STRINGS.appApiCostCentresRoute.costCentreCreatedCodeNameValue3Sqft, {
        code: tenantCostCentre.code,
        name: tenantCostCentre.name,
        value3: tenantCostCentre.areaSqFt || 0,
      });
      const results = await writeD1BatchAtomically([
        {
          sql: TENANT_COST_CENTRE_INSERT_SQL,
          values: [
            tenantCostCentre.id, tenantCostCentre.tenantId, tenantCostCentre.code, tenantCostCentre.name,
            tenantCostCentre.description, tenantCostCentre.areaSqFt, tenantCostCentre.location,
            tenantCostCentre.floorZone, tenantCostCentre.status, now, now, tenantCostCentre.createdBy,
            ctx.tenantId, ctx.tenantId, normalizedCode,
          ],
        },
        {
          sql: AUDIT_LOG_INSERT_AFTER_CHANGE_SQL,
          values: [
            crypto.randomUUID(), ctx.tenantId, ctx.userId, null, 'COST_CENTRE', tenantCostCentre.id,
            'COST_CENTRE_CREATED', descriptionText, null, JSON.stringify(tenantCostCentre), null, null, now,
          ],
        },
        {
          sql: TENANT_COST_CENTRE_CODE_EXISTS_SQL,
          values: [ctx.tenantId, normalizedCode],
        },
      ]);
      const inserted = Number(results[0]?.meta?.changes || 0) === 1;
      const audited = Number(results[1]?.meta?.changes || 0) === 1;
      if (!inserted || !audited) {
        const duplicateCode = results[2]?.results?.[0] as { id?: string } | undefined;
        if (duplicateCode?.id) {
          return apiError(interpolateUiString(UI_STRINGS.appApiCostCentresRoute.costCentreCodeCodeAlreadyExistsForThisTenant, { code: normalizedCode }), 409);
        }
        await writeStructuredLog('warn', 'cost_centre.creation_precondition_failed', {
          operation: 'create_tenant_cost_centre',
          route: '/api/cost-centres',
          requestId: req.headers.get('x-request-id'),
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          costCentreCode: normalizedCode,
          insertChanges: Number(results[0]?.meta?.changes || 0),
          auditChanges: Number(results[1]?.meta?.changes || 0),
        });
        return apiError(UI_STRINGS.common.userMessages.failedToCreateCostCentre2, 409);
      }

      return apiSuccess({
        ...tenantCostCentre,
        tenantCostCentreId: tenantCostCentre.id,
        projectId: null,
        project: null,
        linkedProjectsCount: 0,
        linkedProjects: [],
        totalBudget: 0,
        approvedBudget: 0,
        pendingBudget: 0,
        ratePerSqFt: null,
      }, 201);
    }

    // Legacy optional project-linked creation path (kept for automated scripts / API callers)
    const project = await prisma.project.findFirst({
      where: { id: normalizedProjectId, tenantId: ctx.tenantId },
    });
    if (!project) {
      return apiError(UI_STRINGS.appApiCostCentresRoute.projectNotFoundOrInaccessible, 404, { route: '/api/cost-centres', method: 'POST' });
    }

    const existing = await prisma.costCentre.findUnique({
      where: {
        tenantId_projectId_code: {
          tenantId: ctx.tenantId,
          projectId: normalizedProjectId,
          code: normalizedCode,
        },
      },
    });
    if (existing) {
      return apiError(interpolateUiString(UI_STRINGS.appApiCostCentresRoute.costCentreCodeCodeAlreadyExistsForThisProject, { "code": normalizedCode }), 409);
    }

    const masterCandidateId = crypto.randomUUID();
    const costCentre = {
      id: crypto.randomUUID(),
      tenantId: ctx.tenantId,
      projectId: normalizedProjectId,
      code: normalizedCode,
      name: normalizedName,
      description: normalizedDescription,
      areaSqFt: parsedArea,
      location: normalizedLocation,
      floorZone: normalizedFloorZone,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.userId,
    };
    const descriptionText = interpolateUiString(UI_STRINGS.appApiCostCentresRoute.costCentreCreatedCodeNameValue3Sqft, {
      code: costCentre.code,
      name: costCentre.name,
      value3: costCentre.areaSqFt || 0,
    });
    const results = await writeD1BatchAtomically([
      {
        sql: TENANT_COST_CENTRE_UPSERT_BEFORE_PROJECT_LINK_SQL,
        values: [
          masterCandidateId, costCentre.tenantId, costCentre.code, costCentre.name, costCentre.description,
          costCentre.areaSqFt, costCentre.location, costCentre.floorZone, costCentre.status, now, now, costCentre.createdBy,
          normalizedProjectId, ctx.tenantId,
        ],
      },
      {
        sql: COST_CENTRE_INSERT_IF_PROJECT_EXISTS_SQL,
        values: [
          costCentre.id, costCentre.tenantId, costCentre.projectId, ctx.tenantId, costCentre.code,
          costCentre.code, costCentre.name, costCentre.description, costCentre.areaSqFt,
          costCentre.location, costCentre.floorZone, costCentre.status, now, now, costCentre.createdBy,
          normalizedProjectId, ctx.tenantId,
        ],
      },
      {
        sql: AUDIT_LOG_INSERT_AFTER_CHANGE_SQL,
        values: [
          crypto.randomUUID(), ctx.tenantId, ctx.userId, normalizedProjectId, 'COST_CENTRE', costCentre.id,
          'COST_CENTRE_CREATED', descriptionText, null, JSON.stringify(costCentre), null, null, now,
        ],
      },
      {
        sql: COST_CENTRE_NORMALIZED_NAME_EXISTS_SQL,
        values: [ctx.tenantId, normalizedProjectId, normalizedName],
      },
    ]);
    const inserted = Number(results[1]?.meta?.changes || 0) === 1;
    const audited = Number(results[2]?.meta?.changes || 0) === 1;
    if (!inserted || !audited) {
      const duplicateName = results[3]?.results?.[0] as { id?: string } | undefined;
      if (duplicateName?.id) {
        try {
          await writeStructuredLog('warn', 'cost_centre.duplicate_name_conflict', {
            operation: 'create_cost_centre', route: '/api/cost-centres',
            requestId: req.headers.get('x-request-id') || null,
            tenantId: ctx.tenantId, userId: ctx.userId, projectId: normalizedProjectId,
            duplicateCostCentreId: duplicateName.id,
          });
        } catch {
          // Keep the conflict response stable if optional log storage is unavailable.
        }
        return apiError(UI_STRINGS.appApiCostCentresRoute.costCentreNameAlreadyExistsForThisProject, 409);
      }
      await writeStructuredLog('warn', 'cost_centre.creation_precondition_failed', {
        operation: 'create_cost_centre',
        route: '/api/cost-centres',
        requestId: req.headers.get('x-request-id'),
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        projectId: normalizedProjectId,
        costCentreCode: normalizedCode,
        insertChanges: Number(results[1]?.meta?.changes || 0),
        auditChanges: Number(results[2]?.meta?.changes || 0),
      });
      return apiError(UI_STRINGS.common.userMessages.failedToCreateCostCentre2, 409);
    }
    return apiSuccess(costCentre, 201);
  } catch (error) {
    const uniqueConflict = error instanceof Error && /unique constraint|unique failed|P2002/i.test(error.message);
    await writeStructuredLog(uniqueConflict ? 'warn' : 'error', uniqueConflict ? 'cost_centre.duplicate_conflict' : 'cost_centre.creation_failed', {
      operation: 'create_cost_centre',
      route: '/api/cost-centres',
      requestId: req.headers.get('x-request-id'),
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      projectId,
      costCentreCode,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error
        ? { name: error.name, message: error.message.slice(0, 400) }
        : { type: typeof error },
    });
    if (uniqueConflict && costCentreCode) {
      return apiError(UI_STRINGS.appApiCostCentresRoute.costCentreCodeOrNameAlreadyExistsForThisProject, 409);
    }
    return apiError(UI_STRINGS.common.userMessages.failedToCreateCostCentre2, 500);
  }
}
