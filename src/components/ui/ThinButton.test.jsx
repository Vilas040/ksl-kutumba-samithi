import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { ThinButton, THIN_BUTTON_CLASSES, getButtonClasses } from './index';
import { computeHomeBalance } from '../../lib/homeHelpers';
import { validateAndBuildSplitPayload } from '../ExpenseSplitEditor';

describe('ThinButton token and component', () => {
  it('exports THIN_BUTTON_CLASSES token with base and icon rules', () => {
    expect(THIN_BUTTON_CLASSES).toBeDefined();
    expect(THIN_BUTTON_CLASSES.base).toContain('h-[32px]');
    expect(THIN_BUTTON_CLASSES.base).toContain('px-2.5');
    expect(THIN_BUTTON_CLASSES.icon).toContain('w-[32px]');
    expect(THIN_BUTTON_CLASSES.icon).toContain('h-[32px]');
  });

  it('getButtonClasses returns thin size classes correctly', () => {
    const thinClass = getButtonClasses({ size: 'thin', variant: 'secondary' });
    expect(thinClass).toContain('h-[32px]');
    expect(thinClass).toContain('text-xs');

    const iconThinClass = getButtonClasses({ size: 'iconThin', variant: 'secondary' });
    expect(iconThinClass).toContain('w-[32px]');
    expect(iconThinClass).toContain('h-[32px]');
  });

  it('renders ThinButton with default secondary variant', () => {
    const html = renderToString(<ThinButton>Click me</ThinButton>);
    expect(html).toContain('Click me');
    expect(html).toContain('h-[32px]');
    expect(html).toContain('text-xs');
  });

  it('renders ThinButton with iconThin size', () => {
    const html = renderToString(<ThinButton size="iconThin" aria-label="Edit item">✏️</ThinButton>);
    expect(html).toContain('w-[32px]');
    expect(html).toContain('h-[32px]');
    expect(html).toContain('aria-label="Edit item"');
  });
});

describe('computeHomeBalance with closed events', () => {
  it('ignores closed occasion events so they never duplicate pending debts', () => {
    const dailyNetting = {
      totalOwedPaise: 50000n,
      totalReceivePaise: 0n,
    };
    const occasionEvents = [
      { id: '1', kind: 'occasion', status: 'closed', my_net_paise: -100000n },
      { id: '2', kind: 'occasion', status: 'open', my_net_paise: 20000n },
    ];

    const result = computeHomeBalance({ dailyNetting, occasionEvents });
    // Closed event (-100000n) must be ignored
    expect(result.totalOwePaise).toBe(50000n);
    expect(result.totalReceivePaise).toBe(20000n);
    expect(result.netPaise).toBe(-30000n);
    expect(result.status).toBe('owe');
  });
});

describe('validateAndBuildSplitPayload with by_item taxText', () => {
  it('adds base amount and tax amount together per item', () => {
    const participants = [{ user_id: 'u1' }, { user_id: 'u2' }];
    const itemRows = [
      {
        key: 'item1',
        name: 'Dosa',
        amountText: '100',
        taxText: '5',
        assignedUserIds: ['u1', 'u2'],
      },
    ];
    const res = validateAndBuildSplitPayload({
      splitType: 'by_item',
      amountPaise: 10500, // 105 INR
      splitUserIds: ['u1', 'u2'],
      customTexts: {},
      percentTexts: {},
      itemRows,
      participants,
    });

    expect(res.error).toBeUndefined();
    expect(res.splitDataPayload.items).toHaveLength(1);
    expect(res.splitDataPayload.items[0].amount_paise).toBe(10500);
  });
});
