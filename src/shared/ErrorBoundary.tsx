import { Component, type ReactNode } from 'react'

interface Props {
  fallback: (reset: () => void, error: Error) => ReactNode
  children: ReactNode
  onError?: (error: Error) => void
}

interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error): void {
    this.props.onError?.(error)
  }

  reset = () => this.setState({ error: null })

  render() {
    return this.state.error ? this.props.fallback(this.reset, this.state.error) : this.props.children
  }
}
