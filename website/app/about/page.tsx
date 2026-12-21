import type { Metadata } from 'next';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'About & Trust',
  description:
    'Why Teravyn Systems exists, how we handle data, and the honesty policies that govern every feature.',
};

const values = [
  { title: 'Trust', body: 'A farmer\'s ledger is their livelihood. We treat every number as if it will be audited — because it will.' },
  { title: 'Compliance', body: 'EUDR is coming for East African coffee and cocoa. We built traceability that survives scrutiny, not checkbox exports.' },
  { title: 'Honesty', body: 'Sample data is labeled. Pending is pending. We would rather show a gap than fake a fill.' },
];

export default function AboutPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">About &amp; Trust</span>
            <h1>Technology that respects the people using it</h1>
            <p>
              Teravyn Systems started with a simple observation: farmers in East Africa
              feed the world, but the software built for them was designed for
              someone else.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="stats">
            <Reveal className="stat">
              <div className="num"><em>3</em></div>
              <div className="lbl">Products — farmer app, cooperative ERP, marketplace</div>
            </Reveal>
            <Reveal className="stat">
              <div className="num"><em>1</em></div>
              <div className="lbl">Shared backend, identity, and audit trail</div>
            </Reveal>
            <Reveal className="stat">
              <div className="num"><em>0</em></div>
              <div className="lbl">Fabricated "live" metrics or auto-approved payments</div>
            </Reveal>
            <Reveal className="stat">
              <div className="num"><em>∞</em></div>
              <div className="lbl">Your data — exportable anytime, no lock-in</div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>What we believe</h2>
          </Reveal>
          <div className="grid-3">
            {values.map((v) => (
              <Reveal key={v.title}>
                <div className="card">
                  <h3>{v.title}</h3>
                  <p>{v.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>Our data policy</h2>
            <p>The short version: your data is yours, and we prove it in the code.</p>
          </Reveal>
          <div className="grid-2">
            <div className="card">
              <h3>Ownership</h3>
              <p>
                Cooperatives own their member data, delivery records, and
                financial history. Export is always available — no retention
                hostage-taking.
              </p>
            </div>
            <div className="card">
              <h3>Labeling</h3>
              <p>
                Any demo or sample data is marked MFANO. Any feature awaiting
                backend activation is marked pending. We never blur the line
                between real and illustrative.
              </p>
            </div>
            <div className="card">
              <h3>Access control</h3>
              <p>
                Row-level security on every table. Roles see only what their job
                requires — clerks don't see board finances, field staff don't
                see other cooperatives.
              </p>
            </div>
            <div className="card">
              <h3>Payments</h3>
              <p>
                Mobile-money payouts require human approval before dispatch.
                Statement reconciliation matches real provider records — no
                fabricated settlement claims.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
