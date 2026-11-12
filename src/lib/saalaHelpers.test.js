import { describe, expect, it } from 'vitest';
import {
  canUserViewSaalaRequest,
  computeLenderBreakdown,
  computeSaalaTotals,
  getNextSaalaStatus,
  getSaalaDueBadge,
  resolveSaalaChatRouting,
  validateContributionAmount,
} from './saalaHelpers';

describe('saalaHelpers', () => {
  describe('computeSaalaTotals & remaining math', () => {
    it('counts only confirmed contributions toward amount raised and remaining', () => {
      const result = computeSaalaTotals(100_000, [
        { amount_paise: 30_000, status: 'confirmed' },
        { amount_paise: 50_000, status: 'pending' },
        { amount_paise: 20_000, status: 'rejected' },
        { amount_paise: 15_000, status: 'cancelled' },
        { amount_paise: 20_000, status: 'confirmed' },
      ]);

      expect(result.askedPaise).toBe(100_000n);
      expect(result.confirmedPaise).toBe(50_000n);
      expect(result.pendingPaise).toBe(50_000n);
      expect(result.remainingPaise).toBe(50_000n);
      expect(result.progressPercent).toBe(50);
    });

    it('clamps remaining at 0n and progress at 100 when fully funded', () => {
      const result = computeSaalaTotals(75_000, [
        { amount_paise: 75_000, status: 'confirmed' },
      ]);
      expect(result.remainingPaise).toBe(0n);
      expect(result.progressPercent).toBe(100);
    });
  });

  describe('validateContributionAmount', () => {
    it('accepts ₹1 minimum up to remaining amount and blocks exceeding remaining', () => {
      expect(validateContributionAmount(100, 50_000)).toBe(100n);
      expect(validateContributionAmount(50_000, 50_000)).toBe(50_000n);

      expect(() => validateContributionAmount(99, 50_000)).toThrow(/at least ₹1|Minimum/i);
      expect(() => validateContributionAmount(50_001, 50_000)).toThrow(/exceed/i);
      expect(() => validateContributionAmount(100, 0)).toThrow(/fully funded/i);
      expect(() => validateContributionAmount(10.5, 50_000)).toThrow(/integer/i);
    });
  });

  describe('computeLenderBreakdown (per-lender outstanding)', () => {
    it('computes per-lender contributed, confirmed repaid, pending repaid, and outstanding', () => {
      const breakdown = computeLenderBreakdown(
        [
          { lender_id: 'u-aarav', lender_name: 'Aarav', amount_paise: 50_000, status: 'confirmed' },
          { lender_id: 'u-aarav', lender_name: 'Aarav', amount_paise: 20_000, status: 'confirmed' },
          { lender_id: 'u-deepa', lender_name: 'Deepa', amount_paise: 30_000, status: 'confirmed' },
          { lender_id: 'u-kiran', lender_name: 'Kiran', amount_paise: 10_000, status: 'pending' },
        ],
        [
          { lender_id: 'u-aarav', lender_name: 'Aarav', amount_paise: 40_000, status: 'confirmed' },
          { lender_id: 'u-aarav', lender_name: 'Aarav', amount_paise: 10_000, status: 'pending' },
          { lender_id: 'u-deepa', lender_name: 'Deepa', amount_paise: 30_000, status: 'confirmed' },
        ]
      );

      expect(breakdown.totalConfirmedContributedPaise).toBe(100_000n);
      expect(breakdown.totalConfirmedRepaidPaise).toBe(70_000n);
      expect(breakdown.totalOutstandingPaise).toBe(30_000n);

      const aarav = breakdown.lenders.find((l) => l.lenderId === 'u-aarav');
      expect(aarav.confirmedContributedPaise).toBe(70_000n);
      expect(aarav.confirmedRepaidPaise).toBe(40_000n);
      expect(aarav.pendingRepaidPaise).toBe(10_000n);
      expect(aarav.outstandingPaise).toBe(30_000n);
      expect(aarav.availableToRepayPaise).toBe(20_000n);

      const deepa = breakdown.lenders.find((l) => l.lenderId === 'u-deepa');
      expect(deepa.outstandingPaise).toBe(0n);

      const kiran = breakdown.lenders.find((l) => l.lenderId === 'u-kiran');
      expect(kiran.pendingContributedPaise).toBe(10_000n);
      expect(kiran.outstandingPaise).toBe(0n);
    });
  });

  describe('getNextSaalaStatus (table-driven lifecycle transitions)', () => {
    const validCases = [
      {
        name: 'open stays open after partial confirmation',
        status: 'open',
        action: 'confirm_contribution',
        context: { askedPaise: 100_000, confirmedPaise: 25_000, deltaPaise: 25_000 },
        expected: 'open',
      },
      {
        name: 'open transitions to funded when exact asked amount confirmed',
        status: 'open',
        action: 'confirm_contribution',
        context: { askedPaise: 100_000, confirmedPaise: 75_000, deltaPaise: 25_000 },
        expected: 'funded',
      },
      {
        name: 'open transitions to repaying on close_early with confirmed funds',
        status: 'open',
        action: 'close_early',
        context: { confirmedPaise: 40_000 },
        expected: 'repaying',
      },
      {
        name: 'open transitions to closed on close_early with zero confirmed',
        status: 'open',
        action: 'close_early',
        context: { confirmedPaise: 0 },
        expected: 'closed',
      },
      {
        name: 'open transitions to cancelled on cancel when zero confirmed',
        status: 'open',
        action: 'cancel',
        context: { confirmedPaise: 0 },
        expected: 'cancelled',
      },
      {
        name: 'funded transitions to repaying on partial repayment confirm',
        status: 'funded',
        action: 'confirm_repayment',
        context: { confirmedPaise: 100_000, repaidPaise: 0, deltaPaise: 40_000 },
        expected: 'repaying',
      },
      {
        name: 'funded transitions to closed when full single repayment confirms',
        status: 'funded',
        action: 'confirm_repayment',
        context: { confirmedPaise: 100_000, repaidPaise: 0, deltaPaise: 100_000 },
        expected: 'closed',
      },
      {
        name: 'repaying transitions to closed when remaining repayment confirms',
        status: 'repaying',
        action: 'confirm_repayment',
        context: { confirmedPaise: 100_000, repaidPaise: 40_000, deltaPaise: 60_000 },
        expected: 'closed',
      },
    ];

    it.each(validCases)('$name', ({ status, action, context, expected }) => {
      expect(getNextSaalaStatus(status, action, context)).toBe(expected);
    });

    const invalidCases = [
      {
        name: 'blocks contribution on funded request',
        status: 'funded',
        action: 'mark_contribution_paid',
        context: {},
      },
      {
        name: 'blocks confirming contribution that exceeds asked amount',
        status: 'open',
        action: 'confirm_contribution',
        context: { askedPaise: 50_000, confirmedPaise: 40_000, deltaPaise: 20_000 },
      },
      {
        name: 'blocks cancelling once any contribution is confirmed',
        status: 'open',
        action: 'cancel',
        context: { confirmedPaise: 10_000 },
      },
      {
        name: 'blocks repayment while request is still open',
        status: 'open',
        action: 'mark_repayment_paid',
        context: {},
      },
      {
        name: 'blocks all actions on closed request',
        status: 'closed',
        action: 'confirm_repayment',
        context: { confirmedPaise: 50_000, repaidPaise: 0, deltaPaise: 50_000 },
      },
      {
        name: 'blocks all actions on cancelled request',
        status: 'cancelled',
        action: 'close_early',
        context: {},
      },
    ];

    it.each(invalidCases)('$name', ({ status, action, context }) => {
      expect(() => getNextSaalaStatus(status, action, context)).toThrow();
    });
  });

  describe('canUserViewSaalaRequest (visibility helper)', () => {
    const publicReq = { id: 'r1', borrower_id: 'u-meena', visibility: 'all' };
    const privateReq = { id: 'r2', borrower_id: 'u-meena', visibility: 'specific' };

    it('lets active members and admins view visibility=all requests only', () => {
      expect(canUserViewSaalaRequest(publicReq, 'u-aarav', 'member')).toBe(true);
      expect(canUserViewSaalaRequest(publicReq, 'u-admin', 'admin')).toBe(true);
      expect(canUserViewSaalaRequest(publicReq, 'u-vis', 'visitor')).toBe(false);
      expect(canUserViewSaalaRequest(publicReq, 'u-blk', 'blocked')).toBe(false);
      expect(canUserViewSaalaRequest(publicReq, null, null)).toBe(false);
    });

    it('restricts visibility=specific requests to borrower + selected recipients (no admin bypass)', () => {
      const recipients = ['u-aarav', 'u-deepa'];
      expect(canUserViewSaalaRequest(privateReq, 'u-meena', 'member', recipients)).toBe(true);
      expect(canUserViewSaalaRequest(privateReq, 'u-aarav', 'member', recipients)).toBe(true);
      expect(canUserViewSaalaRequest(privateReq, 'u-other', 'member', recipients)).toBe(false);
      expect(canUserViewSaalaRequest(privateReq, 'u-admin', 'admin', recipients)).toBe(false);
      expect(canUserViewSaalaRequest(privateReq, 'u-vis', 'visitor', recipients)).toBe(false);
    });
  });

  describe('getSaalaDueBadge', () => {
    it('flags due soon and overdue on open/funded/repaying requests and hides on closed/cancelled', () => {
      expect(getSaalaDueBadge('2026-11-10', 'open', '2026-11-12')).toEqual({
        variant: 'overdue',
        label: 'Overdue by 2 days',
      });
      expect(getSaalaDueBadge('2026-11-12', 'funded', '2026-11-12')).toEqual({
        variant: 'due_soon',
        label: 'Due today',
      });
      expect(getSaalaDueBadge('2026-11-15', 'repaying', '2026-11-12')).toEqual({
        variant: 'due_soon',
        label: 'Due in 3 days',
      });
      expect(getSaalaDueBadge('2026-11-20', 'open', '2026-11-12')).toBeNull();
      expect(getSaalaDueBadge('2026-11-10', 'closed', '2026-11-12')).toBeNull();
      expect(getSaalaDueBadge('2026-11-10', 'cancelled', '2026-11-12')).toBeNull();
    });
  });

  describe('resolveSaalaChatRouting & single-request progress deduction', () => {
    it('routes all-member requests to all chats and specific requests strictly to selected 1:1 DMs only', () => {
      const allRoute = resolveSaalaChatRouting('all');
      expect(allRoute.sendToGroupChats).toBe(true);
      expect(allRoute.sendToAllDirectChats).toBe(true);

      const oneFriendRoute = resolveSaalaChatRouting('specific', ['u-aarav', 'u-aarav']);
      expect(oneFriendRoute.sendToGroupChats).toBe(false);
      expect(oneFriendRoute.sendToAllDirectChats).toBe(false);
      expect(oneFriendRoute.directRecipientIds).toEqual(['u-aarav']);

      expect(() => resolveSaalaChatRouting('public')).toThrow(/Invalid/i);
    });

    it('subtracts confirmed partial contribution from shared ₹100 request leaving ₹50', () => {
      const afterFiftyPaid = computeSaalaTotals(10_000, [
        { amount_paise: 5_000, status: 'confirmed' },
      ]);
      expect(afterFiftyPaid.confirmedPaise).toBe(5_000n);
      expect(afterFiftyPaid.remainingPaise).toBe(5_000n);
      expect(afterFiftyPaid.progressPercent).toBe(50);

      expect(validateContributionAmount(5_000, afterFiftyPaid.remainingPaise)).toBe(5_000n);
      expect(() =>
        validateContributionAmount(5_100, afterFiftyPaid.remainingPaise)
      ).toThrow(/exceed/i);
    });
  });
});

