/* Application constants extracted from components/ui/RowActionsMenu.tsx. */
import type { CSSProperties } from 'react';
import type { RowActionTone } from '@app-types/components/ui/RowActionsMenu.types';

export const ROW_ACTIONS_MENU_WIDTH = 220;
/** Gap between the trigger button and the dropdown panel. */
export const ROW_ACTIONS_MENU_OFFSET = 4;
/** Keeps the panel this far from the viewport edge. */
export const ROW_ACTIONS_MENU_VIEWPORT_MARGIN = 8;
/** Approximate height of one menu item, used to flip the panel above the trigger near the bottom edge. */
export const ROW_ACTIONS_MENU_ITEM_HEIGHT = 36;

export const ROW_ACTION_TONE_COLORS: Record<RowActionTone, string> = {
  neutral: '#334155',
  positive: '#047857',
  danger: '#dc2626',
  caution: '#b45309',
  accent: '#2563eb',
};

export const ROW_ACTIONS_TRIGGER_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 32,
  height: 32,
  borderRadius: 6,
  border: '1px solid #e2e8f0',
  background: '#ffffff',
  color: '#475569',
  cursor: 'pointer',
};

export const ROW_ACTIONS_PANEL_STYLE: CSSProperties = {
  position: 'fixed',
  zIndex: 1000,
  width: ROW_ACTIONS_MENU_WIDTH,
  padding: 4,
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
  boxShadow: '0 10px 24px rgba(15, 23, 42, 0.14)',
};

export const ROW_ACTIONS_ITEM_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  width: '100%',
  height: ROW_ACTIONS_MENU_ITEM_HEIGHT - 4,
  padding: '0 10px',
  border: 'none',
  borderRadius: 6,
  background: 'transparent',
  fontSize: 13,
  fontWeight: 500,
  textAlign: 'left',
  cursor: 'pointer',
};

export const ROW_ACTIONS_SEPARATOR_STYLE: CSSProperties = {
  height: 1,
  margin: '4px 0',
  background: '#f1f5f9',
};
