/* Type declarations for app/(app)/procurement/ppos/page.tsx. */

export interface PpoOrderLineDetail {
  id?: string;
  lineNumber?: string | null;
  itemDescription: string;
  specification?: string | null;
  uom: string;
  orderedQuantity: number;
  orderedUnitRate?: number | null;
  taxAmount?: number | null;
  totalOrderValue?: number | null;
  orderedAmount?: number | null;
}

export interface PpoOrderDetailRecord {
  id: string;
  ppoNumber: string;
  title?: string | null;
  status: string;
  totalValue?: number | null;
  totalAmount?: number | null;
  deliveryTerms?: string | null;
  paymentTerms?: string | null;
  rfqId?: string | null;
  project?: {
    id?: string;
    name?: string | null;
    projectCode?: string | null;
  } | null;
  costCentre?: {
    id?: string;
    code?: string | null;
    name?: string | null;
  } | null;
  vendor?: {
    id?: string;
    name?: string | null;
    code?: string | null;
  } | null;
  rfq?: {
    id?: string;
    rfqNumber?: string | null;
    packageName?: string | null;
    boqRevision?: {
      id?: string;
      revisionCode?: string | null;
      boq?: {
        id?: string;
        boqCode?: string | null;
      } | null;
    } | null;
  } | null;
  lines?: PpoOrderLineDetail[];
}
