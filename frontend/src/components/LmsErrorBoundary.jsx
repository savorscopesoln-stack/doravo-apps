import React from "react";

/* Catches a render crash in an LMS screen and shows a message instead of a blank page.
   Usage: <LmsErrorBoundary><LmsAdmin /></LmsErrorBoundary>

   Look: the dashboard's status card — outlined panel, a tinted warning icon,
   plain wording, "Reload page" as the main action and "Try again" (re-renders the
   screen without a full reload, which is enough after a passing network hiccup).
   Self-contained styles on purpose: it must still look right if the screen that
   crashed was the one that loads the shared stylesheet. */

const CSS = `
.leb { display: flex; justify-content: center; padding: 48px 16px; }
.leb-card { width: 100%; padding: 32px 24px; border: 1px solid var(--border, #E2E5EA); border-radius: 14px;
  background: var(--card, #fff); color: var(--text, #0B0F19); text-align: center; box-shadow: var(--shadow-sm, 0 1px 2px rgba(16,24,40,.05)); }
.leb-icon { display: inline-grid; place-items: center; width: 44px; height: 44px; margin-bottom: 14px; border-radius: 12px;
  background: var(--warning-tint, #FCF3E6); color: var(--warning, #B45309); }
.leb h2 { margin: 0 0 6px; font-size: 18px; font-weight: 600; letter-spacing: -.01em; }
.leb p { margin: 0 auto 20px; max-width: 52ch; font-size: 14px; line-height: 1.6; color: var(--text-muted, #64748B); }
.leb-actions { display: inline-flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.leb-btn { display: inline-flex; align-items: center; height: 36px; padding: 0 14px; border-radius: 10px; font-family: inherit;
  font-size: 13.5px; font-weight: 500; cursor: pointer; border: 1px solid var(--border, #E2E5EA); background: var(--card, #fff); color: var(--text, #0B0F19); }
.leb-btn:hover { background: var(--hover, rgba(28,25,23,.045)); }
.leb-btn.is-primary { background: var(--primary-solid, #8B1E2D); border-color: transparent; color: #fff; }
.leb-btn.is-primary:hover { background: var(--primary-dark, #6F1725); }
.leb-btn:focus-visible { outline: 2px solid var(--primary, #8B1E2D); outline-offset: 2px; }
.leb details { margin-top: 18px; text-align: left; font-size: 12px; color: var(--text-muted, #64748B); }
.leb pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: 8px 0 0; padding: 10px; border-radius: 8px; background: var(--hover, #F4F4F5); }
`;

export default class LmsErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("LMS screen crashed:", error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    const dev = typeof import.meta !== "undefined" && import.meta.env?.DEV;
    return (
      <div className="leb" role="alert">
        <style>{CSS}</style>
        <div className="leb-card">
          <span className="leb-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" />
            </svg>
          </span>
          <h2>This page could not be shown</h2>
          <p>Something went wrong while displaying this screen. Please reload the page. If it keeps happening, tell your administrator.</p>
          <div className="leb-actions">
            <button type="button" className="leb-btn is-primary" onClick={() => window.location.reload()}>Reload page</button>
            <button type="button" className="leb-btn" onClick={() => this.setState({ error: null })}>Try again</button>
          </div>
          {dev && (
            <details>
              <summary>Technical details</summary>
              <pre>{String(this.state.error?.stack || this.state.error)}</pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}
