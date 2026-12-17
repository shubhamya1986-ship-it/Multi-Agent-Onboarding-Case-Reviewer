import { AGENT_LABEL, type AgentView } from '../lib';

export function AgentCard({ name, view }: { name: string; view: AgentView }) {
  return (
    <div className={`agent agent-${view.state}`}>
      <div className="agent-head">
        <strong>{AGENT_LABEL[name] ?? name}</strong>
        <span className="state">
          {view.state === 'pending' && 'waiting'}
          {view.state === 'running' && <><span className="spinner" /> running{view.attempts > 1 ? ` (attempt ${view.attempts})` : ''}</>}
          {view.state === 'succeeded' && `done${view.attempts > 1 ? ` after ${view.attempts} attempts` : ''}`}
          {view.state === 'failed' && `failed after ${view.attempts} attempt${view.attempts > 1 ? 's' : ''}`}
        </span>
      </div>

      {view.state === 'failed' && <p className="error-text">Agent unavailable: {view.error}. The run continues in degraded mode.</p>}

      {view.state === 'succeeded' && (
        <>
          <p>{view.output.summary}</p>
          <ul className="issues">
            {view.output.issues.map((i, idx) => (
              <li key={idx}>
                <span className={`pill sev-${i.severity}`}>{i.severity}</span>
                <span className="code">{i.code}</span> {i.message}
                {i.evidence && <span className="evidence"> — {i.evidence}</span>}
              </li>
            ))}
            {!view.output.issues.length && <li className="muted">No issues raised.</li>}
          </ul>
          <div className="muted small">confidence {(view.output.confidence * 100).toFixed(0)}%</div>
        </>
      )}
    </div>
  );
}
