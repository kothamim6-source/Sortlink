import React from 'react';
import { saveSession } from '../linkpro/api';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Unknown render error');
    return {
      hasError: true,
      errorMessage: msg,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearCacheAndReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
      }
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  private handleResetSession = () => {
    saveSession(null);
    void this.handleClearCacheAndReload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#f6f8fc] text-[#0f172a] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#fecaca] bg-white p-6 shadow-xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#fee2e2] text-[#dc2626] font-black text-lg flex items-center justify-center shrink-0">
              !
            </div>
            <div>
              <h1 className="text-lg font-black text-[#0f172a]">19-20 LinkPro Load Error</h1>
              <p className="text-xs text-[#64748b]">
                An unexpected error occurred while rendering the console.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="rounded-xl bg-[#f8fafc] border border-[#e2e8f0] p-3 text-xs font-mono-code text-[#b91c1c] break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] text-white font-extrabold text-sm cursor-pointer"
            >
              Reload Console
            </button>

            <button
              type="button"
              onClick={() => void this.handleClearCacheAndReload()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#0f172a] font-bold text-xs cursor-pointer"
            >
              Clear Cache &amp; Reload
            </button>

            <button
              type="button"
              onClick={this.handleResetSession}
              className="w-full py-2 px-4 rounded-xl border border-[#e2e8f0] text-[#475569] font-semibold text-xs cursor-pointer hover:bg-[#f8fafc]"
            >
              Reset Session &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
