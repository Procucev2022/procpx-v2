'use client';
// src/components/ui/RowActionsMenu.tsx - Kebab ("⋮") menu that collapses a table row's actions into a dropdown.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';
import { UI_STRINGS } from '@/lib/ui-strings.constants';
import { interpolateUiString } from '@/lib/i18n';
import {
  ROW_ACTIONS_ITEM_STYLE,
  ROW_ACTIONS_MENU_ITEM_HEIGHT,
  ROW_ACTIONS_MENU_OFFSET,
  ROW_ACTIONS_MENU_VIEWPORT_MARGIN,
  ROW_ACTIONS_MENU_WIDTH,
  ROW_ACTIONS_PANEL_STYLE,
  ROW_ACTIONS_SEPARATOR_STYLE,
  ROW_ACTIONS_TRIGGER_STYLE,
  ROW_ACTION_TONE_COLORS,
} from './RowActionsMenu.constants';
import type {
  RowActionsMenuPosition,
  RowActionsMenuProps,
} from '@app-types/components/ui/RowActionsMenu.types';

export type { RowActionItem, RowActionsMenuProps } from '@app-types/components/ui/RowActionsMenu.types';

/** Places the panel right-aligned under the trigger, flipping above it when it would overflow the viewport. */
export function computeRowActionsMenuPosition(
  trigger: Pick<DOMRect, 'top' | 'bottom' | 'right'>,
  itemCount: number,
  viewport: { width: number; height: number },
): RowActionsMenuPosition {
  const panelHeight = itemCount * ROW_ACTIONS_MENU_ITEM_HEIGHT + ROW_ACTIONS_MENU_OFFSET * 2;
  const fitsBelow = trigger.bottom + ROW_ACTIONS_MENU_OFFSET + panelHeight <= viewport.height - ROW_ACTIONS_MENU_VIEWPORT_MARGIN;
  const top = fitsBelow
    ? trigger.bottom + ROW_ACTIONS_MENU_OFFSET
    : Math.max(ROW_ACTIONS_MENU_VIEWPORT_MARGIN, trigger.top - ROW_ACTIONS_MENU_OFFSET - panelHeight);
  const maxLeft = viewport.width - ROW_ACTIONS_MENU_WIDTH - ROW_ACTIONS_MENU_VIEWPORT_MARGIN;
  const left = Math.max(ROW_ACTIONS_MENU_VIEWPORT_MARGIN, Math.min(trigger.right - ROW_ACTIONS_MENU_WIDTH, maxLeft));
  return { top, left };
}

export default function RowActionsMenu({ items, recordLabel }: RowActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<RowActionsMenuPosition>({ top: 0, left: 0 });
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setActiveKey(null);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const toggle = () => {
    if (open) {
      close(false);
      return;
    }
    const rect = triggerRef.current!.getBoundingClientRect();
    setPosition(computeRowActionsMenuPosition(rect, items.length, { width: window.innerWidth, height: window.innerHeight }));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const firstEnabled = panelRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
    firstEnabled?.focus();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    // The panel is fixed-positioned, so any scroll or resize would detach it from its row.
    const handleViewportChange = () => close(false);

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open, close]);

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const enabled = Array.from(panelRef.current!.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const currentIndex = enabled.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const nextIndex = (currentIndex + step + enabled.length) % enabled.length;
    enabled[nextIndex]?.focus();
  };

  const triggerLabel = recordLabel
    ? interpolateUiString(UI_STRINGS.componentsUiRowActionsMenu.openActionsForRecord, { record: recordLabel })
    : UI_STRINGS.componentsUiRowActionsMenu.openActions;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        title={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        style={{ ...ROW_ACTIONS_TRIGGER_STYLE, background: open ? '#f1f5f9' : ROW_ACTIONS_TRIGGER_STYLE.background }}
      >
        <MoreVertical size={16} />
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          role="menu"
          aria-label={triggerLabel}
          onKeyDown={handlePanelKeyDown}
          style={{ ...ROW_ACTIONS_PANEL_STYLE, top: position.top, left: position.left }}
        >
          {items.map(item => (
            <Fragment key={item.key}>
              {item.separatorBefore && <div role="separator" style={ROW_ACTIONS_SEPARATOR_STYLE} />}
              <button
                type="button"
                role="menuitem"
                title={item.title}
                disabled={item.disabled}
                onMouseEnter={() => setActiveKey(item.key)}
                onFocus={() => setActiveKey(item.key)}
                onClick={() => {
                  close(false);
                  item.onSelect();
                }}
                style={{
                  ...ROW_ACTIONS_ITEM_STYLE,
                  color: ROW_ACTION_TONE_COLORS[item.tone || 'neutral'],
                  background: activeKey === item.key && !item.disabled ? '#f1f5f9' : 'transparent',
                  opacity: item.disabled ? 0.5 : 1,
                  cursor: item.disabled ? 'not-allowed' : 'pointer',
                }}
              >
                {item.icon}
                <span>{item.label.trim()}</span>
              </button>
            </Fragment>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
