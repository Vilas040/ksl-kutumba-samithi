import { describe, expect, it } from 'vitest';
import { buildUpiPayLink } from './upi';

describe('buildUpiPayLink', () => {
  it('builds exact expected strings for required paise amounts', () => {
    const vpa = 'vilas@okhdfcbank';
    const name = 'Vilas';
    const note = 'KSL';

    // 1 paise -> 0.01
    expect(buildUpiPayLink({ vpa, name, amountPaise: 1, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=0.01&cu=INR&tn=KSL'
    );

    // 10 paise -> 0.10
    expect(buildUpiPayLink({ vpa, name, amountPaise: 10, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=0.10&cu=INR&tn=KSL'
    );

    // 99 paise -> 0.99
    expect(buildUpiPayLink({ vpa, name, amountPaise: 99, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=0.99&cu=INR&tn=KSL'
    );

    // 100 paise -> 1.00
    expect(buildUpiPayLink({ vpa, name, amountPaise: 100, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=1.00&cu=INR&tn=KSL'
    );

    // 9999 paise -> 99.99
    expect(buildUpiPayLink({ vpa, name, amountPaise: 9999, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=99.99&cu=INR&tn=KSL'
    );

    // 123450 paise -> 1234.50
    expect(buildUpiPayLink({ vpa, name, amountPaise: 123450, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=1234.50&cu=INR&tn=KSL'
    );

    // 10000000 paise -> 100000.00
    expect(buildUpiPayLink({ vpa, name, amountPaise: 10000000, note })).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=100000.00&cu=INR&tn=KSL'
    );
  });

  it('safely handles payee name rules (ASCII filtering, Kannada fallback, "&" and spaces)', () => {
    const vpa = 'vilas@okhdfcbank';

    // "Vilas & Friends" stays encoded correctly with spaces as %20 and & as %26
    const linkAmpersand = buildUpiPayLink({
      vpa,
      name: 'Vilas & Friends',
      amountPaise: 25000,
      note: 'KSL Kutumba Samithi',
    });
    expect(linkAmpersand).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas%20%26%20Friends&am=250.00&cu=INR&tn=KSL%20Kutumba%20Samithi'
    );

    // "Vilas ಕುಟುಂಬ" filters out non-ASCII to become "Vilas"
    const linkMixed = buildUpiPayLink({
      vpa,
      name: 'Vilas ಕುಟುಂಬ',
      amountPaise: 10000,
      note: 'KSL Note',
    });
    expect(linkMixed).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=Vilas&am=100.00&cu=INR&tn=KSL%20Note'
    );

    // Kannada only "ಕುಟುಂಬ" has 0 ASCII characters remaining, falls back to "KSL Member"
    const linkKannadaOnly = buildUpiPayLink({
      vpa,
      name: 'ಕುಟುಂಬ',
      amountPaise: 10000,
      note: 'KSL Note',
    });
    expect(linkKannadaOnly).toBe(
      'upi://pay?pa=vilas%40okhdfcbank&pn=KSL%20Member&am=100.00&cu=INR&tn=KSL%20Note'
    );

    // Collapses consecutive whitespace and trims
    const linkSpaces = buildUpiPayLink({
      vpa,
      name: '   Vilas     K    ',
      amountPaise: 5000,
      note: 'Note',
    });
    expect(linkSpaces).toContain('pn=Vilas%20K');

    // Caps payee name at 60 characters
    const longName = 'Vilas Rao Kumaraswamy Layout Bengaluru Karnataka India Extra Characters';
    const linkLong = buildUpiPayLink({
      vpa,
      name: longName,
      amountPaise: 5000,
      note: 'Note',
    });
    const expectedName = longName.slice(0, 60);
    expect(expectedName.length).toBe(60);
    expect(linkLong).toContain(`pn=${encodeURIComponent(expectedName)}`);
  });

  it('accepts UPI IDs with digits and hyphens in handle, and rejects invalid ones', () => {
    // Valid bank handles with digits or hyphens
    expect(
      buildUpiPayLink({ vpa: 'user@axisbank1', name: 'User', amountPaise: 100 })
    ).toContain('pa=user%40axisbank1');

    expect(
      buildUpiPayLink({ vpa: 'user@post-bank', name: 'User', amountPaise: 100 })
    ).toContain('pa=user%40post-bank');

    expect(
      buildUpiPayLink({ vpa: 'user.name-123@okhdfcbank', name: 'User', amountPaise: 100 })
    ).toContain('pa=user.name-123%40okhdfcbank');

    // Invalid: handle starts with digit
    expect(() =>
      buildUpiPayLink({ vpa: 'user@1bank', name: 'User', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);

    // Invalid: missing handle
    expect(() =>
      buildUpiPayLink({ vpa: 'user@', name: 'User', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);

    // Invalid: spaces
    expect(() =>
      buildUpiPayLink({ vpa: 'spaces in@vpa', name: 'User', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);

    expect(() =>
      buildUpiPayLink({ vpa: 'user@handle with space', name: 'User', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);

    // Invalid: missing @
    expect(() =>
      buildUpiPayLink({ vpa: 'not-a-vpa', name: 'User', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);
  });

  it('rejects zero or negative amounts', () => {
    expect(() =>
      buildUpiPayLink({ vpa: 'aarav@okaxis', name: 'Aarav', amountPaise: 0 })
    ).toThrow(/more than ₹0/i);

    expect(() =>
      buildUpiPayLink({ vpa: 'aarav@okaxis', name: 'Aarav', amountPaise: -1 })
    ).toThrow(/Amount cannot be negative/i);

    expect(() =>
      buildUpiPayLink({ vpa: 'aarav@okaxis', name: 'Aarav', amountPaise: -100 })
    ).toThrow(/Amount cannot be negative/i);
  });

  it('trims very long notes to a maximum of 50 characters', () => {
    const longNote =
      'This is a very long settlement note that clearly exceeds fifty characters in total length for this test';

    const link = buildUpiPayLink({
      vpa: 'aarav@okaxis',
      name: 'Aarav',
      amountPaise: 5000,
      note: longNote,
    });

    const expectedTrimmed = longNote.slice(0, 50); // exactly 50 chars
    expect(expectedTrimmed.length).toBe(50);
    expect(link).toContain(`tn=${encodeURIComponent(expectedTrimmed)}`);
  });
});
