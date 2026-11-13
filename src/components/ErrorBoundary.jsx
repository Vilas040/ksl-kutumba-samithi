import { Component } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { getButtonClasses } from './ui';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Log error cleanly for debugging
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.props.onError?.(error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        if (typeof this.props.fallback === 'function') {
          return this.props.fallback(this.state.error, this.handleReset);
        }
        return this.props.fallback;
      }

      return (
        <div
          role="alert"
          className="min-h-[220px] w-full p-6 flex flex-col items-center justify-center text-center gap-3 bg-[var(--ksl-surface)] rounded-2xl border border-[var(--ksl-border)] shadow-ksl-sm"
        >
          <div className="w-11 h-11 rounded-2xl bg-[var(--ksl-danger-soft)] text-[var(--ksl-danger-text)] flex items-center justify-center shrink-0">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="font-bold text-sm sm:text-base text-[var(--ksl-text-primary)]">
              Something went wrong
            </h3>
            <p className="text-xs text-[var(--ksl-text-secondary)] leading-relaxed">
              An unexpected display issue occurred in this section. You can try refreshing.
            </p>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className={getButtonClasses({ variant: 'primary', size: 'sm', className: 'mt-1' })}
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

