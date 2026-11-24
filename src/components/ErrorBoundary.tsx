import React from 'react';
import {AlertCircle, RefreshCw} from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  State
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Something unexpected happened while syncing your workspace.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        friendly = parsed.error.includes('Quota exceeded')
          ? 'Daily cloud database quota has been reached. Your quota resets tomorrow.'
          : 'A cloud permission or sync error occurred. Please reload or sign in again.';
      }
    } catch {
      if (error.message) {
        friendly = error.message;
      }
    }
    return {hasError: true, message: friendly};
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F7F7FA] dark:bg-[#0C0B12] p-6">
          <div className="w-full max-w-md surface-card rounded-[28px] p-8 text-center">
            <div className="icon-squircle mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEEEF] dark:bg-[#32171D] text-[#C84050] dark:text-[#F87D8A]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Unable to load workspace
            </h2>
            <p className="mt-2 text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-medium transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Reload stakd
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
