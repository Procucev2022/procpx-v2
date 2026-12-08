'use client';
// app/(app)/procurement/ppos/page.tsx
// Enterprise Procurement Purchase Orders (PPO) & Vendor Performance Rating Register
import { I18N_CONFIG } from '@/lib/i18n.constants';
import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  FileCheck,
  Receipt,
  ArrowRight,
  IndianRupee,
  Clock,
  CheckCircle2,
  Star,
  Award,
  RotateCcw,
  Send,
  Eye,
  Search,
  X,
  FileText,
  Building2,
  Save,
  AlertCircle,
  BarChart3,
  Landmark,
  Database,
  Info,
  SquarePen,
  ChevronDown,
} from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import { SummaryCard, SummaryCardGrid } from '@/components/ui/SummaryCard';
import EmptyState from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/Toast';
import { UI_STRINGS } from "@/lib/ui-strings.constants";
import { interpolateUiString } from "@/lib/i18n";
import { hasPermission, type UserRole } from '@/lib/permissions';
import type { PpoOrderDetailRecord, PpoOrderLineDetail } from '@app-types/app/(app)/procurement/ppos/page.types';
import {
  PPO_COMPLETABLE_STATUSES,
  PPO_COMPLETION_IDEMPOTENCY_PREFIX,
  PPO_FILTER_BUTTON_STYLE,
  PPO_MODAL_OVERLAY_STYLE,
  PPO_ROW_ACTION_BUTTON_STYLE,
} from './page.constants';


