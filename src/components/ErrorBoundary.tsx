import React from 'react';
import {AlertCircle, RefreshCw} from './icons';
import {isChunkLoadError, recoverFromStaleBuild} from '../lib/lazyRetry';

interface State {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
  reloading: boolean;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  State
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: '', isChunkError: false, reloading: false};
  }

  static getDerivedStateFromError(error: Error): State {
    const chunkError = isChunkLoadError(error);
    if (chunkError) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      return {
        hasError: true,
        isChunkError: true,
        reloading: false,
        message: offline
          ? "You're offline and this screen wasn't cached yet. Reconnect and tap Reload."
          : 'A newer version of stakd was just published. Tap Reload to update.',
      };
    }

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
    return {hasError: true, message: friendly, isChunkError: false, reloading: false};
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      void recoverFromStaleBuild(false);
    }
  }

  private handleReload = () => {
    this.setState({reloading: true});
    void recoverFromStaleBuild(true);
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100svh] flex items-center justify-center bg-[#F7F7FA] dark:bg-[#0C0C0E] p-6">
          <div className="w-full max-w-md surface-card rounded-[28px] p-8 text-center">
            <div className="icon-squircle mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEEEF] dark:bg-[#32171D] text-[#C84050] dark:text-[#F87D8A]">
              <AlertCircle className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-semibold text-[#111820] dark:text-[#F1F5F9]">
              {this.state.isChunkError ? 'Update available' : 'Unable to load workspace'}
            </h2>
            <p className="mt-2 text-sm text-[#4E5D6C] dark:text-[#9AA8B6] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              disabled={this.state.reloading}
              onClick={this.handleReload}
              className="btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-70"
            >
              <RefreshCw className={`h-4 w-4 ${this.state.reloading ? 'animate-spin' : ''}`} />
              {this.state.reloading ? 'Updating…' : 'Reload stakd'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
