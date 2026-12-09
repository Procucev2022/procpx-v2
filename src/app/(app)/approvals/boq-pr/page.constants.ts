/* Application constants extracted from app/(app)/approvals/boq-pr/page.tsx. */
import type { CSSProperties } from 'react';

/** Minimum table width; narrower viewports scroll horizontally instead of crushing columns. */
export const BOQ_TABLE_MIN_WIDTH = 1320;

/** Sticky header cell so column titles stay visible while the queue scrolls vertically. */
export const BOQ_TABLE_HEADER_CELL_STYLE: CSSProperties = {
  position: 'sticky',
  top: 0,
  zIndex: 2,
  background: '#f8fafc',
  /** Brand blue, matching the PR number links in the rows. */
  color: '#1e40af',
  borderBottom: '1px solid #e2e8f0',
  padding: '0 16px',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  verticalAlign: 'middle',
};

/** Body cell: consistent padding and vertical alignment across every column. */
export const BOQ_TABLE_CELL_STYLE: CSSProperties = {
  padding: '12px 16px',
  borderBottom: '1px solid #f1f5f9',
  verticalAlign: 'middle',
};

/** Actions column stays pinned on the right while the table scrolls horizontally. */
export const BOQ_TABLE_STICKY_ACTIONS_STYLE: CSSProperties = {
  position: 'sticky',
  right: 0,
  borderLeft: '1px solid #e2e8f0',
  boxShadow: '-4px 0 6px -4px rgba(15, 23, 42, 0.12)',
};

export const BOQ_TABLE_COLUMN_MIN_WIDTHS = {
  date: 110,
  code: 170,
  description: 260,
  project: 180,
  costCentre: 150,
  category: 150,
  amount: 130,
  requester: 200,
  status: 130,
  actions: 84,
} as const;
