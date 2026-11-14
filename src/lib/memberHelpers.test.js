import { describe, expect, it } from 'vitest';
import {
  cleanMemberName,
  extractMemberNamesFromSite,
  getFirstName,
} from './memberHelpers';

describe('getFirstName', () => {
  it('extracts the first name component', () => {
    expect(getFirstName('Vilas GV')).toBe('Vilas');
    expect(getFirstName('Deepa Krishnan')).toBe('Deepa');
    expect(getFirstName('Suresh')).toBe('Suresh');
    expect(getFirstName('')).toBe('');
    expect(getFirstName(null)).toBe('');
  });
});

describe('cleanMemberName', () => {
  it('preserves clean display names', () => {
    expect(cleanMemberName('Vilas')).toBe('Vilas');
    expect(cleanMemberName('Vilas GV')).toBe('Vilas GV');
    expect(cleanMemberName('  Ramesh Rao  ')).toBe('Ramesh Rao');
  });

  it('extracts friendly capitalized name from email address', () => {
    expect(cleanMemberName('vilasgv800@gmail.com')).toBe('Vilasgv');
    expect(cleanMemberName('deepa.k@yahoo.com')).toBe('Deepa K');
    expect(cleanMemberName('suresh_kumar_12@outlook.com')).toBe('Suresh Kumar');
  });

  it('handles empty, null, and non-string inputs safely', () => {
    expect(cleanMemberName('')).toBe('');
    expect(cleanMemberName(null)).toBe('');
    expect(cleanMemberName(undefined)).toBe('');
    expect(cleanMemberName(12345)).toBe('');
  });
});

describe('extractMemberNamesFromSite', () => {
  it('extracts and deduplicates names from landing RPC rows', () => {
    const landingRpcData = [{ name: 'Vilas' }, { name: 'Deepa K' }, { name: 'Vilas' }];
    expect(extractMemberNamesFromSite({ landingRpcData })).toEqual(['Vilas', 'Deepa']);
  });

  it('extracts names from directory RPC data when logged in', () => {
    const directoryRpcData = [
      { display_name: 'Vilas' },
      { display_name: 'Suresh' },
    ];
    expect(extractMemberNamesFromSite({ directoryRpcData })).toEqual(['Vilas', 'Suresh']);
  });

  it('extracts names from profiles and allowed emails', () => {
    const profilesData = [{ display_name: 'Vilas' }];
    const allowedEmailsData = [{ email: 'newfriend@gmail.com' }];
    expect(
      extractMemberNamesFromSite({ profilesData, allowedEmailsData })
    ).toEqual(['Vilas', 'Newfriend']);
  });

  it('falls back to provided fallback when all sources are empty', () => {
    expect(extractMemberNamesFromSite({ fallback: ['Vilas'] })).toEqual(['Vilas']);
    expect(extractMemberNamesFromSite({})).toEqual(['Vilas']);
  });
});

