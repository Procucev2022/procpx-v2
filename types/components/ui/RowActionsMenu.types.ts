/* Shared declarations for components/ui/RowActionsMenu.tsx. */

import type React from "react";

export type RowActionTone = 'neutral' | 'positive' | 'danger' | 'caution' | 'accent';

export interface RowActionItem {
  /** Stable key for React lists and test lookup */
  key: string;
  /** Visible menu label (from UI_STRINGS) */
  label: string;
  /** Optional leading icon */
  icon?: React.ReactNode;
  /** Invoked when the item is chosen; the menu closes first */
  onSelect: () => void;
  disabled?: boolean;
  /** Tooltip text (from UI_STRINGS) */
  title?: string;
  /** Colour treatment for the label and icon */
  tone?: RowActionTone;
  /** Draws a separator above this item to group actions */
  separatorBefore?: boolean;
}

export interface RowActionsMenuProps {
  items: RowActionItem[];
  /** Record identifier used in the trigger's accessible name, e.g. a PR number */
  recordLabel?: string;
}

export interface RowActionsMenuPosition {
  top: number;
  left: number;
}
