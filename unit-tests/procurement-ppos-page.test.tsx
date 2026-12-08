/** @jest-environment jsdom */

import { UI_STRINGS } from '@/lib/ui-strings.constants';

import { uiStringPattern, interpolateUiString } from '@/lib/i18n';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PposDeskPage from '../src/app/(app)/procurement/ppos/page';

const toastSuccess = jest.fn();
const toastError = jest.fn();
const originalFetch = global.fetch;
const fetchMock = jest.fn();
let responseData: any;
let postResponse: any;

jest.mock('next/link', () => ({ __esModule: true, default: ({ children, ...props }: any) => <a {...props}>{children}</a> }));
jest.mock('../src/components/ui/Toast', () => ({ useToast: () => ({ success: toastSuccess, error: toastError }) }));
jest.mock('../src/components/ui/PageHeader', () => ({ __esModule: true, default: ({ title, description, actions }: any) => <header><h1>{title}</h1><p>{description}</p>{actions}</header> }));
jest.mock('../src/components/ui/Card', () => ({ __esModule: true, default: ({ title, subtitle, children }: any) => <section><h2>{title}</h2><p>{subtitle}</p>{children}</section> }));
jest.mock('../src/components/ui/SummaryCard', () => ({
  SummaryCardGrid: ({ children }: any) => <div>{children}</div>,
  SummaryCard: ({ label, value, secondary }: any) => <div><span>{label}</span><strong>{value}</strong><small>{secondary}</small></div>,
}));
jest.mock('../src/components/ui/EmptyState', () => ({ __esModule: true, default: ({ title, description, actionText, onAction }: any) => <div><strong>{title}</strong><p>{description}</p>{actionText && <button onClick={onAction}>{actionText}</button>}</div> }));

function order(id: string, overrides: Record<string, any> = {}) {
  return {
    id,
    ppoNumber: `PPO-${id}`,
    status: 'ISSUED',
    ppoDate: '2026-09-01T00:00:00.000Z',
    totalValue: 1_000,
    vendorId: 'vendor-1',
    vendor: { id: 'vendor-1', name: 'North Supply', code: 'NS-01' },
    project: { name: 'North Plant', projectCode: 'NP-01' },
    rfqId: 'rfq-1',
    rfq: { rfqNumber: 'RFQ-100', packageName: 'Cable package', boqRevision: { boq: { boqCode: 'BOQ-100' } } },
    vendorRating: null,
    ...overrides,
  };
}

const rating = (status: string, overrides: Record<string, any> = {}) => ({
  status,
  qualityScore: 4,
  deliveryScore: 4,
  commercialComplianceScore: 4,
  responsivenessScore: 4,
  documentationClosureScore: 4,
  overallScore: 4.1,
  qualityComments: 'Good quality',
  deliveryComments: 'On schedule',
  commercialComments: 'Accurate bills',
  responsivenessComments: 'Responsive',
  documentationComments: 'Complete',
  overallImprovement: 'Continue current standards',
  approverComments: 'Approved after review',
  approvedByName: 'Alex Approver',
  approvedAt: '2026-10-01T00:00:00.000Z',
  ...overrides,
});

const allOrders = [
  order('000', { vendorId: null, vendor: { name: 'No vendor id' }, rfqId: null, rfq: null }),
  order('001'),
  order('002', { status: 'CONFIRMED', totalValue: 0, totalAmount: 800, vendorRating: rating('DRAFT', {
    qualityScore: 0, deliveryScore: 0, commercialComplianceScore: 0, responsivenessScore: 0, documentationClosureScore: 0,
    qualityComments: '', deliveryComments: '', commercialComments: '', responsivenessComments: '', documentationComments: '',
    overallImprovement: '', comments: '',
  }) }),
  order('003', { status: 'COMPLETED', vendorRating: rating('RETURNED_FOR_CORRECTION', { returnReason: '' }) }),
  order('004', { status: 'PARTIALLY_COMPLETED', vendorRating: rating('SUBMITTED', { overallScore: 0, overallImprovement: '' }) }),
  order('005', { status: 'DRAFT', rfqId: null, rfq: null, project: null, vendor: null, vendorId: null, totalValue: 0, totalAmount: 0, vendorRating: rating('APPROVED') }),
  order('006', { status: 'OTHER', rfqId: null, rfq: null, project: null, vendor: null, vendorId: null, vendorRating: rating('APPROVED', { overallScore: null, overallImprovement: '', approverComments: '', approvedByName: null }) }),
];