function getPpoStatusBadgeStyle(status: string): { bg: string; color: string; border: string } {
  switch (status) {
    case 'ISSUED':
      return { bg: '#DCFCE7', color: '#15803D', border: '#BBF7D0' };
    case 'CONFIRMED':
      return { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' };
    case 'COMPLETED':
      return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' };
    case 'PARTIALLY_COMPLETED':
      return { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' };
    case 'DRAFT':
    default:
      return { bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' };
  }
}

function getRatingBadgeStyle(status?: string | null): { bg: string; color: string; border: string; label: string } {
  switch (status) {
    case 'APPROVED':
      return { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', label: UI_STRINGS.common.approved };
    case 'SUBMITTED':
      return { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE', label: UI_STRINGS.common.underReview };
    case 'RETURNED_FOR_CORRECTION':
      return { bg: '#FAF5FF', color: '#7E22CE', border: '#E9D5FF', label: UI_STRINGS.common.returnedForCorrection };
    case 'DRAFT':
      return { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A', label: UI_STRINGS.common.draft };
    default:
      return { bg: '#F8FAFC', color: '#64748B', border: '#E2E8F0', label: UI_STRINGS.appAppProcurementPposPage.unrated };
  }
}

export default function PposDeskPage() {
  const toast = useToast();
  const [ppos, setPpos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalPpos, setTotalPpos] = useState(0);
  const [committedPpoValue, setCommittedPpoValue] = useState<number | null>(null);
  const [ratingCounts, setRatingCounts] = useState<Record<string, number> | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('');
  const [isProcurementUser, setIsProcurementUser] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState<'ALL' | 'NEEDS_ACTION' | 'DRAFT' | 'SUBMITTED' | 'APPROVED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Rating Modal State (Project User)
  const [selectedPpoForRating, setSelectedPpoForRating] = useState<any | null>(null);
  const [ratingForm, setRatingForm] = useState({
    qualityScore: 4,
    deliveryScore: 4,
    commercialComplianceScore: 4,
    responsivenessScore: 4,
    documentationClosureScore: 4,
    qualityComments: '',
    deliveryComments: '',
    commercialComments: '',
    responsivenessComments: '',
    documentationComments: '',
    overallImprovement: '',
  });
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  // View Rating Modal State
  const [viewRatingPpo, setViewRatingPpo] = useState<any | null>(null);
  const [selectedOrderPpo, setSelectedOrderPpo] = useState<PpoOrderDetailRecord | null>(null);
  const [loadingOrderDetail, setLoadingOrderDetail] = useState(false);
  const [orderDetailError, setOrderDetailError] = useState<string | null>(null);

  useEffect(() => {
    fetchPpos();
  }, []);

  const handleOpenOrderModal = async (ppo: PpoOrderDetailRecord) => {
    setSelectedOrderPpo(ppo);
    setOrderDetailError(null);
    setLoadingOrderDetail(true);
    try {
      const res = await fetch(`/api/procurement/ppos?ppoId=${encodeURIComponent(ppo.id)}`);
      const data = await res.json();
      if (!res.ok || !data?.ppo) {
        throw new Error(data?.error || UI_STRINGS.common.userMessages.failedToLoadPurchaseOrders);
      }
      setSelectedOrderPpo((current: PpoOrderDetailRecord | null) =>
        current?.id === ppo.id ? { ...current, ...(data.ppo as Partial<PpoOrderDetailRecord>) } : current
      );
    } catch (err: unknown) {
      setOrderDetailError(err instanceof Error ? err.message : UI_STRINGS.common.userMessages.failedToLoadPurchaseOrders);
    } finally {
      setLoadingOrderDetail(false);
    }
  };

  const fetchPpos = async (requestedPage = 1, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/procurement/ppos?page=${requestedPage}&pageSize=50`);
      const data = await res.json();
      if (data.ppos) {
        setPpos((previous) => append ? [...previous, ...data.ppos] : data.ppos);
        setPage(data.page ?? requestedPage);
        setTotalPages(data.totalPages ?? 1);
        setTotalPpos(data.total ?? data.ppos.length);
        setCommittedPpoValue(typeof data.totalCommittedValue === 'number' ? data.totalCommittedValue : null);
        setRatingCounts(data.ratingCounts && typeof data.ratingCounts === 'object' ? data.ratingCounts : null);
      }
      if (data.currentUserRole) setCurrentUserRole(data.currentUserRole);
      if (typeof data.isProcurementUser === 'boolean') {
        setIsProcurementUser(data.isProcurementUser);
      } else if (data.currentUserRole === 'PROCUREMENT_USER') {
        setIsProcurementUser(true);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  };

  const isProjectUser = currentUserRole === 'PROJECT_USER' || currentUserRole === 'SUPER_ADMIN' || currentUserRole === 'CLIENT_ADMIN';
  const canRecordCompletion = hasPermission(currentUserRole as UserRole, 'ACTUAL_COST_CREATE');
  const canViewRfqs = hasPermission(currentUserRole as UserRole, 'RFQ_VIEW');
  const [completingPpoId, setCompletingPpoId] = useState<string | null>(null);

  // Records full completion of all remaining PPO quantities at the agreed rates.
  // This posts actual cost so Budget vs Actual reflects executed orders.
  const handleRecordCompletion = async (ppo: { id: string; ppoNumber: string }) => {
    if (!window.confirm(interpolateUiString(UI_STRINGS.appAppProcurementPposPage.confirmRecordCompletion, { ppoNumber: ppo.ppoNumber }))) return;
    setCompletingPpoId(ppo.id);
    try {
      const res = await fetch(`/api/procurement/ppos/${ppo.id}/complete`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `${PPO_COMPLETION_IDEMPOTENCY_PREFIX}-${ppo.id}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || UI_STRINGS.appAppProcurementPposPage.completionFailed);
      toast.success(
        UI_STRINGS.appAppProcurementPposPage.completionRecorded,
        ppo.ppoNumber,
        interpolateUiString(UI_STRINGS.appAppProcurementPposPage.completionRecordedMessage, { ppoNumber: ppo.ppoNumber }),
      );
      await fetchPpos();
    } catch (err: unknown) {
      toast.error({
        title: UI_STRINGS.appAppProcurementPposPage.completionFailed,
        message: (err as Error).message,
        recordNumber: ppo.ppoNumber,
      });
    } finally {
      setCompletingPpoId(null);
    }
  };

  // Live weighted overall score calculation
  const calculatedOverallScore = useMemo(() => {
    const q = Number(ratingForm.qualityScore) || 3;
    const d = Number(ratingForm.deliveryScore) || 3;
    const c = Number(ratingForm.commercialComplianceScore) || 3;
    const r = Number(ratingForm.responsivenessScore) || 3;
    const doc = Number(ratingForm.documentationClosureScore) || 3;
    const weighted = (q * 0.30) + (d * 0.25) + (c * 0.20) + (r * 0.15) + (doc * 0.10);
    return Math.round(weighted * 10) / 10;
  }, [ratingForm]);

  // Open Rating Modal (Prefill if draft / returned)
  const handleOpenRatingModal = (ppo: any) => {
    setSelectedPpoForRating(ppo);
    setRatingError(null);
    const existing = ppo.vendorRating;
    if (existing) {
      setRatingForm({
        qualityScore: existing.qualityScore || 4,
        deliveryScore: existing.deliveryScore || 4,
        commercialComplianceScore: existing.commercialComplianceScore || 4,
        responsivenessScore: existing.responsivenessScore || 4,
        documentationClosureScore: existing.documentationClosureScore || 4,
        qualityComments: existing.qualityComments || '',
        deliveryComments: existing.deliveryComments || '',
        commercialComments: existing.commercialComments || '',
        responsivenessComments: existing.responsivenessComments || '',
        documentationComments: existing.documentationComments || '',
        overallImprovement: existing.overallImprovement || existing.comments || '',
      });
    } else {
      setRatingForm({
        qualityScore: 4,
        deliveryScore: 4,
        commercialComplianceScore: 4,
        responsivenessScore: 4,
        documentationClosureScore: 4,
        qualityComments: '',
        deliveryComments: '',
        commercialComments: '',
        responsivenessComments: '',
        documentationComments: '',
        overallImprovement: '',
      });
    }
  };

  // Save Draft or Submit
  const handleSaveOrSubmitRating = async (action: 'DRAFT' | 'SUBMIT') => {
    if (!selectedPpoForRating) return;
    const vendorId = selectedPpoForRating.vendorId || selectedPpoForRating.vendor?.id;
    if (!vendorId) {
      setRatingError(UI_STRINGS.appAppProcurementPposPage.targetVendorIDNotFoundForThisPPO);
      return;
    }

    if (action === 'SUBMIT') {
      if (
        !ratingForm.overallImprovement.trim() &&
        !ratingForm.qualityComments.trim() &&
        !ratingForm.deliveryComments.trim()
      ) {
        setRatingError(UI_STRINGS.common.pleaseProvideFeedbackOrAreasForImprovementBeforeSubmittingForProjectApproval);
        return;
      }
    }

    setSubmittingRating(true);
    setRatingError(null);

    try {
      const payload = {
        ppoId: selectedPpoForRating.id,
        action: action === 'DRAFT' ? 'SAVE_DRAFT' : 'SUBMIT',
        qualityScore: Number(ratingForm.qualityScore),
        deliveryScore: Number(ratingForm.deliveryScore),
        commercialComplianceScore: Number(ratingForm.commercialComplianceScore),
        responsivenessScore: Number(ratingForm.responsivenessScore),
        documentationClosureScore: Number(ratingForm.documentationClosureScore),
        qualityComments: ratingForm.qualityComments.trim(),
        deliveryComments: ratingForm.deliveryComments.trim(),
        commercialComments: ratingForm.commercialComments.trim(),
        responsivenessComments: ratingForm.responsivenessComments.trim(),
        documentationComments: ratingForm.documentationComments.trim(),
        overallImprovement: ratingForm.overallImprovement.trim(),
      };

      const res = await fetch(`/api/procurement/vendors/${vendorId}/ppo-ratings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setRatingError(interpolateUiString(UI_STRINGS.common.value1, { "value1": data.error || UI_STRINGS.common.userMessages.failedToRecordPerformanceAssessment }));
        return;
      }

      toast.success(
        action === 'DRAFT'
          ? interpolateUiString(UI_STRINGS.common.userMessages.performanceRatingDraftSavedFor, { "ppoNumber": selectedPpoForRating.ppoNumber })
          : interpolateUiString(UI_STRINGS.common.userMessages.assessmentSubmittedForProjectApprovalFor, { "ppoNumber": selectedPpoForRating.ppoNumber })
      );

      setSelectedPpoForRating(null);
      await fetchPpos();
    } catch (err: any) {
      console.error(err);
      setRatingError(interpolateUiString(UI_STRINGS.common.value1, { "value1": err.message || UI_STRINGS.common.userMessages.networkErrorSubmittingRating }));
    } finally {
      setSubmittingRating(false);
    }
  };

  // Metrics for Project User
  const metrics = useMemo(() => {
    const total = totalPpos || ppos.length;
    const counts = ratingCounts || ppos.reduce<Record<string, number>>((result, ppo) => {
      const status = ppo.vendorRating?.status;
      if (status) result[status] = (result[status] || 0) + 1;
      return result;
    }, {});
    const ratedCount = Object.values(counts).reduce((sum, value) => sum + value, 0);
    const unratedCount = Math.max(0, total - ratedCount);
    const draftsCount = counts.DRAFT || 0;
    const returnedCount = counts.RETURNED_FOR_CORRECTION || 0;
    const submittedCount = counts.SUBMITTED || 0;
    const approvedCount = counts.APPROVED || 0;

    return {
      total,
      unratedCount,
      draftsCount,
      returnedCount,
      submittedCount,
      approvedCount,
      needsActionCount: unratedCount + returnedCount,
      totalCommittedValue: Math.round(committedPpoValue ?? ppos.reduce((acc, p) => acc + (p.totalValue || p.totalAmount || 0), 0)),
    };
  }, [ppos, totalPpos, committedPpoValue, ratingCounts]);

  // Filtered List
  const filteredPpos = useMemo(() => {
    return ppos.filter((p) => {
      const ratingStatus = p.vendorRating?.status;

      // Tab filter
      if (activeTab === 'NEEDS_ACTION') {
        if (ratingStatus && ratingStatus !== 'RETURNED_FOR_CORRECTION') return false;
      } else if (activeTab === 'DRAFT') {
        if (ratingStatus !== 'DRAFT') return false;
      } else if (activeTab === 'SUBMITTED') {
        if (ratingStatus !== 'SUBMITTED') return false;
      } else if (activeTab === 'APPROVED') {
        if (ratingStatus !== 'APPROVED') return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesPpo = p.ppoNumber?.toLowerCase().includes(q);
        const matchesProject = p.project?.name?.toLowerCase().includes(q) || p.project?.projectCode?.toLowerCase().includes(q);
        const matchesVendor = p.vendor?.name?.toLowerCase().includes(q);
        const matchesRfq = p.rfq?.rfqNumber?.toLowerCase().includes(q);
        return matchesPpo || matchesProject || matchesVendor || matchesRfq;
      }

      return true;
    });
  }, [ppos, activeTab, searchQuery]);

  const projectBudgetHref = useMemo(() => {
    const projectIds = Array.from(
      new Set(
        ppos
          .map((p) => p.projectId || p.project?.id)
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0),
      ),
    );
    return projectIds.length === 1 ? `/budget?projectId=${encodeURIComponent(projectIds[0])}` : '/budget';
  }, [ppos]);

  return (
    <div>
      <PageHeader
        breadcrumbs={
          isProjectUser
            ? [
              { label: UI_STRINGS.appAppProcurementPposPage.vendorPerformance },
              { label: UI_STRINGS.common.pPOPerformance },
            ]
            : [
              { label: UI_STRINGS.common.procurement, href: '/procurement/rfqs' },
              { label: UI_STRINGS.appAppProcurementPposPage.pPOsOrders },
            ]
        }
        title={isProjectUser ? UI_STRINGS.appAppProcurementPposPage.pPOVendorPerformanceRating : UI_STRINGS.appAppProcurementPposPage.procurementPurchaseOrdersPPO}
        description={
          isProjectUser
            ? UI_STRINGS.appAppProcurementPposPage.projectLevelEvaluationOfCommercialOrdersExecutionQualityAcross5StandardRubrics
            : UI_STRINGS.appAppProcurementPposPage.controlledCommercialOrdersInheritedDirectlyFromApprovedBaselinesNegotiatedRates
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isProjectUser ? (
              <Link href={projectBudgetHref} className="btn btn-secondary">
                <Landmark size={15} />{UI_STRINGS.common.projectBudget}
              </Link>
            ) : (
              <Link href="/procurement/rfqs" className="btn btn-secondary">{UI_STRINGS.common.activeRFQsRegister}</Link>
            )}
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="mb-6">
        {isProjectUser ? (
          <SummaryCardGrid columns={5}>
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.totalInScopePPOs}
              value={metrics.total}
              secondary={UI_STRINGS.appAppProcurementPposPage.ordersInAssignedProjects}
              icon={<Receipt size={16} />}
              accent="default"
            />
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.needsAction}
              value={metrics.needsActionCount}
              secondary={interpolateUiString(UI_STRINGS.appAppProcurementPposPage.unratedCountUnratedReturnedCountReturned, { "unratedCount": metrics.unratedCount, "returnedCount": metrics.returnedCount })}
              icon={<AlertCircle size={16} />}
              accent="amber"
            />
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.draftsSaved}
              value={metrics.draftsCount}
              secondary={UI_STRINGS.appAppProcurementPposPage.workInProgressRatings}
              icon={<Clock size={16} />}
              accent="blue"
            />
            <SummaryCard
              label={UI_STRINGS.common.underReview}
              value={metrics.submittedCount}
              secondary={UI_STRINGS.appAppProcurementPposPage.awaitingProjectApprover}
              icon={<Send size={16} />}
              accent="blue"
            />
            <SummaryCard
              label={UI_STRINGS.common.approvedRatings}
              value={metrics.approvedCount}
              secondary={UI_STRINGS.appAppProcurementPposPage.publishedToVendorScorecard}
              icon={<CheckCircle2 size={16} />}
              accent="emerald"
            />
          </SummaryCardGrid>
        ) : (
          <SummaryCardGrid columns={4}>
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.totalIssuedPPOs}
              value={ppos.length}
              secondary={UI_STRINGS.appAppProcurementPposPage.postAwardCommercialPurchaseOrders}
              icon={<Receipt size={16} />}
              accent="default"
            />
            <SummaryCard
              label={UI_STRINGS.common.totalOrderValue}
              value={`₹ ${metrics.totalCommittedValue.toLocaleString(I18N_CONFIG.defaultLocale)}`}
              secondary={UI_STRINGS.appAppProcurementPposPage.totalCommittedCapex}
              icon={<IndianRupee size={16} />}
              accent="emerald"
            />
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.confirmedByVendors}
              value={ppos.filter((p) => p.status === 'CONFIRMED' || p.status === 'COMPLETED').length}
              secondary={UI_STRINGS.appAppProcurementPposPage.supplierAcknowledgedScheduled}
              icon={<CheckCircle2 size={16} />}
              accent="blue"
            />
            <SummaryCard
              label={UI_STRINGS.appAppProcurementPposPage.awaitingConfirmation}
              value={ppos.filter((p) => p.status === 'ISSUED' || p.status === 'DRAFT').length}
              secondary={UI_STRINGS.appAppProcurementPposPage.awaitingVendorAcceptance}
              icon={<Clock size={16} />}
              accent="amber"
            />
          </SummaryCardGrid>
        )}
      </div>

      {/* Project User Tabs & Search Controls */}
      {isProjectUser && (
        <div
          className="card"
          style={{
            background: '#ffffff',
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            padding: '14px 20px',
            marginBottom: 20,
            boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {[
                { key: 'ALL' as const, label: UI_STRINGS.appAppProcurementPposPage.allOrders, count: metrics.total },
                { key: 'NEEDS_ACTION' as const, label: UI_STRINGS.appAppProcurementPposPage.actionRequired, count: metrics.needsActionCount },
                { key: 'DRAFT' as const, label: UI_STRINGS.appAppProcurementPposPage.drafts, count: metrics.draftsCount },
                { key: 'SUBMITTED' as const, label: UI_STRINGS.appAppProcurementPposPage.underReview, count: metrics.submittedCount },
                { key: 'APPROVED' as const, label: UI_STRINGS.common.approved2, count: metrics.approvedCount },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`btn ${activeTab === tab.key ? 'btn-primary' : 'btn-secondary'}`}
                  style={PPO_FILTER_BUTTON_STYLE}
                >
                  {tab.label}{tab.count}{UI_STRINGS.common.copyc7zu6c}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative', minWidth: 260, maxWidth: 340, flex: '1 1 280px' }}>
              <Search
                size={15}
                color="#94a3b8"
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                type="text"
                placeholder={UI_STRINGS.appAppProcurementPposPage.searchPPOVendorOrProject}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="input-field"
                style={{ paddingLeft: 36, paddingRight: 12, height: 38, width: '100%', fontSize: 13 }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Register Table */}
      <Card
        title={
          isProjectUser
            ? interpolateUiString(UI_STRINGS.appAppProcurementPposPage.pPOVendorPerformanceRegisterLength, { "length": filteredPpos.length })
            : interpolateUiString(UI_STRINGS.appAppProcurementPposPage.issuedProcurementOrdersLength, { "length": ppos.length })
        }
        subtitle={
          isProjectUser
            ? UI_STRINGS.appAppProcurementPposPage.executionRatingsEvaluateDeliveryAdherenceCommercialComplianceAndQualityOnA15Scale
            : UI_STRINGS.appAppProcurementPposPage.commercialPurchaseOrdersGeneratedFromApprovedL1AwardsAndValidatedVendorNegotiations
        }
        noPadding
      >
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
            <div className="spinner" style={{ margin: '0 auto 12px' }} />
            <div style={{ fontSize: 13 }}>{UI_STRINGS.appAppProcurementPposPage.loadingPPOs}</div>
          </div>
        ) : filteredPpos.length === 0 ? (
          <div style={{ padding: 32 }}>
            <EmptyState
              icon={<FileCheck size={36} strokeWidth={1.5} color="#94a3b8" />}
              title={UI_STRINGS.appAppProcurementPposPage.noPPORecordsMatchingThisFilter}
              description={
                isProjectUser
                  ? UI_STRINGS.appAppProcurementPposPage.allPurchaseOrdersInYourAssignedProjectsAreAccountedFor
                  : UI_STRINGS.appAppProcurementPposPage.onceAnAwardRecommendationIsApprovedAPPOCanBeGeneratedAndIssued
              }
              actionText={isProjectUser ? UI_STRINGS.appAppProcurementPposPage.resetFilters : UI_STRINGS.common.viewActiveRFQs}
              actionHref={isProjectUser ? undefined : '/procurement/rfqs'}
              onAction={isProjectUser ? () => { setActiveTab('ALL'); setSearchQuery(''); } : undefined}
            />
          </div>
        ) : (
          <div className="table-container" style={{ overflowX: 'auto', width: '100%' }}>
            <table className="table enterprise-table" style={{ fontSize: 12, minWidth: 1540 }}>
              <thead>
                <tr>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 140, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy1yra1o}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 140, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copyazegob}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 130, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy1hf47eh}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, minWidth: 170, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copyugnnm6}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, minWidth: 170, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy19pmbz0}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, minWidth: 150, whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copynz3uf2}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 130, textAlign: 'right', whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy1buoj01}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 120, textAlign: 'center', whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy93dyo8}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 180, textAlign: 'center', whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copy9xneg1}</th>
                  <th style={{ padding: '9px 12px', fontWeight: 700, width: 180, textAlign: 'right', whiteSpace: 'nowrap' }}>{UI_STRINGS.appAppProcurementPposPage.copye4im6p}</th>
                </tr>
              </thead>
              <tbody>
                {filteredPpos.map((p) => {
                  const ppoNo = p.ppoNumber;
                  const rfqRef = p.rfq?.rfqNumber || '—';
                  const boqNo = p.rfq?.boqRevision?.boq?.boqCode || (p.project?.projectCode ? `BOQ-${p.project.projectCode}` : 'BOQ-000001');
                  const projectName = p.project?.name || 'Project';
                  const vendorName = p.vendor?.name || 'Assigned Vendor';
                  const packageTrade = p.rfq?.packageName || p.title || 'Civil & Interior Package';
                  const awardedValue = p.totalValue || p.totalAmount || 0;
                  const statusStyle = getPpoStatusBadgeStyle(p.status);
                  const rating = p.vendorRating;
                  const ratingBadge = getRatingBadgeStyle(rating?.status);

                  return (
                    <tr key={p.id}>
                      {/* 1. PPO No. */}
                      <td style={{ padding: '9px 12px', fontWeight: 700, color: '#D97706', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {ppoNo}
                      </td>

                      {/* 2. Reference RFQ */}
                      <td style={{ padding: '9px 12px', fontWeight: 600, color: '#2563EB', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {canViewRfqs && p.rfqId ? (
                          <Link href={`/procurement/rfqs/${p.rfqId}`} style={{ color: '#2563EB', textDecoration: 'none' }}>
                            {rfqRef}
                          </Link>
                        ) : (
                          rfqRef
                        )}
                      </td>

                      {/* 3. BOQ No. */}
                      <td style={{ padding: '9px 12px', fontWeight: 600, color: '#1E40AF', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                        {boqNo}
                      </td>

                      {/* 4. Project */}
                      <td style={{ padding: '9px 12px', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>
                        <div>{projectName}</div>
                        <div className="font-mono text-muted" style={{ fontSize: 11 }}>
                          {p.project?.projectCode}
                        </div>
                      </td>

                      {/* 5. Vendor */}
                      <td style={{ padding: '9px 12px', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap' }}>
                        <div>{vendorName}</div>
                        {p.vendor?.code && (
                          <div className="font-mono text-muted" style={{ fontSize: 11 }}>
                            {p.vendor.code}
                          </div>
                        )}
                      </td>

                      {/* 6. Package / Trade */}
                      <td style={{ padding: '9px 12px', color: '#334155', whiteSpace: 'nowrap' }}>
                        {packageTrade}
                      </td>

                      {/* 7. Awarded Value */}
                      <td style={{ padding: '9px 12px', fontWeight: 700, textAlign: 'right', color: '#059669', whiteSpace: 'nowrap' }}>{UI_STRINGS.common.copy1g8b5tg}{awardedValue.toLocaleString()}
                      </td>

                      {/* 8. PPO Status */}
                      <td style={{ padding: '9px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            backgroundColor: statusStyle.bg,
                            color: statusStyle.color,
                            border: `1px solid ${statusStyle.border}`,
                          }}
                        >
                          {p.status}
                        </span>
                      </td>

                      {/* 9. Performance Rating Status */}
                      <td style={{ padding: '9px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="flex items-center justify-center gap-1.5">
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '3px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              backgroundColor: ratingBadge.bg,
                              color: ratingBadge.color,
                              border: `1px solid ${ratingBadge.border}`,
                            }}
                          >
                            {rating?.status === 'APPROVED' && <Star size={11} className="fill-emerald-600 text-emerald-600" />}
                            {rating?.status === 'DRAFT' && <Clock size={11} />}
                            {rating?.status === 'RETURNED_FOR_CORRECTION' && <RotateCcw size={11} />}
                            {ratingBadge.label}
                          </span>
                          {rating?.overallScore && (
                            <span className="font-mono font-bold text-slate-800 text-xs">{UI_STRINGS.common.copychzfvb}{rating.overallScore}{UI_STRINGS.appAppProcurementPposPage.copyfaz6h4}</span>
                          )}
                        </div>
                      </td>

                      {/* 10. Actions */}
                      <td style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                          {isProjectUser && (
                            <>
                              {!rating && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRatingModal(p)}
                                  className="btn btn-primary btn-sm"
                                  style={PPO_ROW_ACTION_BUTTON_STYLE}
                                >
                                  <Star size={12} />{UI_STRINGS.appAppProcurementPposPage.ratePPO}</button>
                              )}

                              {rating?.status === 'DRAFT' && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRatingModal(p)}
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    ...PPO_ROW_ACTION_BUTTON_STYLE,
                                    backgroundColor: '#FEF3C7',
                                    color: '#92400E',
                                    borderColor: '#FDE68A',
                                  }}
                                >
                                  <Clock size={12} />{UI_STRINGS.appAppProcurementPposPage.resumeDraft}</button>
                              )}

                              {rating?.status === 'RETURNED_FOR_CORRECTION' && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRatingModal(p)}
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    ...PPO_ROW_ACTION_BUTTON_STYLE,
                                    backgroundColor: '#FAF5FF',
                                    color: '#7E22CE',
                                    borderColor: '#E9D5FF',
                                  }}
                                >
                                  <RotateCcw size={12} />{UI_STRINGS.appAppProcurementPposPage.reviseRating}</button>
                              )}

                              {(rating?.status === 'SUBMITTED' || rating?.status === 'APPROVED') && (
                                <button
                                  type="button"
                                  onClick={() => setViewRatingPpo(p)}
                                  className="btn btn-secondary btn-sm"
                                  style={PPO_ROW_ACTION_BUTTON_STYLE}
                                >
                                  <Eye size={12} />{UI_STRINGS.appAppProcurementPposPage.viewRating}</button>
                              )}
                            </>
                          )}

                          {isProcurementUser && rating?.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => setViewRatingPpo(p)}
                              className="btn btn-secondary btn-sm"
                              style={PPO_ROW_ACTION_BUTTON_STYLE}
                            >
                              <Eye size={12} />{UI_STRINGS.appAppProcurementPposPage.viewRating}</button>
                          )}

                          {canRecordCompletion && PPO_COMPLETABLE_STATUSES.includes(p.status) && (
                            <button
                              type="button"
                              onClick={() => handleRecordCompletion(p)}
                              disabled={completingPpoId === p.id}
                              className="btn btn-secondary btn-sm"
                              style={PPO_ROW_ACTION_BUTTON_STYLE}
                            >
                              <CheckCircle2 size={12} />
                              {completingPpoId === p.id ? UI_STRINGS.appAppProcurementPposPage.recordingCompletion : UI_STRINGS.appAppProcurementPposPage.recordCompletion}
                            </button>
                          )}

                          {canViewRfqs && p.rfqId ? (
                            <Link
                              href={`/procurement/rfqs/${p.rfqId}?tab=awarding`}
                              className="btn btn-secondary btn-sm"
                              style={{ ...PPO_ROW_ACTION_BUTTON_STYLE, textDecoration: 'none' }}
                            >{UI_STRINGS.appAppProcurementPposPage.order}<ArrowRight size={12} />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleOpenOrderModal(p)}
                              className="btn btn-secondary btn-sm"
                              style={PPO_ROW_ACTION_BUTTON_STYLE}
                            >{UI_STRINGS.appAppProcurementPposPage.order}<ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {page < totalPages && (
        <div className="flex justify-center py-4">
          <button type="button" className="btn btn-secondary" disabled={loadingMore} onClick={() => void fetchPpos(page + 1, true)}>
            {loadingMore ? UI_STRINGS.common.loading : UI_STRINGS.common.loadMore}
          </button>
          <span className="sr-only">{interpolateUiString(UI_STRINGS.common.pageValue1OfValue2, { value1: page, value2: totalPages })}</span>
        </div>
      )}

      {/* ── MODAL 1: RATE / EDIT COMPLETED PPO (PROJECT USER) ── */}
      {selectedPpoForRating && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto"
          style={PPO_MODAL_OVERLAY_STYLE}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 1080,
              maxHeight: 'calc(100vh - 56px)',
              background: '#ffffff',
              borderRadius: 14,
              border: '1px solid #cbd5e1',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              margin: 'auto',
            }}
          >
            {/* Header */}
            <div style={{ padding: '16px 24px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexShrink: 0 }}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: '#0f172a', margin: 0, lineHeight: 1.3 }}>
                  {UI_STRINGS.appAppProcurementPposPage.ratePPOPerformance}
                </h3>
                <p style={{ fontSize: 12, color: '#64748b', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                  {UI_STRINGS.common.copyjcbnww}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPpoForRating(null)}
                className="btn btn-ghost btn-sm"
                style={{ height: 32, minHeight: 32, width: 32, padding: 0, flexShrink: 0 }}
                aria-label={UI_STRINGS.common.close}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '18px 24px', overflowY: 'auto', flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Returned for Correction Alert Banner */}
              {selectedPpoForRating.vendorRating?.status === 'RETURNED_FOR_CORRECTION' && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#faf5ff',
                    border: '1px solid #e9d5ff',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#581c87',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    flexShrink: 0,
                  }}
                >
                  <RotateCcw size={16} style={{ color: '#9333ea', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <div style={{ fontWeight: 700, color: '#3b0764' }}>{UI_STRINGS.appAppProcurementPposPage.returnedByProjectApproverForCorrection}</div>
                    <div style={{ marginTop: 4, color: '#6b21a8', lineHeight: 1.45 }}>
                      <strong>{UI_STRINGS.appAppProcurementPposPage.approverFeedback}</strong>{' '}
                      {selectedPpoForRating.vendorRating?.returnReason || UI_STRINGS.appAppProcurementPposPage.pleaseReviewScoresAndCategoryCommentsAndResubmit}
                    </div>
                  </div>
                </div>
              )}

              {/* PPO Summary Card */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  background: '#ffffff',
                  padding: '14px 18px',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                  {[
                    {
                      key: 'ppo-number',
                      flex: '0.8 1 155px',
                      icon: <FileText size={18} style={{ color: '#475569' }} />,
                      label: UI_STRINGS.common.pPONumber,
                      value: selectedPpoForRating.ppoNumber,
                      valueStyle: { fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' },
                      title: selectedPpoForRating.ppoNumber,
                    },
                    {
                      key: 'vendor',
                      flex: '1.6 1 250px',
                      icon: <Building2 size={18} style={{ color: '#475569' }} />,
                      label: UI_STRINGS.common.vendor,
                      value: selectedPpoForRating.vendor?.name,
                      valueStyle: { fontWeight: 700, color: '#0f172a' },
                      title: selectedPpoForRating.vendor?.name,
                    },
                    {
                      key: 'project',
                      flex: '1.5 1 240px',
                      icon: <Landmark size={18} style={{ color: '#475569' }} />,
                      label: UI_STRINGS.common.project,
                      value: selectedPpoForRating.project?.name,
                      valueStyle: { fontWeight: 700, color: '#0f172a' },
                      title: selectedPpoForRating.project?.name,
                    },
                    {
                      key: 'order-value',
                      flex: '0.7 1 130px',
                      icon: <Database size={18} style={{ color: '#475569' }} />,
                      label: UI_STRINGS.common.orderValue,
                      prefix: UI_STRINGS.common.copy1g8b5tg,
                      value: (selectedPpoForRating.totalValue || selectedPpoForRating.totalAmount || 0).toLocaleString(I18N_CONFIG.defaultLocale),
                      valueStyle: { fontFamily: 'monospace', fontWeight: 700, color: '#059669' },
                      title: undefined,
                    },
                  ].map((item) => (
                    <div key={item.key} style={{ flex: item.flex, display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 8,
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', lineHeight: 1.3 }}>{item.label}</div>
                        <div
                          style={{
                            fontSize: 13,
                            lineHeight: 1.4,
                            whiteSpace: 'normal',
                            overflowWrap: 'anywhere',
                            ...item.valueStyle,
                          }}
                          title={item.title}
                        >
                          {'prefix' in item ? item.prefix : null}{item.value}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Computed Overall Performance Rating Banner */}
              <div
                style={{
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 10,
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 8,
                      background: '#dbeafe',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <BarChart3 size={18} style={{ color: '#1d4ed8' }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h4 style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', margin: 0, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                      {UI_STRINGS.appAppProcurementPposPage.computedOverallPerformanceRating}
                    </h4>
                    <p style={{ fontSize: 12, color: '#64748b', margin: '2px 0 0 0' }}>
                      {UI_STRINGS.appAppProcurementPposPage.weightedAccordingToApprovedCompanyPolicy10To50}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <Star size={24} style={{ color: '#f59e0b', fill: '#f59e0b', flexShrink: 0 }} />
                  <span style={{ fontSize: 28, fontWeight: 800, color: '#1e3a8a', fontFamily: 'monospace', lineHeight: 1 }}>
                    {Number(calculatedOverallScore).toFixed(1)}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#64748b' }}>{UI_STRINGS.common.copybqfq57}</span>
                </div>
              </div>

              {ratingError && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#fff1f2',
                    border: '1px solid #fecdd3',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#9f1239',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexShrink: 0,
                  }}
                >
                  <AlertCircle size={16} style={{ color: '#e11d48', flexShrink: 0 }} />
                  <span>{ratingError}</span>
                </div>
              )}

              {/* Performance Evaluation Criteria Table */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#ffffff', flexShrink: 0 }}>
                <div
                  style={{
                    padding: '11px 18px',
                    borderBottom: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <h4 style={{ fontSize: 13, fontWeight: 700, color: '#1e3a8a', margin: 0, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    {UI_STRINGS.appAppProcurementPposPage.performanceEvaluation1To5Stars}
                  </h4>
                  <div style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Info size={15} style={{ color: '#2563eb', flexShrink: 0 }} />
                    <span>{UI_STRINGS.appAppProcurementPposPage.pleaseRateEachCriterionBasedOnActualExecutionPerformanceOfThisPPO}</span>
                  </div>
                </div>

                <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 340 }}>
                  <table style={{ width: '100%', minWidth: 780, textAlign: 'left', borderCollapse: 'collapse' }}>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: '#f8fafc' }}>
                      <tr style={{ borderBottom: '1px solid #e2e8f0', fontSize: 11, fontWeight: 700, color: '#1e3a8a', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px 10px', textAlign: 'center', borderRight: '1px solid #e2e8f0', width: 48 }}>{UI_STRINGS.common.copyak280i}</th>
                        <th style={{ padding: '10px 14px', borderRight: '1px solid #e2e8f0', minWidth: 240 }}>{UI_STRINGS.appAppProcurementPposPage.evaluationCriteria}</th>
                        <th style={{ padding: '10px 10px', textAlign: 'center', borderRight: '1px solid #e2e8f0', width: 88 }}>{UI_STRINGS.appAppProcurementPposPage.weight}</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center', borderRight: '1px solid #e2e8f0', width: 140 }}>{UI_STRINGS.appAppProcurementPposPage.yourRating1To5}</th>
                        <th style={{ padding: '10px 14px', minWidth: 260 }}>{UI_STRINGS.appAppProcurementPposPage.observationsComments}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {([
                        {
                          indexLabel: UI_STRINGS.common.copyefwnq4,
                          title: UI_STRINGS.appAppProcurementPposPage.qualityOfGoodsWorkmanship,
                          description: UI_STRINGS.appAppProcurementPposPage.materialQualityWorkmanshipSpecificationsDefectsAndTestCertificates,
                          weight: UI_STRINGS.appAppProcurementPposPage.copymu73xl,
                          scoreKey: 'qualityScore',
                          commentKey: 'qualityComments',
                          placeholder: UI_STRINGS.appAppProcurementPposPage.observationsOnMaterialsFinishesDefectsAndTestCertificates,
                        },
                        {
                          indexLabel: UI_STRINGS.common.copyf9vgt1,
                          title: UI_STRINGS.appAppProcurementPposPage.deliveryScheduleAdherence,
                          description: UI_STRINGS.appAppProcurementPposPage.deliveryMilestoneComplianceLeadTimeManagementDelaysOrExpediteResponsiveness,
                          weight: UI_STRINGS.appAppProcurementPposPage.copy7g96cf,
                          scoreKey: 'deliveryScore',
                          commentKey: 'deliveryComments',
                          placeholder: UI_STRINGS.appAppProcurementPposPage.observationsOnMilestoneComplianceLeadTimesAndDelays,
                        },
                        {
                          indexLabel: UI_STRINGS.common.copyezvv42,
                          title: UI_STRINGS.appAppProcurementPposPage.costCommercialCompliance,
                          description: UI_STRINGS.appAppProcurementPposPage.billingAccuracyInvoiceSubmissionTimelinessAbsenceOfDisputedVariationClaims,
                          weight: UI_STRINGS.appAppProcurementPposPage.copy1lepepa,
                          scoreKey: 'commercialComplianceScore',
                          commentKey: 'commercialComments',
                          placeholder: UI_STRINGS.appAppProcurementPposPage.observationsOnBillingAccuracyInvoicesAndVariationClaims,
                        },
                        {
                          indexLabel: UI_STRINGS.common.copydlxun7,
                          title: UI_STRINGS.appAppProcurementPposPage.responsivenessSiteCoordination,
                          description: UI_STRINGS.appAppProcurementPposPage.supervisionOnSiteIssueResolutionAgilityProactiveCommunicationAndCoordination,
                          weight: UI_STRINGS.appAppProcurementPposPage.copy1sf41re,
                          scoreKey: 'responsivenessScore',
                          commentKey: 'responsivenessComments',
                          placeholder: UI_STRINGS.appAppProcurementPposPage.observationsOnSupervisionIssueResolutionAndCommunication,
                        },
                        {
                          indexLabel: UI_STRINGS.common.copydby8y8,
                          title: UI_STRINGS.appAppProcurementPposPage.documentationCommercialClosure,
                          description: UI_STRINGS.appAppProcurementPposPage.handoverCertificatesWarrantyCardsAsBuiltDrawingsStatutoryClearanceSubmission,
                          weight: UI_STRINGS.appAppProcurementPposPage.copynd2j77,
                          scoreKey: 'documentationClosureScore',
                          commentKey: 'documentationComments',
                          placeholder: UI_STRINGS.appAppProcurementPposPage.observationsOnHandoverCertificatesWarrantiesAndAsBuiltDocuments,
                        },
                      ] as const).map((criterion, index, rows) => (
                        <tr
                          key={criterion.scoreKey}
                          style={{ borderBottom: index < rows.length - 1 ? '1px solid #e2e8f0' : 'none', fontSize: 12 }}
                        >
                          <td style={{ padding: '12px 10px', textAlign: 'center', fontWeight: 700, color: '#334155', borderRight: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                            {criterion.indexLabel}
                          </td>
                          <td style={{ padding: '12px 14px', borderRight: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                            <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 12, lineHeight: 1.35 }}>{criterion.title}</div>
                            <div style={{ fontSize: 11, color: '#64748b', marginTop: 3, lineHeight: 1.4 }}>{criterion.description}</div>
                          </td>
                          <td style={{ padding: '12px 10px', textAlign: 'center', borderRight: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '4px 10px',
                                fontSize: 12,
                                fontWeight: 700,
                                color: '#1d4ed8',
                                background: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                borderRadius: 6,
                              }}
                            >
                              {criterion.weight}
                            </span>
                          </td>
                          <td style={{ padding: '12px 12px', textAlign: 'center', borderRight: '1px solid #e2e8f0', verticalAlign: 'middle' }}>
                            <div style={{ position: 'relative', display: 'inline-block', width: 112 }}>
                              <Star size={14} style={{ color: '#f59e0b', fill: '#f59e0b', position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                              <select
                                value={ratingForm[criterion.scoreKey]}
                                onChange={(e) => setRatingForm({ ...ratingForm, [criterion.scoreKey]: Number(e.target.value) })}
                                style={{
                                  width: '100%',
                                  height: 36,
                                  minHeight: 36,
                                  appearance: 'none',
                                  padding: '0 26px 0 28px',
                                  background: '#ffffff',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: 8,
                                  fontSize: 12,
                                  fontWeight: 700,
                                  color: '#0f172a',
                                  textAlign: 'center',
                                  cursor: 'pointer',
                                }}
                              >
                                {[
                                  { value: 5, label: UI_STRINGS.appAppProcurementPposPage.copy131sox2 },
                                  { value: 4, label: UI_STRINGS.appAppProcurementPposPage.copy1ii4svd },
                                  { value: 3, label: UI_STRINGS.appAppProcurementPposPage.copy1k6d3bg },
                                  { value: 2, label: UI_STRINGS.appAppProcurementPposPage.copy3o2tsf },
                                  { value: 1, label: UI_STRINGS.appAppProcurementPposPage.copyz9fvn6 },
                                ].map((option) => (
                                  <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                              </select>
                              <ChevronDown size={14} style={{ color: '#64748b', position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                            </div>
                          </td>
                          <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                            <textarea
                              rows={2}
                              placeholder={criterion.placeholder}
                              value={ratingForm[criterion.commentKey]}
                              onChange={(e) => setRatingForm({ ...ratingForm, [criterion.commentKey]: e.target.value })}
                              style={{
                                width: '100%',
                                minHeight: 54,
                                padding: '8px 10px',
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: 8,
                                fontSize: 12,
                                lineHeight: 1.45,
                                color: '#1e293b',
                                resize: 'vertical',
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Overall Areas for Improvement & Recommendations */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  background: '#ffffff',
                  padding: '14px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <SquarePen size={16} style={{ color: '#2563eb', marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <h4 style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', margin: 0, textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                      {UI_STRINGS.common.overallAreasForImprovementRecommendations}
                    </h4>
                    <p style={{ fontSize: 11, color: '#64748b', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                      {UI_STRINGS.appAppProcurementPposPage.summarizeKeyStrengthsRecurringBottlenecksSpecificCorrectiveActionsExpectedFromTheVendorAndRecommendationsForFutureOrders}
                    </p>
                  </div>
                </div>
                <textarea
                  rows={3}
                  placeholder={UI_STRINGS.appAppProcurementPposPage.summarizeRecurringIssuesCorrectiveActionsAndRecommendationsForFutureOrders}
                  value={ratingForm.overallImprovement}
                  onChange={(e) => setRatingForm({ ...ratingForm, overallImprovement: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: 8,
                    fontSize: 12,
                    lineHeight: 1.5,
                    color: '#1e293b',
                    resize: 'vertical',
                  }}
                />
              </div>
            </div>

            {/* Footer Actions */}
            <div style={{ padding: '14px 24px', borderTop: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setSelectedPpoForRating(null)}
                className="btn btn-secondary"
              >{UI_STRINGS.common.cancel}</button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  disabled={submittingRating}
                  onClick={() => handleSaveOrSubmitRating('DRAFT')}
                  className="btn btn-secondary"
                >
                  <Save size={15} />
                  <span>{submittingRating ? UI_STRINGS.common.saving : UI_STRINGS.common.saveDraft}</span>
                </button>

                <button
                  type="button"
                  disabled={submittingRating}
                  onClick={() => handleSaveOrSubmitRating('SUBMIT')}
                  className="btn btn-primary"
                >
                  <Send size={15} />
                  <span>{submittingRating ? UI_STRINGS.common.submitting : UI_STRINGS.common.submitForProjectApproval}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: VIEW RATING DETAIL MODAL ── */}
      {viewRatingPpo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 overflow-y-auto"
          style={PPO_MODAL_OVERLAY_STYLE}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 680,
              maxHeight: 'calc(100vh - 56px)',
              background: '#ffffff',
              borderRadius: 12,
              border: '1px solid #cbd5e1',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              margin: 'auto',
            }}
          >
            {/* Header */}
            <div style={{ padding: '14px 24px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Award size={20} color="#1d4ed8" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', margin: 0, lineHeight: 1.3 }}>
                    {UI_STRINGS.common.pPOPerformanceAssessmentDetail}
                  </h3>
                  <p style={{ fontSize: 12, color: '#64748b', margin: '3px 0 0 0', lineHeight: 1.4 }}>
                    {UI_STRINGS.appAppProcurementPposPage.order2}{' '}
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#334155' }}>
                      {viewRatingPpo.ppoNumber}
                    </span>
                    {UI_STRINGS.appAppProcurementPposPage.vendor}
                    <span style={{ fontWeight: 600, color: '#334155' }}>{viewRatingPpo.vendor?.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewRatingPpo(null)}
                className="btn btn-ghost btn-sm"
                style={{ height: 32, minHeight: 32, width: 32, padding: 0, flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div style={{ padding: '16px 24px', overflowY: 'auto', flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Score card */}
              <div
                style={{
                  padding: '12px 18px',
                  background: 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)',
                  border: '1px solid #cbd5e1',
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexShrink: 0,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    {UI_STRINGS.appAppProcurementPposPage.overallRatingScore}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Star size={22} style={{ color: '#f59e0b', fill: '#f59e0b', flexShrink: 0 }} />
                    <span style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', fontFamily: 'monospace', lineHeight: 1 }}>
                      {viewRatingPpo.vendorRating?.overallScore || UI_STRINGS.common.copy4s9bsz}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#64748b' }}>{UI_STRINGS.common.copybqfq57}</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    {UI_STRINGS.common.status}
                  </div>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '5px 12px',
                      borderRadius: 9999,
                      fontSize: 12,
                      fontWeight: 700,
                      ...getRatingBadgeStyle(viewRatingPpo.vendorRating?.status),
                    }}
                  >
                    {getRatingBadgeStyle(viewRatingPpo.vendorRating?.status).label}
                  </span>
                </div>
              </div>

              {/* Rubric Breakdown */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, background: '#ffffff', overflow: 'hidden', flexShrink: 0 }}>
                <div
                  style={{
                    padding: '9px 16px',
                    background: '#f8fafc',
                    borderBottom: '1px solid #e2e8f0',
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#1e3a8a',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {UI_STRINGS.appAppProcurementPposPage.criteriaScoreBreakdown}
                </div>
                <div
                  style={{
                    padding: '10px 12px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                    gap: 8,
                    maxHeight: 176,
                    overflowY: 'auto',
                  }}
                >
                  {[
                    { label: UI_STRINGS.appAppProcurementPposPage.quality30, score: viewRatingPpo.vendorRating?.qualityScore },
                    { label: UI_STRINGS.appAppProcurementPposPage.delivery25, score: viewRatingPpo.vendorRating?.deliveryScore },
                    { label: UI_STRINGS.appAppProcurementPposPage.commercial20, score: viewRatingPpo.vendorRating?.commercialComplianceScore },
                    { label: UI_STRINGS.appAppProcurementPposPage.responsiveness15, score: viewRatingPpo.vendorRating?.responsivenessScore },
                    { label: UI_STRINGS.appAppProcurementPposPage.documentation10, score: viewRatingPpo.vendorRating?.documentationClosureScore },
                  ].map((criterion) => (
                    <div
                      key={criterion.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        fontSize: 13,
                      }}
                    >
                      <span style={{ color: '#334155', fontWeight: 500 }}>{criterion.label}</span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '3px 9px',
                          borderRadius: 6,
                          background: '#ffffff',
                          border: '1px solid #cbd5e1',
                          fontFamily: 'monospace',
                          fontWeight: 700,
                          color: '#0f172a',
                          fontSize: 12,
                          flexShrink: 0,
                        }}
                      >
                        <Star size={12} style={{ color: '#f59e0b', fill: '#f59e0b' }} />
                        <span>{criterion.score}{UI_STRINGS.common.copy1oc1xgf}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Comments & Improvement */}
              {viewRatingPpo.vendorRating?.overallImprovement && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    {UI_STRINGS.appAppProcurementPposPage.overallAreasForImprovementRecommendations}
                  </div>
                  <div style={{ fontSize: 13, color: '#1e293b', lineHeight: 1.55 }}>
                    {viewRatingPpo.vendorRating.overallImprovement}
                  </div>
                </div>
              )}

              {/* Approver comments if approved or returned */}
              {viewRatingPpo.vendorRating?.approverComments && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    flexShrink: 0,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    {UI_STRINGS.appAppProcurementPposPage.projectApproverComments}
                  </div>
                  <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.55 }}>
                    {viewRatingPpo.vendorRating.approverComments}
                  </div>
                  {viewRatingPpo.vendorRating.approvedByName && (
                    <div style={{ fontSize: 12, color: '#64748b', paddingTop: 6, borderTop: '1px solid #e2e8f0', marginTop: 4 }}>
                      {interpolateUiString(UI_STRINGS.appAppApprovalsVendorRatingsPage.approvedByNameOnDate, {
                        name: viewRatingPpo.vendorRating.approvedByName,
                        date: new Date(viewRatingPpo.vendorRating.approvedAt).toLocaleDateString(),
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 24px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setViewRatingPpo(null)}
                className="btn btn-secondary"
              >{UI_STRINGS.common.close}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: ORDER DETAIL MODAL (PROJECT USER & DIRECT PPOS) ── */}
      {selectedOrderPpo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto"
          style={PPO_MODAL_OVERLAY_STYLE}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 960,
              maxHeight: 'calc(100vh - 56px)',
              background: '#ffffff',
              borderRadius: 14,
              border: '1px solid #cbd5e1',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              margin: 'auto',
            }}
          >
            {/* Header */}
            <div style={{ padding: '16px 24px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Receipt size={20} color="#1d4ed8" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', margin: 0, lineHeight: 1.3 }}>
                      {UI_STRINGS.appAppProcurementPposPage.purchaseOrderDetails}
                    </h3>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        backgroundColor: getPpoStatusBadgeStyle(selectedOrderPpo.status).bg,
                        color: getPpoStatusBadgeStyle(selectedOrderPpo.status).color,
                        border: `1px solid ${getPpoStatusBadgeStyle(selectedOrderPpo.status).border}`,
                      }}
                    >
                      {selectedOrderPpo.status}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12, color: '#64748b', marginTop: 3, lineHeight: 1.4 }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#1d4ed8' }}>{selectedOrderPpo.ppoNumber}</span>
                    {selectedOrderPpo.title && <span style={{ color: '#475569' }}>{selectedOrderPpo.title}</span>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderPpo(null)}
                className="btn btn-ghost btn-sm"
                style={{ height: 32, minHeight: 32, width: 32, padding: 0, flexShrink: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 24px', overflowY: 'auto', flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {orderDetailError && (
                <div
                  style={{
                    padding: '12px 16px',
                    background: '#fff1f2',
                    border: '1px solid #fecdd3',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#9f1239',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexShrink: 0,
                  }}
                >
                  <AlertCircle size={16} style={{ color: '#e11d48', flexShrink: 0 }} />
                  <span>{orderDetailError}</span>
                </div>
              )}

              {/* Order Summary Metadata */}
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  background: '#ffffff',
                  padding: '14px 18px',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                  {[
                    {
                      key: 'order-project',
                      flex: '1.4 1 230px',
                      label: UI_STRINGS.common.project,
                      value: selectedOrderPpo.project?.name || UI_STRINGS.common.copy4s9bsz,
                      mono: false,
                    },
                    {
                      key: 'order-vendor',
                      flex: '1.4 1 230px',
                      label: UI_STRINGS.common.vendor,
                      value: selectedOrderPpo.vendor?.name || UI_STRINGS.common.copy4s9bsz,
                      mono: false,
                    },
                    {
                      key: 'order-cost-centre',
                      flex: '1 1 180px',
                      label: UI_STRINGS.common.costCentre2,
                      value: selectedOrderPpo.costCentre?.name || selectedOrderPpo.costCentre?.code || UI_STRINGS.common.copy4s9bsz,
                      mono: false,
                    },
                    {
                      key: 'order-value',
                      flex: '0.8 1 140px',
                      label: UI_STRINGS.common.orderValue,
                      prefix: UI_STRINGS.common.copy1g8b5tg,
                      value: (selectedOrderPpo.totalValue || selectedOrderPpo.totalAmount || 0).toLocaleString(I18N_CONFIG.defaultLocale),
                      mono: true,
                    },
                    {
                      key: 'order-delivery-terms',
                      flex: '1.2 1 220px',
                      label: UI_STRINGS.appAppProcurementPposPage.deliveryTerms,
                      value: selectedOrderPpo.deliveryTerms || UI_STRINGS.common.copy4s9bsz,
                      mono: false,
                    },
                    {
                      key: 'order-payment-terms',
                      flex: '1.2 1 220px',
                      label: UI_STRINGS.common.paymentTerms,
                      value: selectedOrderPpo.paymentTerms || UI_STRINGS.common.copy4s9bsz,
                      mono: false,
                    },
                  ].map((field) => (
                    <div key={field.key} style={{ flex: field.flex, minWidth: 0 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', lineHeight: 1.3 }}>{field.label}</div>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: 'prefix' in field ? '#059669' : '#0f172a',
                          fontFamily: field.mono ? 'monospace' : undefined,
                          lineHeight: 1.4,
                          marginTop: 2,
                          whiteSpace: 'normal',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {'prefix' in field ? field.prefix : null}{field.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Order Line Items */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, background: '#ffffff', overflow: 'hidden', flexShrink: 0 }}>
                <div
                  style={{
                    padding: '11px 18px',
                    borderBottom: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#1e3a8a',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  {interpolateUiString(UI_STRINGS.appAppProcurementPposPage.orderLineItemsCount, {
                    count: (selectedOrderPpo.lines || []).length,
                  })}
                </div>

                {loadingOrderDetail && !selectedOrderPpo.lines ? (
                  <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: '#64748b' }}>
                    {UI_STRINGS.appAppProcurementPposPage.loadingOrderDetails}
                  </div>
                ) : (selectedOrderPpo.lines || []).length === 0 ? (
                  <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: '#64748b' }}>
                    {UI_STRINGS.appAppProcurementPposPage.noOrderLineItemsRecorded}
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: 280 }}>
                    <table style={{ width: '100%', minWidth: 680, borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead style={{ position: 'sticky', top: 0, zIndex: 1, background: '#f8fafc' }}>
                        <tr style={{ borderBottom: '1px solid #e2e8f0', fontSize: 11, fontWeight: 700, color: '#1e3a8a', textTransform: 'uppercase' }}>
                          <th style={{ padding: '10px 12px', width: 72 }}>{UI_STRINGS.common.sNo2}</th>
                          <th style={{ padding: '10px 14px', minWidth: 240 }}>{UI_STRINGS.common.itemDescription}</th>
                          <th style={{ padding: '10px 10px', textAlign: 'center', width: 72 }}>{UI_STRINGS.common.uOM}</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', width: 84 }}>{UI_STRINGS.common.quantity}</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', width: 116 }}>{UI_STRINGS.common.unitRate}</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', width: 100 }}>{UI_STRINGS.appAppProcurementPposPage.taxAmount}</th>
                          <th style={{ padding: '10px 14px', textAlign: 'right', width: 124 }}>{UI_STRINGS.common.lineTotal}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedOrderPpo.lines || []).map((line: PpoOrderLineDetail, index: number, lines: PpoOrderLineDetail[]) => (
                          <tr key={line.id || `${line.lineNumber}-${index}`} style={{ borderBottom: index < lines.length - 1 ? '1px solid #f1f5f9' : 'none', fontSize: 12 }}>
                            <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 600, color: '#475569' }}>
                              {line.lineNumber || index + 1}
                            </td>
                            <td style={{ padding: '10px 14px', color: '#0f172a' }}>
                              <div style={{ fontWeight: 600 }}>{line.itemDescription}</div>
                              {line.specification && (
                                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{line.specification}</div>
                              )}
                            </td>
                            <td style={{ padding: '10px 10px', textAlign: 'center', color: '#475569' }}>{line.uom}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'monospace' }}>{line.orderedQuantity}</td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'monospace' }}>
                              {Number(line.orderedUnitRate || 0).toLocaleString(I18N_CONFIG.defaultLocale)}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: 'monospace', color: '#475569' }}>
                              {Number(line.taxAmount || 0).toLocaleString(I18N_CONFIG.defaultLocale)}
                            </td>
                            <td style={{ padding: '10px 14px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>
                              {Number(line.totalOrderValue || line.orderedAmount || 0).toLocaleString(I18N_CONFIG.defaultLocale)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 24px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setSelectedOrderPpo(null)}
                className="btn btn-secondary"
              >{UI_STRINGS.common.close}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
