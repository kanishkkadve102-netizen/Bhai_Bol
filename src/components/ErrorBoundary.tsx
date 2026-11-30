import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected application error",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[BahiBol ErrorBoundary]", error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: "" });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F7F4] text-[#17191C] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E2DC] rounded-2xl p-6 space-y-4">
            <h1 className="font-display font-bold text-xl text-[#17191C]">
              BahiBol encountered an error
            </h1>
            <p className="text-sm text-[#4B525C] leading-relaxed">
              Aapka khata IndexedDB mein surakshit hai. Dobara shuru karne ke liye neeche button dabaiye.
            </p>
            {this.state.message && (
              <p className="text-xs font-mono-num text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F6B4E] hover:bg-[#0B573F] text-white text-sm font-semibold transition-colors"
            >
              Reload BahiBol
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
