import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from './ui/Button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    // Keep console detail minimal for local debugging without leaking telemetry
    if (import.meta.env.DEV) {
      console.error('FrameStory UI error:', error);
    }
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center shadow-sm">
          <div className="mx-auto h-10 w-10 rounded-lg bg-red-50 flex items-center justify-center">
            <AlertCircle className="h-5 w-5 text-red-600" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-ink">
            Something went wrong
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
            FrameStory encountered an unexpected issue. Your saved projects remain safely
            stored in this browser.
          </p>
          {this.state.message && (
            <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-xs font-mono text-ink-muted break-words">
              {this.state.message}
            </p>
          )}
          <div className="mt-5 flex justify-center">
            <Button variant="primary" size="sm" onClick={this.handleReload}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reload FrameStory
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
