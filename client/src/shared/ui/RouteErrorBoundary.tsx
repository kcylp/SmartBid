import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { getRouteErrorDisplayMessage } from '../../app/routeErrorMessage.mjs';

interface RouteErrorBoundaryProps {
  children: ReactNode;
  resetKey: string;
  onRecover: () => void;
  onRetry: () => void;
}

interface RouteErrorBoundaryState {
  error: Error | null;
  retryKey: number;
}

class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = {
    error: null,
    retryKey: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<RouteErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Route rendering failed', error, info.componentStack);
  }

  componentDidUpdate(previousProps: RouteErrorBoundaryProps) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  private retry = () => {
    this.props.onRetry();
    this.setState((state) => ({
      error: null,
      retryKey: state.retryKey + 1,
    }));
  };

  render() {
    if (this.state.error) {
      return (
        <div className="page-stack">
          <section className="panel">
            <div className="secondary-menu-empty" role="alert">
              <strong>页面加载失败</strong>
              <span>{getRouteErrorDisplayMessage(this.state.error)}</span>
              <div className="inline-actions">
                <button type="button" className="primary-action" onClick={this.retry}>重试</button>
                <button type="button" className="secondary-action" onClick={this.props.onRecover}>返回标书生成</button>
              </div>
            </div>
          </section>
        </div>
      );
    }

    return <Fragment key={this.state.retryKey}>{this.props.children}</Fragment>;
  }
}

export default RouteErrorBoundary;
