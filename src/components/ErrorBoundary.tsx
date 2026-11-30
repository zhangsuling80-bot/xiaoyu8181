import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 单个页面渲染出错时的兜底，避免整站白屏。
 * 刻意不展示错误堆栈：对用户没意义，还可能泄露内部结构。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('页面渲染失败：', error.message, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="panel empty-state">
          <span className="eyebrow">SOMETHING WRONG</span>
          <h1>这个页面没能打开</h1>
          <p className="muted">内容可能已被删除，或者页面遇到了临时问题。刷新一次通常能恢复。</p>
          <div className="actions">
            <button className="button" type="button" onClick={() => window.location.reload()}>刷新页面</button>
            <a className="button secondary" href="/">回到首页</a>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}
