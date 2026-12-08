// app/api/projects/[id]/route.ts
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, isApiContext, apiError, apiSuccess } from '@/lib/api-utils';
import { getUserProjectAccessFilter } from '@/lib/project-auth';
import { runAuditedD1UpdateAtomically } from '@/lib/audited-update';
import { UI_STRINGS } from "@/lib/ui-strings.constants";
import { interpolateUiString } from "@/lib/i18n";
import { writeStructuredLog } from '@/lib/observability/server-logger';
import { writeD1BatchAtomically } from '@/lib/d1-batch';
import { PROJECT_MATERIALIZE_COST_CENTRE_SQL } from '@/lib/d1-batch.constants';

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { code?: unknown; message?: unknown };
  return value.code === 'P2002' || (typeof value.message === 'string' && /unique constraint|unique failed/i.test(value.message));
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireAuth('PROJECT_VIEW');
  if (!isApiContext(ctx)) return ctx;
  const { id } = await params;
  const startedAt = Date.now();

  let project;
  try {
    const projectAccessFilter = await getUserProjectAccessFilter(ctx.userId, ctx.role, ctx.tenantId);
    project = await prisma.project.findFirst({
      where: { id, tenantId: ctx.tenantId, ...(projectAccessFilter || {}) },
      select: {
        id: true,
        projectCode: true,
        name: true,
        description: true,
        sector: true,
        projectType: true,
        location: true,
        address: true,
        city: true,
        state: true,
        country: true,
        areaSqFt: true,
        costCentre: true,
        costCentreId: true,
        costCentreMaster: { select: { id: true, code: true, name: true } },
        costCentres: {
          select: { id: true, code: true, name: true, status: true },
          orderBy: [{ code: 'asc' }, { id: 'asc' }],
          take: 50,
        },
        projectOwner: true,
        budget: true,
        currency: true,
        businessUnit: true,
        status: true,
        createdAt: true,
        team: {
          select: {
            id: true,
            projectRole: true,
            assignedAt: true,
            user: { select: { id: true, name: true, email: true, role: true } },
          },
          orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
          take: 100,
        },
        boqs: {
          select: {
            id: true,
            boqCode: true,
            status: true,
            updatedAt: true,
            revisions: {
              select: { id: true, revisionCode: true, revisionNumber: true, status: true, totalLines: true, qualityScore: true, createdAt: true },
              orderBy: [{ revisionNumber: 'desc' }, { id: 'desc' }],
              take: 50,
            },
            _count: { select: { revisions: true } },
          },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
        documents: {
          select: { id: true, name: true, fileType: true, fileSize: true, uploadedBy: true, uploadedAt: true, category: true },
          orderBy: [{ uploadedAt: 'desc' }, { id: 'desc' }],
          take: 50,
        },
        auditLogs: {
          select: {
            id: true,
            action: true,
            description: true,
            createdAt: true,
            user: { select: { name: true, email: true } },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 30,
        },
        _count: { select: { team: true, documents: true } },
      },
    });
  } catch (error) {
    await writeStructuredLog('error', 'project.detail_read_failed', {
      operation: 'read_project_detail',
      route: '/api/projects/[id]',
      requestId: req.headers.get('x-request-id') || req.headers.get('cf-ray') || undefined,
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      projectId: id,
      durationMs: Date.now() - startedAt,
      error: { name: error instanceof Error ? error.name : 'UnknownError' },
    });
    return apiError(UI_STRINGS.common.userMessages.failedToFetchProjects, 500);
  }

  if (!project) return apiError(UI_STRINGS.common.projectNotFound, 404, { route: '/api/projects/[id]', method: 'GET' });
  return apiSuccess(project);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  const ctx = await requireAuth('PROJECT_EDIT');
  if (!isApiContext(ctx)) return ctx;
  const { id } = await params;

  const projectAccessFilter = await getUserProjectAccessFilter(ctx.userId, ctx.role, ctx.tenantId);
  const existing = await prisma.project.findFirst({
    where: { id, tenantId: ctx.tenantId, ...(projectAccessFilter || {}) },
  });
  if (!existing) return apiError(UI_STRINGS.common.projectNotFound, 404, { route: '/api/projects/[id]', method: 'PUT' });

  const body = await req.json();
  let selectedCostCentre: { id: string; code: string; name: string } | null = null;
  let requestedCostCentreId: string | null | undefined;
  if (body.costCentreId !== undefined) {
    if (body.costCentreId !== null && typeof body.costCentreId !== 'string') {
      return apiError(UI_STRINGS.common.invalidRequestBody, 400);
    }
    const trimmedCostCentreId = typeof body.costCentreId === 'string' ? body.costCentreId.trim() : '';
    requestedCostCentreId = trimmedCostCentreId || null;
    if (requestedCostCentreId) {
      selectedCostCentre = await prisma.tenantCostCentre.findFirst({
        where: { id: requestedCostCentreId, tenantId: ctx.tenantId },
        select: { id: true, code: true, name: true },
      });
      if (!selectedCostCentre) {
        return apiError(UI_STRINGS.appApiProjectsRoute.selectedCostCentreNotFoundOrInaccessible, 404, { route: '/api/projects/[id]', method: 'PUT' });
      }
    }
  }
  const updateData = {
      name: body.name ?? existing.name,
      description: body.description ?? existing.description,
      sector: body.sector ?? existing.sector,
      projectType: body.projectType ?? existing.projectType,
      location: body.location ?? existing.location,
      address: body.address ?? existing.address,
      city: body.city ?? existing.city,
      state: body.state ?? existing.state,
      country: body.country ?? existing.country,
      areaSqFt: body.areaSqFt ? parseFloat(body.areaSqFt) : existing.areaSqFt,
      costCentre: selectedCostCentre ? selectedCostCentre.code : requestedCostCentreId === null ? null : (body.costCentre ?? existing.costCentre),
      ...(requestedCostCentreId !== undefined ? { costCentreId: requestedCostCentreId } : {}),
      projectOwner: body.projectOwner ?? existing.projectOwner,
      budget: body.budget ? parseFloat(body.budget) : existing.budget,
      currency: body.currency ?? existing.currency,
      status: body.status ?? existing.status,
      updatedBy: ctx.userId,
  };
  try {
    const updated = await runAuditedD1UpdateAtomically({
      table: 'project',
      id,
      tenantId: ctx.tenantId,
      data: updateData,
      route: '/api/projects/[id]',
      requestId: req.headers.get('x-request-id'),
      audit: {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        projectId: id,
        entityType: 'PROJECT',
        entityId: id,
        action: 'UPDATE',
        description: interpolateUiString(UI_STRINGS.appApiProjectsIdRoute.projectProjectCodeUpdated, { "projectCode": existing.projectCode }),
        oldValue: { status: existing.status, name: existing.name },
        newValue: { status: updateData.status, name: updateData.name },
      },
    });
    if (selectedCostCentre) {
      const nowIso = new Date().toISOString();
      await writeD1BatchAtomically([{
        sql: PROJECT_MATERIALIZE_COST_CENTRE_SQL,
        values: [crypto.randomUUID(), nowIso, nowIso, ctx.userId, selectedCostCentre.id, id, ctx.tenantId],
      }]);
    }
    return apiSuccess(updated);
  } catch (error: unknown) {
    const uniqueConflict = isUniqueConstraintError(error);
    try {
      await writeStructuredLog(uniqueConflict ? 'warn' : 'error', uniqueConflict ? 'project.duplicate_name_conflict' : 'project.update_failed', {
        operation: 'update_project', route: '/api/projects/[id]',
        requestId: req.headers.get('x-request-id') || req.headers.get('cf-ray') || undefined,
        tenantId: ctx.tenantId, userId: ctx.userId, projectId: id, durationMs: Date.now() - startedAt,
        error: error instanceof Error ? { name: error.name, message: error.message.slice(0, 400) } : { type: typeof error },
      }, 'application');
    } catch {
      // Preserve the database outcome if optional log storage is unavailable.
    }
    if (uniqueConflict) return apiError(UI_STRINGS.appApiProjectsRoute.aProjectWithThisNameAlreadyExistsForThisTenant, 409);
    return apiError(UI_STRINGS.appApiProjectsIdRoute.projectUpdateFailed, 500);
  }
}
