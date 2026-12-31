import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ein unerwarteter Fehler ist aufgetreten.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] text-[#1F1B16] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl border border-[#E2DDD3] p-6 shadow-sm space-y-4 text-center">
            <AlertCircle className="w-10 h-10 text-[#991B1B] mx-auto" />
            <h1 className="font-display text-2xl font-semibold">
              Etwas ist schiefgelaufen
            </h1>
            <p className="text-sm text-[#5C554C] leading-relaxed">
              Bitte lade die Seite kurz neu. Deine lokal gespeicherten Rezepte und Einstellungen
              bleiben erhalten.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[46px] px-5 rounded-xl bg-[#2D5A3D] hover:bg-[#21442D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Seite neu laden
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
