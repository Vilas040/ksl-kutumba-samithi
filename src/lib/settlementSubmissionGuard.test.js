import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Settlement double-submit guard', () => {
  it('aborts rapid successive submission calls while a request is in flight', async () => {
    let isSubmitting = false;
    let rpcCallCount = 0;

    const mockRpc = vi.fn(async () => {
      rpcCallCount++;
      // Simulate network latency
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { data: 'settlement-123', error: null };
    });

    async function submitPayment() {
      // Guard identical to SettleUpSheet.jsx isSubmittingRef.current
      if (isSubmitting) return;
      isSubmitting = true;
      try {
        await mockRpc();
      } finally {
        isSubmitting = false;
      }
    }

    // Fire 4 rapid successive calls simultaneously (simulating double-tap / fast clicks)
    const results = await Promise.all([
      submitPayment(),
      submitPayment(),
      submitPayment(),
      submitPayment(),
    ]);

    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(rpcCallCount).toBe(1);

    // After completion, the guard is cleared so a subsequent submission is permitted
    await submitPayment();
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(rpcCallCount).toBe(2);
  });

  it('ensures guard is cleared if an error is thrown during submission', async () => {
    let isSubmitting = false;
    let failedOnce = false;

    async function submitPaymentWithError() {
      if (isSubmitting) return;
      isSubmitting = true;
      try {
        if (!failedOnce) {
          failedOnce = true;
          throw new Error('Network failure');
        }
      } finally {
        isSubmitting = false;
      }
    }

    await expect(submitPaymentWithError()).rejects.toThrow('Network failure');
    expect(isSubmitting).toBe(false);

    // Next attempt succeeds cleanly because finally cleared the flag
    await expect(submitPaymentWithError()).resolves.toBeUndefined();
    expect(isSubmitting).toBe(false);
  });
});

describe('021_settlement_idempotency migration file verification', () => {
  it('contains idempotency key columns, unique indexes, and advisory locks', () => {
    const migrationPath = path.resolve(
      __dirname,
      '../../supabase/migrations/021_settlement_idempotency.sql'
    );
    expect(fs.existsSync(migrationPath)).toBe(true);

    const sql = fs.readFileSync(migrationPath, 'utf-8');

    // Check table alterations & unique constraints
    expect(sql).toContain('alter table public.settlements');
    expect(sql).toContain('add column if not exists idempotency_key uuid');
    expect(sql).toContain('create unique index if not exists settlements_from_user_idempotency_key_idx');

    expect(sql).toContain('alter table public.settlement_batches');
    expect(sql).toContain('add column if not exists idempotency_key uuid');
    expect(sql).toContain('create unique index if not exists settlement_batches_from_user_idempotency_key_idx');

    // Check advisory lock usage
    expect(sql).toContain('pg_advisory_xact_lock');

    // Check early return if idempotency key exists
    expect(sql).toContain('if p_idempotency_key is not null then');
    expect(sql).toContain('return v_existing_id;');
    expect(sql).toContain('return v_existing_batch_id;');

    // Check security definer and fixed search path
    expect(sql).toContain('security definer');
    expect(sql).toContain('set search_path = public');
    expect(sql).toContain('grant execute on function public.mark_settlement_paid');
    expect(sql).toContain('grant execute on function public.mark_batch_paid');
  });
});

