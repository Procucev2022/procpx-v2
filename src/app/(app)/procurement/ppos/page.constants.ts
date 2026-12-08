/* Application constants for app/(app)/procurement/ppos/page.tsx. */

/** PPO statuses for which `/api/procurement/ppos/[id]/complete` accepts a completion. */
export const PPO_COMPLETABLE_STATUSES: readonly string[] = Object.freeze(['ISSUED', 'CONFIRMED', 'PARTIALLY_COMPLETED']);

/**
 * Prefix of the stable per-PPO idempotency key used for full-order completion,
 * so a double click or retry replays the first completion instead of posting twice.
 */
export const PPO_COMPLETION_IDEMPOTENCY_PREFIX = 'ppo-full-completion';

/** Standard height and spacing for status filter buttons in the PPO toolbar. */
export const PPO_FILTER_BUTTON_STYLE = Object.freeze({
  height: 38,
  minHeight: 38,
  padding: '0 14px',
  fontSize: 13,
  fontWeight: 600,
});

/** Standard compact height and spacing for row-level action buttons in the PPO register table. */
export const PPO_ROW_ACTION_BUTTON_STYLE = Object.freeze({
  height: 32,
  minHeight: 32,
  padding: '0 12px',
  fontSize: 12,
  fontWeight: 600,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
});

/** Shared centered modal overlay style rendered above the fixed app topbar and sidebar. */
export const PPO_MODAL_OVERLAY_STYLE = Object.freeze({
  zIndex: 1000,
  padding: '28px 20px',
  backgroundColor: 'rgba(15, 23, 42, 0.65)',
  backdropFilter: 'blur(3px)',
});
