import { Component } from "react";

// V11.0 Phase 1/41 — this app had NO error boundary anywhere before this:
// any uncaught render error crashed to a blank white screen with no way
// back, particularly bad on mobile where a citizen can't open devtools to
// see what happened. Shows a plain, non-technical message and a reload
// action; the real error (with stack trace) goes to the developer console
// only — never rendered to the user, per the spec's "do not expose stack
// traces to users" instruction.
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info?.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="register-section" style={{ textAlign: "center", paddingTop: "15vh" }}>
        <h1>Something went wrong</h1>
        <p>Congo Unity ran into a problem showing this page. Your data is safe.</p>
        <button type="button" onClick={this.handleReload}>Reload</button>
      </div>
    );
  }
}

export default ErrorBoundary;
