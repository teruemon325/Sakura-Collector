import React from 'react';

interface Props {
  children: React.ReactNode;
  /** Shown instead of the children once drawing them has failed. */
  fallback: React.ReactNode;
}

/** One broken panel must not turn the whole game into a white page. */
export class ErrorBoundary extends React.Component<Props, { failed: boolean }> {
  declare props: Props;
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Crashed() {
  return (
    <main className="crashed" role="alert">
      <h1>うまく表示できませんでした</h1>
      <p>ごめんね。保存した記録は、消さずに残してあるよ。</p>
      <button type="button" onClick={() => window.location.reload()}>もう一度ひらく</button>
    </main>
  );
}
