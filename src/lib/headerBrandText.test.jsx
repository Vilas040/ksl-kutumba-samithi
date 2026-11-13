import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import HeaderBrandText from '../components/HeaderBrandText';

describe('HeaderBrandText', () => {
  it('renders both English and Kannada layers for mobile variant', () => {
    const html = renderToString(<HeaderBrandText variant="mobile" />);

    expect(html).toContain('KSL Kutumba Samithi');
    expect(html).toContain('Kumaraswamy Layout');
    expect(html).toContain('ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ');
    expect(html).toContain('ಬೆಂಗಳೂರು');
    expect(html).toContain('lang="kn"');
  });

  it('renders both English and Kannada layers for sidebar variant', () => {
    const html = renderToString(<HeaderBrandText variant="sidebar" />);

    expect(html).toContain('KSL Kutumba Samithi');
    expect(html).toContain('Kumaraswamy Layout');
    expect(html).toContain('ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ');
    expect(html).toContain('ಬೆಂಗಳೂರು');
  });

  it('renders inline desktop variant without subtitle', () => {
    const html = renderToString(<HeaderBrandText variant="desktop-inline" />);

    expect(html).toContain('KSL Kutumba Samithi');
    expect(html).not.toContain('Kumaraswamy Layout');
    expect(html).toContain('ಕುಮಾರಸ್ವಾಮಿ ಲೇಔಟ್ ಕುಟುಂಬ ಸಮಿತಿ');
    expect(html).not.toContain('ಬೆಂಗಳೂರು');
  });
});