function apiReply(body: unknown, ok = true) {
  return { ok, json: async () => body };
}

function setApi(data = responseData) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return Promise.resolve(postResponse);
    return Promise.resolve(apiReply(data));
  });
  global.fetch = fetchMock as typeof fetch;
}

describe('procurement PPO performance register', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    responseData = { ppos: allOrders, currentUserRole: 'PROJECT_USER', isProcurementUser: false };
    postResponse = apiReply({ ok: true });
    setApi();
  });
  afterAll(() => { global.fetch = originalFetch; });

  it('renders the project register, searches all references, and filters every rating tab', async () => {
    render(<PposDeskPage />);
    expect(await screen.findByText('PPO-001')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uiStringPattern(UI_STRINGS.common.projectBudget) })).toHaveAttribute('href', '/budget');
    expect(screen.getByRole('heading', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.pPOVendorPerformanceRating) })).toBeInTheDocument();
    const allOrdersTab = screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.allOrders, "", false) });
    const actionRequiredTab = screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.actionRequired, "", false) });
    expect(allOrdersTab).toHaveClass('btn', 'btn-primary');
    expect(actionRequiredTab).toHaveClass('btn', 'btn-secondary');
    const searchInput = screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.searchPPOVendorOrProject));
    expect(searchInput).toHaveClass('input-field');
    expect(searchInput).toHaveStyle({ paddingLeft: '36px', height: '38px' });
    expect(screen.getAllByText('(4.1/5)').length).toBeGreaterThan(0);
    expect(screen.getAllByText(uiStringPattern(UI_STRINGS.common.approved)).length).toBeGreaterThan(0);
    expect(screen.getByText(uiStringPattern(UI_STRINGS.common.returnedForCorrection))).toBeInTheDocument();
    expect(screen.getAllByText(uiStringPattern(UI_STRINGS.common.underReview)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.unrated)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.actionRequired, "", false) }));
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
    expect(screen.getByText('PPO-003')).toBeInTheDocument();
    expect(screen.queryByText('PPO-002')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.drafts, "", false) }));
    expect(screen.getByText('PPO-002')).toBeInTheDocument();
    expect(screen.queryByText('PPO-001')).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByText('PPO-002').closest('tr')!).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Resume","toLocaleString":"Draft"})) }));
    const rateModalOverlay = document.querySelector('.fixed.inset-0') as HTMLElement;
    expect(rateModalOverlay).toHaveStyle({ zIndex: '1000', padding: '28px 20px' });
    expect(within(rateModalOverlay).getByText('North Plant')).toHaveStyle({ whiteSpace: 'normal', overflowWrap: 'anywhere' });
    const criteriaTableWrapper = screen.getAllByRole('table').pop()!.parentElement as HTMLElement;
    expect(criteriaTableWrapper).toHaveStyle({ maxHeight: '340px', overflowY: 'auto' });
    expect(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnMaterialsFinishesDefectsAndTestCertificates))).toHaveValue('');
    expect(screen.getAllByRole('combobox')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.underReview, "", false) }));
    expect(screen.getByText('PPO-004')).toBeInTheDocument();
    fireEvent.click(within(screen.getByText('PPO-004').closest('tr')!).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"View","toLocaleString":"Rating"})) }));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.common.pPOPerformanceAssessmentDetail))).toBeInTheDocument();
    const detailModal = document.querySelector('.fixed.inset-0') as HTMLElement;
    fireEvent.click(within(detailModal).getAllByRole('button')[0]);
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.aPPROVED, 'i') }));
    expect(screen.getByText('PPO-005')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.allOrders, "", false) }));
    const search = screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.searchPPOVendorOrProject));
    fireEvent.change(search, { target: { value: 'North Supply' } });
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'NP-01' } });
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'RFQ-100' } });
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'not found' } });
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.noPPORecordsMatchingThisFilter))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.resetFilters) }));
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
  });

  it('links Project Budget directly to the single project when all loaded PPOs share one project', async () => {
    responseData = {
      ppos: [
        order('101', { projectId: 'proj-alpha', project: { id: 'proj-alpha', name: 'Alpha Store', projectCode: 'CPX-P-000001' } }),
        order('102', { project: { id: 'proj-alpha', name: 'Alpha Store', projectCode: 'CPX-P-000001' } }),
      ],
      currentUserRole: 'PROJECT_USER',
      isProcurementUser: false,
    };
    setApi();
    const singleProjectView = render(<PposDeskPage />);
    expect(await screen.findByText('PPO-101')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uiStringPattern(UI_STRINGS.common.projectBudget) })).toHaveAttribute('href', '/budget?projectId=proj-alpha');
    singleProjectView.unmount();

    responseData = {
      ppos: [
        order('201', { projectId: 'proj-alpha', project: { id: 'proj-alpha', name: 'Alpha', projectCode: 'CPX-P-000001' } }),
        order('202', { projectId: 'proj-beta', project: { id: 'proj-beta', name: 'Beta', projectCode: 'CPX-P-000002' } }),
      ],
      currentUserRole: 'PROJECT_USER',
      isProcurementUser: false,
    };
    setApi();
    render(<PposDeskPage />);
    expect(await screen.findByText('PPO-201')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: uiStringPattern(UI_STRINGS.common.projectBudget) })).toHaveAttribute('href', '/budget');
  });

  it('appends later PPO pages without losing loaded orders', async () => {
    const secondPagePpo = order('later');
    fetchMock.mockImplementation((url: string) => {
      const pageTwo = url.includes('page=2');
      return Promise.resolve(apiReply({
        ppos: pageTwo ? [secondPagePpo] : [allOrders[1]], currentUserRole: 'PROCUREMENT_USER', isProcurementUser: true,
        total: 51, page: pageTwo ? 2 : 1, pageSize: 50, totalPages: 2,
      }));
    });
    render(<PposDeskPage />);
    expect(await screen.findByText('PPO-001')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.loadMore) }));
    expect(await screen.findByText('PPO-later')).toBeInTheDocument();
    expect(screen.getByText('PPO-001')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/procurement/ppos?page=2&pageSize=50');
  });

  it('opens new and returned ratings, validates submission, saves a draft, and submits feedback', async () => {
    render(<PposDeskPage />);
    await screen.findByText('PPO-001');
    const unratedRow = screen.getByText('PPO-000').closest('tr')!;
    fireEvent.click(within(unratedRow).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Rate","toLocaleString":"PPO"})) }));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.computedOverallPerformanceRating))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.saveDraft) }));
    expect(await screen.findByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.targetVendorIDNotFoundForThisPPO))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.cancel) }));

    const returnedRow = screen.getByText('PPO-003').closest('tr')!;
    fireEvent.click(within(returnedRow).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Revise","toLocaleString":"Rating"})) }));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.returnedByProjectApproverForCorrection))).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.pleaseReviewScoresAndCategoryCommentsAndResubmit))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.cancel) }));

    const editRow = screen.getByText('PPO-001').closest('tr')!;
    fireEvent.click(within(editRow).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Rate","toLocaleString":"PPO"})) }));
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.submitForProjectApproval) }));
    expect(await screen.findByText(/Please provide feedback or areas for improvement/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.summarizeRecurringIssuesCorrectiveActionsAndRecommendationsForFutureOrders)), { target: { value: 'Keep delivery lead times stable' } });
    screen.getAllByRole('combobox').forEach((select) => fireEvent.change(select, { target: { value: '5' } }));
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnMilestoneComplianceLeadTimesAndDelays)), { target: { value: 'Delivered on time' } });
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnBillingAccuracyInvoicesAndVariationClaims)), { target: { value: 'Invoices accurate' } });
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnSupervisionIssueResolutionAndCommunication)), { target: { value: 'Fast response' } });
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnHandoverCertificatesWarrantiesAndAsBuiltDocuments)), { target: { value: 'Documents complete' } });
    expect(screen.getByText('5.0')).toBeInTheDocument();

    postResponse = apiReply({});
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.saveDraft) }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/procurement/vendors/vendor-1/ppo-ratings', expect.objectContaining({ method: 'POST' })));
    const draftPayload = JSON.parse(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')![1].body as string);
    expect(draftPayload).toMatchObject({ ppoId: '001', action: 'SAVE_DRAFT', qualityScore: 5, overallImprovement: 'Keep delivery lead times stable' });
    expect(toastSuccess).toHaveBeenCalledWith(interpolateUiString(UI_STRINGS.common.userMessages.performanceRatingDraftSavedFor, {"ppoNumber":"PPO-001"}));
    await waitFor(() => expect(screen.queryByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.ratePPOPerformance))).not.toBeInTheDocument());

    fireEvent.click(within(screen.getByText('PPO-001').closest('tr')!).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Rate","toLocaleString":"PPO"})) }));
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnMaterialsFinishesDefectsAndTestCertificates)), { target: { value: 'Materials passed inspection' } });
    postResponse = apiReply({});
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.submitForProjectApproval) }));
    await waitFor(() => expect(toastSuccess).toHaveBeenLastCalledWith('Assessment submitted for Project Approval for PPO-001!'));
    const submitPayload = JSON.parse(fetchMock.mock.calls.filter(([url, init]) => String(url) !== '/api/observability/client' && init?.method === 'POST').pop()![1].body as string);
    expect(submitPayload).toMatchObject({ action: 'SUBMIT', qualityComments: 'Materials passed inspection' });
  });

  it('shows procurement order summaries and rating details with optional approver information', async () => {
    responseData = { ppos: allOrders, currentUserRole: 'PROCUREMENT_USER' };
    setApi();
    render(<PposDeskPage />);
    expect(await screen.findByRole('heading', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.procurementPurchaseOrdersPPO) })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.searchPPOVendorOrProject))).not.toBeInTheDocument();
    await screen.findByText('PPO-005');
    const rfqRow = screen.getByText('PPO-001').closest('tr')!;
    expect(within(rfqRow).getByRole('link', { name: 'RFQ-100' })).toHaveAttribute('href', '/procurement/rfqs/rfq-1');
    expect(within(rfqRow).getByRole('link', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) })).toHaveAttribute('href', '/procurement/rfqs/rfq-1?tab=awarding');
    const row = screen.getByText('PPO-005').closest('tr')!;
    expect(within(row).queryByRole('link', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) })).not.toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"View","toLocaleString":"Rating"})) }));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.common.pPOPerformanceAssessmentDetail))).toBeInTheDocument();
    const viewOverlay = document.querySelector('.fixed.inset-0') as HTMLElement;
    expect(viewOverlay).toHaveStyle({ zIndex: '1000', padding: '28px 20px' });
    const breakdownHeading = screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.criteriaScoreBreakdown));
    const breakdownCard = breakdownHeading.parentElement as HTMLElement;
    expect(breakdownCard).toHaveStyle({ flexShrink: '0' });
    expect(breakdownHeading.nextElementSibling as HTMLElement).toHaveStyle({ maxHeight: '176px', overflowY: 'auto' });
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.quality30))).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.delivery25))).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.commercial20))).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.responsiveness15))).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.documentation10))).toBeInTheDocument();
    expect(screen.getByText('Approved after review')).toBeInTheDocument();
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppApprovalsVendorRatingsPage.approvedByNameOnDate))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));

    fireEvent.click(within(screen.getByText('PPO-006').closest('tr')!).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"View","toLocaleString":"Rating"})) }));
    expect(screen.queryByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.overallAreasForImprovementRecommendations))).not.toBeInTheDocument();
    expect(screen.queryByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.projectApproverComments))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));

  });

  it('opens purchase order details for project users when clicking Order instead of navigating to restricted RFQs', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === '/api/procurement/ppos?ppoId=001') {
        return Promise.resolve(apiReply({
          ppo: {
            ...allOrders[1],
            title: 'Electrical Works Order',
            costCentre: { code: 'CC-01', name: 'Fitout Store' },
            deliveryTerms: 'Site delivery within 15 days',
            paymentTerms: 'Net 45 days after inspection',
            lines: [
              {
                id: 'line-1',
                lineNumber: 'PO-L1',
                itemDescription: 'Armoured Copper Cable',
                specification: '4C x 16 sqmm',
                uom: 'MTR',
                orderedQuantity: 50,
                orderedUnitRate: 20,
                taxAmount: 180,
                totalOrderValue: 1180,
              },
              {
                id: 'line-2',
                lineNumber: '',
                itemDescription: 'Cable Gland Pack',
                specification: null,
                uom: 'SET',
                orderedQuantity: 10,
                orderedUnitRate: 0,
                taxAmount: 0,
                orderedAmount: 500,
                totalOrderValue: 0,
              },
            ],
          },
        }));
      }
      if (url === '/api/procurement/ppos?ppoId=002') {
        return Promise.resolve(apiReply({ error: 'Order detail access blocked' }, false));
      }
      if (url === '/api/procurement/ppos?ppoId=004') {
        return Promise.resolve(apiReply({}, false));
      }
      if (url === '/api/procurement/ppos?ppoId=005') {
        return Promise.reject(new Error('Order fetch offline'));
      }
      if (url === '/api/procurement/ppos?ppoId=006') {
        return Promise.resolve(apiReply({ ppo: { ...allOrders[6], costCentre: { code: 'CC-06' }, lines: [] } }));
      }
      return Promise.resolve(apiReply({ ppos: allOrders, currentUserRole: 'PROJECT_USER', isProcurementUser: false }));
    });
    render(<PposDeskPage />);
    await screen.findByText('PPO-001');

    const firstRow = screen.getByText('PPO-001').closest('tr')!;
    expect(within(firstRow).queryByRole('link', { name: 'RFQ-100' })).not.toBeInTheDocument();
    expect(within(firstRow).queryByRole('link', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) })).not.toBeInTheDocument();

    fireEvent.click(within(firstRow).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) }));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.purchaseOrderDetails))).toBeInTheDocument();
    expect(await screen.findByText('Armoured Copper Cable', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('4C x 16 sqmm')).toBeInTheDocument();
    expect(screen.getByText('Site delivery within 15 days')).toBeInTheDocument();
    expect(screen.getByText('Net 45 days after inspection')).toBeInTheDocument();
    expect(screen.getByText('Fitout Store')).toBeInTheDocument();
    const orderLinesWrapper = screen.getAllByRole('table').pop()!.parentElement as HTMLElement;
    expect(orderLinesWrapper).toHaveStyle({ maxHeight: '280px', overflowY: 'auto' });
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));
    await waitFor(() => expect(screen.queryByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.purchaseOrderDetails))).not.toBeInTheDocument());

    fireEvent.click(within(screen.getByText('PPO-002').closest('tr')!).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) }));
    expect(await screen.findByText('Order detail access blocked', {}, { timeout: 4000 })).toBeInTheDocument();
    fireEvent.click(within(document.querySelector('.fixed.inset-0') as HTMLElement).getAllByRole('button')[0]);

    fireEvent.click(within(screen.getByText('PPO-004').closest('tr')!).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) }));
    expect(await screen.findByText(uiStringPattern(UI_STRINGS.common.userMessages.failedToLoadPurchaseOrders), {}, { timeout: 4000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));

    fireEvent.click(within(screen.getByText('PPO-005').closest('tr')!).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) }));
    expect(await screen.findByText('Order fetch offline', {}, { timeout: 4000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));

    fireEvent.click(within(screen.getByText('PPO-006').closest('tr')!).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.order) }));
    expect(await screen.findByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.noOrderLineItemsRecorded), {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText('CC-06')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.close) }));
  });

  it('handles missing rating APIs, failed responses, missing error text, and network exceptions', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    responseData = { currentUserRole: 'PROJECT_USER', isProcurementUser: true };
    setApi();
    const missingData = render(<PposDeskPage />);
    expect(await screen.findByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.noPPORecordsMatchingThisFilter))).toBeInTheDocument();
    missingData.unmount();

    fetchMock.mockRejectedValueOnce(new Error('PPO service unavailable'));
    render(<PposDeskPage />);
    await waitFor(() => expect(consoleSpy).toHaveBeenCalledWith(expect.objectContaining({ message: 'PPO service unavailable' })));
    expect(screen.getByText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.noPPORecordsMatchingThisFilter))).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('reports server and network errors while saving ratings', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    responseData = { ppos: [order('009')], currentUserRole: 'PROJECT_USER', isProcurementUser: false };
    setApi();
    render(<PposDeskPage />);
    await screen.findByText('PPO-009');
    fireEvent.click(within(screen.getByText('PPO-009').closest('tr')!).getByRole('button', { name: uiStringPattern(interpolateUiString(UI_STRINGS.common.currencyToLocaleString, {"currency":"Rate","toLocaleString":"PPO"})) }));
    fireEvent.change(screen.getByPlaceholderText(uiStringPattern(UI_STRINGS.appAppProcurementPposPage.observationsOnMaterialsFinishesDefectsAndTestCertificates)), { target: { value: 'Reviewed' } });
    postResponse = apiReply({ error: 'Rating service rejected the draft' }, false);
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.saveDraft) }));
    expect(await screen.findByText('Rating service rejected the draft')).toBeInTheDocument();

    postResponse = apiReply({}, false);
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.saveDraft) }));
    expect(await screen.findByText(uiStringPattern(UI_STRINGS.common.userMessages.failedToRecordPerformanceAssessment))).toBeInTheDocument();

    fetchMock.mockImplementation((url: string, init?: RequestInit) => init?.method === 'POST'
      ? Promise.reject(new Error('network offline'))
      : Promise.resolve(apiReply(responseData)));
    fireEvent.click(screen.getByRole('button', { name: uiStringPattern(UI_STRINGS.common.saveDraft) }));
    expect(await screen.findByText('network offline')).toBeInTheDocument();
    expect(consoleSpy).toHaveBeenCalledWith(expect.objectContaining({ message: 'network offline' }));
    consoleSpy.mockRestore();
  });

  describe('PPO completion', () => {
    const recordCompletion = uiStringPattern(UI_STRINGS.appAppProcurementPposPage.recordCompletion);
    const rowOf = (ppoNumber: string) => screen.getByText(ppoNumber).closest('tr')!;
    const completionCalls = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/complete'));

    beforeEach(() => {
      window.confirm = jest.fn(() => true);
      responseData = { ppos: allOrders, currentUserRole: 'PROCUREMENT_USER', isProcurementUser: true };
      setApi();
    });

    it('offers completion only on issued, confirmed, and partially completed orders for permitted roles', async () => {
      render(<PposDeskPage />);
      await screen.findByText('PPO-001');
      expect(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion })).toBeInTheDocument();
      expect(within(rowOf('PPO-002')).getByRole('button', { name: recordCompletion })).toBeInTheDocument();
      expect(within(rowOf('PPO-004')).getByRole('button', { name: recordCompletion })).toBeInTheDocument();
      expect(within(rowOf('PPO-003')).queryByRole('button', { name: recordCompletion })).not.toBeInTheDocument();
      expect(within(rowOf('PPO-005')).queryByRole('button', { name: recordCompletion })).not.toBeInTheDocument();
    });

    it('hides completion from project users, who cannot post actual cost', async () => {
      responseData = { ppos: allOrders, currentUserRole: 'PROJECT_USER', isProcurementUser: false };
      setApi();
      render(<PposDeskPage />);
      await screen.findByText('PPO-001');
      expect(screen.queryByRole('button', { name: recordCompletion })).not.toBeInTheDocument();
    });

    it('posts a full completion with a stable idempotency key and refreshes the register', async () => {
      render(<PposDeskPage />);
      await screen.findByText('PPO-001');
      const listCallsBefore = fetchMock.mock.calls.filter(([url]) => String(url).startsWith('/api/procurement/ppos?')).length;
      fireEvent.click(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion }));

      expect(window.confirm).toHaveBeenCalledWith(interpolateUiString(UI_STRINGS.appAppProcurementPposPage.confirmRecordCompletion, { ppoNumber: 'PPO-001' }));
      await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith(
        UI_STRINGS.appAppProcurementPposPage.completionRecorded,
        'PPO-001',
        interpolateUiString(UI_STRINGS.appAppProcurementPposPage.completionRecordedMessage, { ppoNumber: 'PPO-001' }),
      ));
      const [url, init] = completionCalls()[0];
      expect(url).toBe('/api/procurement/ppos/001/complete');
      expect(init).toMatchObject({ method: 'POST', body: '{}' });
      expect((init as RequestInit).headers).toMatchObject({ 'Idempotency-Key': 'ppo-full-completion-001' });
      await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => String(u).startsWith('/api/procurement/ppos?')).length).toBe(listCallsBefore + 1));
    });

    it('does nothing when the user cancels the confirmation', async () => {
      window.confirm = jest.fn(() => false);
      render(<PposDeskPage />);
      await screen.findByText('PPO-001');
      fireEvent.click(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion }));
      expect(completionCalls()).toHaveLength(0);
    });

    it('shows the server reason, or a catalog fallback, when completion fails', async () => {
      render(<PposDeskPage />);
      await screen.findByText('PPO-001');
      postResponse = apiReply({ error: 'Completion cannot be recorded in the current status.' }, false);
      fireEvent.click(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion }));
      await waitFor(() => expect(toastError).toHaveBeenCalledWith(expect.objectContaining({
        title: UI_STRINGS.appAppProcurementPposPage.completionFailed,
        message: 'Completion cannot be recorded in the current status.',
        recordNumber: 'PPO-001',
      })));
      await waitFor(() => expect(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion })).toBeEnabled());

      postResponse = apiReply({}, false);
      fireEvent.click(within(rowOf('PPO-001')).getByRole('button', { name: recordCompletion }));
      expect(within(rowOf('PPO-001')).getByRole('button', { name: uiStringPattern(UI_STRINGS.appAppProcurementPposPage.recordingCompletion) })).toBeDisabled();
      await waitFor(() => expect(toastError).toHaveBeenLastCalledWith(expect.objectContaining({
        message: UI_STRINGS.appAppProcurementPposPage.completionFailed,
      })));
      expect(toastSuccess).not.toHaveBeenCalled();
    });
  });
});
