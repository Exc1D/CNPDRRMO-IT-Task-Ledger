import React from 'react';
import { extractFriendlyFirestoreMessage } from '../lib/firebase';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: extractFriendlyFirestoreMessage(error),
    };
  }

  public componentDidCatch(error: Error) {
    console.error('IT Log Book caught error:', error);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen stationery-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center shadow-sm">
            <h1 className="font-display text-lg font-semibold text-slate-900">
              Something interrupted the log book
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {this.state.message || 'Please try reloading the workspace.'}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-6 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
