import type { Case } from '@onboarding/shared';
import { fmtLabel } from '../lib';

const Row = ({ k, v }: { k: string; v: unknown }) => (
  <div className="kv">
    <span className="k">{fmtLabel(k)}</span>
    {v === null || v === undefined || v === ''
      ? <span className="v missing">not provided</span>
      : <span className="v">{String(v)}</span>}
  </div>
);

const Section = ({ title, data }: { title: string; data: Record<string, unknown> }) => (
  <section className="card-section">
    <h4>{title}</h4>
    {Object.entries(data).map(([k, v]) => <Row key={k} k={k} v={v} />)}
  </section>
);

export function CaseDetails({ c }: { c: Case }) {
  const d = c.caseData;
  return (
    <div className="case-details">
      <Section title="Customer profile" data={d.customer} />
      <Section title="Identity" data={d.identity} />
      <Section title="Address" data={d.address} />
      <Section title="Employment" data={d.employment} />
      <section className="card-section">
        <h4>Supporting documents</h4>
        {d.documents.map((doc) => (
          <div className="kv" key={doc.type}>
            <span className="k">{fmtLabel(doc.type)}</span>
            <span className={`pill doc-${doc.status}`}>{doc.status}</span>
          </div>
        ))}
      </section>
      <section className="card-section">
        <h4>Screening indicators</h4>
        {(['sanctionsHit', 'pepMatch', 'adverseMedia', 'highRiskJurisdiction'] as const).map((k) => (
          <div className="kv" key={k}>
            <span className="k">{fmtLabel(k.replace(/([A-Z])/g, ' $1').toLowerCase())}</span>
            <span className={`pill ${d.riskIndicators[k] ? 'sev-critical' : 'sev-info'}`}>{d.riskIndicators[k] ? 'yes' : 'no'}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
