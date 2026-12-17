import type { ReviewDetailDto } from '@onboarding/shared';
import { AGENT_LABEL, fmtLabel } from '../lib';

const IMPACT_LABEL = { supports_approval: 'supports approval', supports_rejection: 'supports rejection', requires_review: 'needs review' } as const;

export function Outcome({ detail }: { detail: ReviewDetailDto }) {
  const { run, actions } = detail;
  const rec = run.rationale;
  if (!rec || !run.recommendation) return null;
  const action = actions[0];

  return (
    <div className={`outcome outcome-${run.recommendation}`}>
      <div className="outcome-head">
        <div>
          <div className="muted small">AI recommendation</div>
          <div className="decision">{run.recommendation === 'refer' ? 'REFER FOR MANUAL REVIEW' : run.recommendation.toUpperCase()}</div>
        </div>
        <div className="right">
          <div>confidence <strong>{((run.confidence ?? 0) * 100).toFixed(0)}%</strong></div>
          {run.degraded && <span className="pill sev-high">degraded: an agent failed</span>}
        </div>
      </div>
      <p>{rec.rationale}</p>
      <h4>Basis for the recommendation</h4>
      <ul className="factors">
        {rec.keyFactors.map((f, i) => (
          <li key={i}>
            <span className={`pill impact-${f.impact}`}>{IMPACT_LABEL[f.impact]}</span> {f.factor}
            <span className="muted small"> · {AGENT_LABEL[f.sourceAgent]}</span>
          </li>
        ))}
      </ul>
      {action && (
        <div className="action-line">
          <span className="muted small">Executable action (separate from the recommendation)</span><br />
          <strong>{fmtLabel(action.type)}</strong> — <span className={`pill act-${action.status}`}>{action.status}</span>
          {action.decidedBy && <span className="muted small"> by {action.decidedBy}</span>}
        </div>
      )}
    </div>
  );
}
