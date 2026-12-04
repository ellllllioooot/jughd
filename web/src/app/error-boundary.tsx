import { Component, type ReactNode } from "react";
import { OwlGuide } from "../design/guide";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="page error-page">
          <h1 className="visually-hidden">خطای غیرمنتظره</h1>
          <OwlGuide
            mood="shy"
            say="crash"
            role="alert"
            size={88}
            actions={
              <button className="btn btn-primary" onClick={() => window.location.reload()}>
                دوباره باز کن
              </button>
            }
          >
            <strong>اوه، یه چیزی خراب شد.</strong>
            <p>تقصیر تو نیست. صفحه رو دوباره باز کن، معمولاً درست می‌شه.</p>
          </OwlGuide>
        </main>
      );
    }
    return this.props.children;
  }
}
