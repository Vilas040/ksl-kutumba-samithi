import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import ErrorBoundary from './ErrorBoundary';

function BrokenComponent() {
  throw new Error('Test crash in child component');
}

function SafeComponent() {
  return <div>Safe child content</div>;
}

describe('ErrorBoundary', () => {
  it('renders safe children normally', () => {
    const html = renderToString(
      <ErrorBoundary>
        <SafeComponent />
      </ErrorBoundary>
    );
    expect(html).toContain('Safe child content');
  });

  it('renders friendly recovery alert when child throws in error boundary state', () => {
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = { hasError: true, error: new Error('Simulated boom') };
    const rendered = boundary.render();
    const html = renderToString(rendered);
    expect(html).toContain('Something went wrong');
    expect(html).toContain('Try again');
  });

  it('renders custom fallback when provided', () => {
    const boundary = new ErrorBoundary({
      fallback: <div>Custom fallback UI</div>,
      children: null,
    });
    boundary.state = { hasError: true, error: new Error('Simulated boom') };
    const rendered = boundary.render();
    const html = renderToString(rendered);
    expect(html).toContain('Custom fallback UI');
  });
});

