import { Component, type ReactNode } from "react";

/** Shows `instead` when what is inside cannot be drawn, and calls `onBroken` once. */
export class RenderGuard extends Component<{ instead: ReactNode; onBroken?: () => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  private told = false;

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch() {
    if (this.told) return;
    this.told = true;
    this.props.onBroken?.();
  }

  render() {
    return this.state.broken ? this.props.instead : this.props.children;
  }
}
