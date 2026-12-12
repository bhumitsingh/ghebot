import { useState } from 'react';
import { describeError, type ErrorKind } from '../../shared/errors';

interface ErrorCardProps {
  message: string;
  onRetry(): void;
  onFixKey(): void;
  onOpenSettings(): void;
}

/** A small glyph per kind of failure, drawn on a 20×20 grid. */
function ErrorGlyph({ kind }: { kind: ErrorKind }) {
  const common = { width: 18, height: 18, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (kind === 'missing-key' || kind === 'auth') {
    return (
      <svg {...common} aria-hidden>
        <circle cx="7" cy="10" r="3.5" />
        <path d="M10.5 10H17M14.5 10v2.5M17 10v2" />
      </svg>
    );
  }
  if (kind === 'network') {
    return (
      <svg {...common} aria-hidden>
        <path d="M3 8a10 10 0 0 1 14 0M5.5 10.8a6.5 6.5 0 0 1 9 0M8 13.5a3 3 0 0 1 4 0" />
        <path d="M3 3l14 14" />
      </svg>
    );
  }
  if (kind === 'rate-limit') {
    return (
      <svg {...common} aria-hidden>
        <circle cx="10" cy="10.5" r="6.5" />
        <path d="M10 7v3.5l2.2 1.6M8 2.5h4" />
      </svg>
    );
  }
  return (
    <svg {...common} aria-hidden>
      <path d="M10 3 18 17H2z" />
      <path d="M10 8v4M10 14.6v.1" />
    </svg>
  );
}

export function ErrorCard({ message, onRetry, onFixKey, onOpenSettings }: ErrorCardProps) {
  const error = describeError(message);
  const [showDetails, setShowDetails] = useState(false);
  const hasDetails = error.raw !== error.detail;

  return (
    <div className={`error-card error-${error.kind}`} role="alert">
      <span className="error-glyph">
        <ErrorGlyph kind={error.kind} />
      </span>
      <div className="error-body">
        <strong>{error.title}</strong>
        <span className="error-detail">{error.detail}</span>
        {hasDetails && (
          <button className="link-button small" onClick={() => setShowDetails((value) => !value)}>
            {showDetails ? 'Hide details' : 'Show details'}
          </button>
        )}
        {showDetails && <pre className="error-raw">{error.raw}</pre>}
      </div>
      <div className="error-actions">
        {error.action === 'key' && <button className="pill-button primary" onClick={onFixKey}>Add API key</button>}
        {error.action === 'settings' && <button className="pill-button primary" onClick={onOpenSettings}>Open settings</button>}
        <button className="pill-button" onClick={onRetry}>Try again</button>
      </div>
    </div>
  );
}
