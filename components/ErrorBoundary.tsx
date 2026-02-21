"use client";

import React, { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[Canvas ErrorBoundary]", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex min-h-screen items-center justify-center bg-background p-8"
          role="alert"
        >
          <div className="max-w-md rounded-lg bg-surface p-8 shadow-sm">
            <h2 className="mb-2 font-serif text-xl text-foreground">
              Something went wrong
            </h2>
            <p className="mb-4 text-sm text-text-muted">
              Canvas ran into an unexpected error. Try refreshing the page.
            </p>
            {this.state.error && (
              <pre className="mb-4 overflow-auto rounded bg-background p-3 font-mono text-xs text-error">
                {this.state.error.message}
              </pre>
            )}
            <button
              onClick={this.handleReset}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:opacity-90"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
