import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./index.css";

class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };

  static getDerivedStateFromError(): { error: boolean } {
    return { error: true };
  }

  render() {
    if (this.state.error) {
      const spanish = document.documentElement.lang === "es";
      return (
        <main className="wrap crash">
          <h1>{spanish ? "Algo ha fallado." : "Something went wrong."}</h1>
          <button type="button" className="btn btn-yes" onClick={() => window.location.reload()}>
            {spanish ? "Recargar" : "Reload"}
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

if (import.meta.env.PROD) {
  void import("virtual:pwa-register").then(({ registerSW }) => {
    registerSW({ immediate: true });
  });
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Boundary>
        <App />
      </Boundary>
    </StrictMode>,
  );
}
