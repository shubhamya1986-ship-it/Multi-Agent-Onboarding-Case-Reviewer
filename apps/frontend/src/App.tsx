import { useCallback, useEffect, useRef, useState } from 'react';
import type { AutonomyMode, Case, ReviewDetailDto, SpecialistAgentName } from '@onboarding/shared';
import { api } from './api';
import { AgentCard } from './components/AgentCard';
import { ApprovalPanel } from './components/ApprovalPanel';
import { CaseDetails } from './components/CaseDetails';
import { Outcome } from './components/Outcome';
import { Timeline } from './components/Timeline';
import { AGENT_ORDER, fmtLabel, viewAgent } from './lib';

const MODE_HELP: Record<AutonomyMode, string> = {
  human_approval_required: 'Every action waits for a human to approve it.',
  human_review_on_exception: 'Confident, clean outcomes execute automatically; refers, low confidence and agent failures go to a human.',
};

export function App() {
  const [cases, setCases] = useState<Case[]>([]);
  const [selected, setSelected] = useState<Case | null>(null);
  const [mode, setMode] = useState<AutonomyMode>('human_approval_required');
  const [simulate, setSimulate] = useState<SpecialistAgentName | ''>('');
  const [detail, setDetail] = useState<ReviewDetailDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const pollRef = useRef<number | null>(null);

  const stopPolling = () => { if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null; } };
  useEffect(() => stopPolling, []);

  useEffect(() => {
    api.listCases().then((cs) => { setCases(cs); setSelected(cs[0] ?? null); })
      .catch((e) => setError(`Cannot reach the backend (${e instanceof Error ? e.message : e}). Is it running on :4000?`));
  }, []);

  const poll = useCallback((runId: string) => {
    stopPolling();
    const tick = async () => {
      try {
        const d = await api.getReview(runId);
        setDetail(d);
        if (d.run.status !== 'running') stopPolling();
      } catch (e) { setError(e instanceof Error ? e.message : String(e)); stopPolling(); }
    };
    void tick();
    pollRef.current = window.setInterval(tick, 700);
  }, []);

  const run = async () => {
    if (!selected) return;
    setError(null); setStarting(true); setDetail(null);
    try {
      const { runId } = await api.startReview({ caseId: selected.id, autonomyMode: mode, simulateFailure: simulate || undefined });
      poll(runId);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setStarting(false); }
  };

  const select = (c: Case) => { stopPolling(); setSelected(c); setDetail(null); setError(null); };
  const running = detail?.run.status === 'running';

  return (
    <div className="layout">
      <header>
        <h1>Multi-Agent Onboarding Case Reviewer</h1>
        <span className="muted">Synthetic data only</span>
      </header>

      <aside>
        <h3>Cases</h3>
        {cases.map((c) => (
          <button key={c.id} className={`case-item ${selected?.id === c.id ? 'active' : ''}`} onClick={() => select(c)}>
            <strong>{c.reference}</strong>
            <span>{c.caseData.customer.fullName}</span>
            <span className="muted small">{fmtLabel(c.scenario)}</span>
          </button>
        ))}
      </aside>

      <main>
        {error && <div className="banner error">{error}</div>}
        {selected && (
          <>
            <div className="controls">
              <label>Autonomy mode
                <select value={mode} onChange={(e) => setMode(e.target.value as AutonomyMode)} disabled={running}>
                  <option value="human_approval_required">Human approval required</option>
                  <option value="human_review_on_exception">Human review only on exception</option>
                </select>
              </label>
              <label>Simulate agent failure
                <select value={simulate} onChange={(e) => setSimulate(e.target.value as SpecialistAgentName | '')} disabled={running}>
                  <option value="">None</option>
                  {AGENT_ORDER.map((a) => <option key={a} value={a}>{fmtLabel(a)}</option>)}
                </select>
              </label>
              <button className="btn primary run" onClick={run} disabled={starting || running}>
                {running ? 'Reviewing…' : 'Run review'}
              </button>
              <p className="muted small hint">{MODE_HELP[mode]}</p>
            </div>

            {detail ? (
              <>
                <h3>Agent findings <span className={`pill run-${detail.run.status}`}>{fmtLabel(detail.run.status)}</span></h3>
                <div className="agents">
                  {AGENT_ORDER.map((n) => <AgentCard key={n} name={n} view={viewAgent(detail.steps, n)} />)}
                </div>
                <Outcome detail={detail} />
                <ApprovalPanel detail={detail} onUpdated={setDetail} />
                <Timeline detail={detail} />
              </>
            ) : (
              <>
                <h3>{selected.reference} — case details</h3>
                <CaseDetails c={selected} />
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
