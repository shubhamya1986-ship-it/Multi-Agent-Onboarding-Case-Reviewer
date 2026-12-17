import { useState } from 'react';
import type { ReviewDetailDto } from '@onboarding/shared';
import { api } from '../api';
import { fmtLabel } from '../lib';

export function ApprovalPanel({ detail, onUpdated }: { detail: ReviewDetailDto; onUpdated: (d: ReviewDetailDto) => void }) {
  const [reviewer, setReviewer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const action = detail.actions.find((a) => a.status === 'proposed');
  if (detail.run.status !== 'awaiting_approval' || !action) return null;

  const decide = async (approve: boolean) => {
    setBusy(true); setError(null);
    try {
      onUpdated(await api.decide(detail.run.id, action.id, { approve, reviewer: reviewer.trim(), note: note.trim() || undefined }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };

  return (
    <div className="approval">
      <h3>Human decision required</h3>
      <p>
        Approving will execute <strong>{fmtLabel(action.type)}</strong>. Declining leaves the case unactioned.
        {detail.run.autonomyMode === 'human_review_on_exception' && ' This case was routed to you as an exception.'}
      </p>
      <div className="form-row">
        <input placeholder="Your name / reviewer id (required)" value={reviewer} onChange={(e) => setReviewer(e.target.value)} />
        <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="form-row">
        <button className="btn primary" disabled={busy || !reviewer.trim()} onClick={() => decide(true)}>Approve action</button>
        <button className="btn" disabled={busy || !reviewer.trim()} onClick={() => decide(false)}>Decline</button>
      </div>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
