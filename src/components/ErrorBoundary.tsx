import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally avoid logging document contents or user values to console.
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' })
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-border rounded-lg p-8 shadow-sm">
            <div className="w-10 h-10 rounded-md bg-danger-bg border border-danger-border flex items-center justify-center text-danger mb-4">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-ink mb-2">Something went wrong</h1>
            <p className="text-sm text-ink-secondary leading-relaxed mb-4">
              Purti encountered an unexpected error inside this browser tab. Your saved local sessions in IndexedDB remain intact.
            </p>
            <p className="text-xs font-mono bg-surface-subtle border border-border rounded px-3 py-2 text-ink-muted mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 bg-accent hover:bg-accent-hover text-white text-sm font-medium px-4 py-2 rounded-md transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload workspace
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
