import type { ReviewDetailDto } from '@onboarding/shared';
import { AGENT_LABEL } from '../lib';

export function Timeline({ detail }: { detail: ReviewDetailDto }) {
  return (
    <div className="timeline-wrap">
      <div className="two-col">
        <div>
          <h4>Execution trace</h4>
          <table className="trace">
            <thead><tr><th>Agent</th><th>Attempt</th><th>Status</th><th>ms</th></tr></thead>
            <tbody>
              {detail.steps.map((s) => (
                <tr key={s.id} title={s.error ?? ''}>
                  <td>{AGENT_LABEL[s.agentName] ?? s.agentName}</td>
                  <td>{s.attempt}</td>
                  <td><span className={`pill step-${s.status}`}>{s.status}</span></td>
                  <td>{s.durationMs ?? '…'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4>Audit log (append-only)</h4>
          <ol className="audit">
            {detail.audit.map((a) => (
              <li key={a.id}>
                <span className="muted small">{new Date(a.createdAt).toLocaleTimeString()}</span>{' '}
                <strong>{a.eventType}</strong> <span className="muted">by {a.actor}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
