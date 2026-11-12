import { describe, expect, it } from 'vitest';
import { buildUpiPayLink } from './upi';

describe('buildUpiPayLink', () => {
  it('encodes names with spaces, "&", and non-ASCII characters and formats amounts with 2 decimals', () => {
    const link1 = buildUpiPayLink({
      vpa: 'aarav.rao@okicici',
      name: 'Aarav & Friends ಕನ್ನಡ',
      amountPaise: 1,
      note: 'Tea & Coffee #1',
    });

    expect(link1).toBe(
      'upi://pay?pa=aarav.rao%40okicici&pn=Aarav%20%26%20Friends%20%E0%B2%95%E0%B2%A8%E0%B3%8D%E0%B2%A8%E0%B2%A1&am=0.01&cu=INR&tn=Tea%20%26%20Coffee%20%231'
    );

    const link100 = buildUpiPayLink({
      vpa: 'priya@ybl',
      name: 'Priya S',
      amountPaise: 100,
      note: 'KSL Gokarna Trip',
    });
    expect(link100).toContain('am=1.00');
    expect(link100).toContain('pa=priya%40ybl');

    const linkHuge = buildUpiPayLink({
      vpa: 'rohan@upi',
      name: 'Rohan',
      amountPaise: 123456789,
      note: 'Big bill',
    });
    expect(linkHuge).toContain('am=1234567.89');
  });

  it('rejects missing/invalid UPI VPAs or zero amounts', () => {
    expect(() =>
      buildUpiPayLink({ vpa: 'not-a-vpa', name: 'Aarav', amountPaise: 100 })
    ).toThrow(/valid UPI ID/i);

    expect(() =>
      buildUpiPayLink({ vpa: 'aarav@okaxis', name: 'Aarav', amountPaise: 0 })
    ).toThrow(/more than ₹0/i);
  });
});

