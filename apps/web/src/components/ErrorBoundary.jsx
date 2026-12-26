'use client';

import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-obsidian text-offwhite flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-charcoal border border-slateBorder rounded-2xl p-8 text-center">
            <p className="text-xs uppercase tracking-[0.25em] text-stone mb-3">
              ASL CASUAL
            </p>
            <h2 className="font-serif text-3xl mb-3">Something went wrong</h2>
            <p className="text-sm text-mist/70 mb-6">
              {this.state.error?.message || 'Unexpected UI error occurred.'}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-stone text-obsidian text-xs font-semibold uppercase tracking-[0.18em] rounded-full hover:bg-offwhite transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
