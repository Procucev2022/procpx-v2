/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { UI_STRINGS } from '@/lib/ui-strings.constants';
import { interpolateUiString, uiStringPattern } from '@/lib/i18n';
import RowActionsMenu, { computeRowActionsMenuPosition } from '../src/components/ui/RowActionsMenu';
import {
  ROW_ACTIONS_MENU_ITEM_HEIGHT,
  ROW_ACTIONS_MENU_OFFSET,
  ROW_ACTIONS_MENU_VIEWPORT_MARGIN,
  ROW_ACTIONS_MENU_WIDTH,
  ROW_ACTION_TONE_COLORS,
} from '../src/components/ui/RowActionsMenu.constants';

const RECORD_LABEL = 'PR-TEST-001';
const TRIGGER_NAME = interpolateUiString(UI_STRINGS.componentsUiRowActionsMenu.openActionsForRecord, { record: RECORD_LABEL });

function buildItems(overrides: { rejectDisabled?: boolean } = {}) {
  const onReview = jest.fn();
  const onApprove = jest.fn();
  const onReject = jest.fn();
  const onChat = jest.fn();
  const items = [
    { key: 'review', label: UI_STRINGS.common.reviewBOQ, onSelect: onReview },
    { key: 'approve', label: UI_STRINGS.common.approve, tone: 'positive' as const, title: UI_STRINGS.common.approveBOQAndReleaseToProcurement, onSelect: onApprove },
    { key: 'reject', label: UI_STRINGS.common.reject, tone: 'danger' as const, disabled: overrides.rejectDisabled, onSelect: onReject },
    { key: 'chat', label: UI_STRINGS.common.chat, separatorBefore: true, onSelect: onChat },
  ];
  return { items, onReview, onApprove, onReject, onChat };
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: TRIGGER_NAME }));
  return screen.getByRole('menu');
}

describe('RowActionsMenu', () => {
  it('renders a collapsed trigger labelled with the record and toggles the menu open and closed', () => {
    const { items } = buildItems();
    render(<RowActionsMenu items={items} recordLabel={RECORD_LABEL} />);
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('menuitem')).toHaveLength(items.length);
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    // First enabled item receives focus for keyboard users.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: uiStringPattern(UI_STRINGS.common.reviewBOQ) }));

    fireEvent.click(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('falls back to a generic trigger label when no record label is given', () => {
    render(<RowActionsMenu items={buildItems().items} />);
    expect(screen.getByRole('button', { name: UI_STRINGS.componentsUiRowActionsMenu.openActions })).toBeTruthy();
  });

  it('invokes the selected action once and closes the menu', () => {
    const { items, onApprove, onReview } = buildItems();
    render(<RowActionsMenu items={items} recordLabel={RECORD_LABEL} />);
    openMenu();

    const approve = screen.getByRole('menuitem', { name: uiStringPattern(UI_STRINGS.common.approve) });
    expect(approve).toHaveAttribute('title', UI_STRINGS.common.approveBOQAndReleaseToProcurement);
    expect(approve).toHaveStyle({ color: ROW_ACTION_TONE_COLORS.positive });
    expect(screen.getByRole('menuitem', { name: uiStringPattern(UI_STRINGS.common.reviewBOQ) })).toHaveStyle({ color: ROW_ACTION_TONE_COLORS.neutral });

    fireEvent.mouseEnter(approve);
    fireEvent.click(approve);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onReview).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('keeps disabled actions inert', () => {
    const { items, onReject } = buildItems({ rejectDisabled: true });
    render(<RowActionsMenu items={items} recordLabel={RECORD_LABEL} />);
    openMenu();

    const reject = screen.getByRole('menuitem', { name: uiStringPattern(UI_STRINGS.common.reject) });
    expect(reject).toBeDisabled();
    fireEvent.mouseEnter(reject);
    fireEvent.click(reject);
    expect(onReject).not.toHaveBeenCalled();
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('closes on an outside click but not on a click inside the panel', () => {
    render(<div><span data-testid="outside" /><RowActionsMenu items={buildItems().items} recordLabel={RECORD_LABEL} /></div>);
    const menu = openMenu();

    fireEvent.mouseDown(menu);
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('button', { name: TRIGGER_NAME }));
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape and returns focus to the trigger, and closes on Tab', () => {
    render(<RowActionsMenu items={buildItems().items} recordLabel={RECORD_LABEL} />);
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });

    fireEvent.keyDown(openMenu(), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.keyDown(openMenu(), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves focus between enabled items with the arrow keys, wrapping at both ends', () => {
    render(<RowActionsMenu items={buildItems({ rejectDisabled: true }).items} recordLabel={RECORD_LABEL} />);
    const menu = openMenu();
    const focused = () => (document.activeElement as HTMLElement).textContent;
    const label = (value: string) => value.trim();

    expect(focused()).toBe(label(UI_STRINGS.common.reviewBOQ));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(focused()).toBe(label(UI_STRINGS.common.approve));
    // The disabled Reject item is skipped.
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(focused()).toBe(label(UI_STRINGS.common.chat));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(focused()).toBe(label(UI_STRINGS.common.reviewBOQ));
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(focused()).toBe(label(UI_STRINGS.common.chat));

    fireEvent.keyDown(menu, { key: 'Enter' });
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('closes when the page scrolls or the window resizes, and stops listening afterwards', () => {
    const removeSpy = jest.spyOn(window, 'removeEventListener');
    render(<RowActionsMenu items={buildItems().items} recordLabel={RECORD_LABEL} />);

    openMenu();
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(screen.queryByRole('menu')).toBeNull();

    openMenu();
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(screen.queryByRole('menu')).toBeNull();

    expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function), true);
    expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));
    removeSpy.mockRestore();
  });
});

describe('computeRowActionsMenuPosition', () => {
  const viewport = { width: 1200, height: 800 };
  const panelHeight = (count: number) => count * ROW_ACTIONS_MENU_ITEM_HEIGHT + ROW_ACTIONS_MENU_OFFSET * 2;

  it('opens below the trigger, right-aligned to it, when there is room', () => {
    const position = computeRowActionsMenuPosition({ top: 100, bottom: 132, right: 900 }, 6, viewport);
    expect(position).toEqual({ top: 132 + ROW_ACTIONS_MENU_OFFSET, left: 900 - ROW_ACTIONS_MENU_WIDTH });
  });

  it('flips above the trigger near the bottom of the viewport', () => {
    const position = computeRowActionsMenuPosition({ top: 740, bottom: 772, right: 900 }, 6, viewport);
    expect(position.top).toBe(740 - ROW_ACTIONS_MENU_OFFSET - panelHeight(6));
  });

  it('clamps the panel inside the viewport margins', () => {
    const nearLeftAndTop = computeRowActionsMenuPosition({ top: 20, bottom: 790, right: 40 }, 6, viewport);
    expect(nearLeftAndTop).toEqual({ top: ROW_ACTIONS_MENU_VIEWPORT_MARGIN, left: ROW_ACTIONS_MENU_VIEWPORT_MARGIN });

    const pastRightEdge = computeRowActionsMenuPosition({ top: 100, bottom: 132, right: 1500 }, 2, viewport);
    expect(pastRightEdge.left).toBe(viewport.width - ROW_ACTIONS_MENU_WIDTH - ROW_ACTIONS_MENU_VIEWPORT_MARGIN);
  });
});
