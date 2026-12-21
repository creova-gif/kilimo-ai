import type { Metadata } from 'next';
import Link from 'next/link';
import { Users, Tractor, CheckCircle2, PackageCheck, Banknote, LayoutDashboard } from 'lucide-react';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'FarmMantle — Cooperative ERP',
  description:
    'The Teravyn Systems cooperative ERP: members, deliveries, payroll, EUDR lot traceability, and approval-gated mobile-money payouts.',
};

const capabilities = [
  { icon: Users, title: 'Member register', body: 'Every grower with an PlotBadge, phone, and consent status — synced across devices, exportable anytime.' },
  { icon: Tractor, title: 'Field intake', body: 'Clerks record deliveries fast — weight, grade, advances — with automatic exception flags over 200kg.' },
  { icon: CheckCircle2, title: 'Approval inbox', body: 'Payouts, advances, lot reviews, and member exceptions route to the right role. Nothing moves money silently.' },
  { icon: PackageCheck, title: 'EUDR lot traceability', body: 'Lots carry plot boundaries, member consent, child-labor attestation, and satellite-audit review — gaps are visible, not hidden.' },
  { icon: Banknote, title: 'Payout reconciliation', body: 'Batch requests → treasurer approval → provider dispatch → statement matching. Every step backed by a real record.' },
  { icon: LayoutDashboard, title: 'Command Center', body: 'Role-aware dashboards: clerks see intake, treasurers see money, admins see everything.' },
];

export default function FarmMantlePage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">For cooperatives · Custom pricing</span>
            <h1>FarmMantle — run the co-op like a company</h1>
            <p>
              Members, deliveries, payroll, EUDR traceability, and payouts —
              one system that works in the field and reconciles in the office.
            </p>
            <div className="hero-actions" style={{ marginTop: 36 }}>
              <Link href="/pricing" className="btn btn-primary">Talk to us about beta</Link>
              <Link href="/about" className="btn btn-ghost">Read our honesty policy →</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>Built for the people who run the co-op</h2>
            <p>Every screen is role-aware — staff see what their job requires, nothing more.</p>
          </Reveal>
          <div className="grid-3">
            {capabilities.map((c) => {
              const Icon = c.icon;
              return (
                <Reveal key={c.title}>
                  <div className="card">
                    <div className="card-icon"><Icon size={22} strokeWidth={1.75} /></div>
                    <h3>{c.title}</h3>
                    <p>{c.body}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>EUDR readiness, honestly labeled</h2>
            <p>
              EU deforestation regulation requires proof, not promises. FarmMantle
              tracks the evidence — plot boundaries, consent records,
              child-labor attestations — and refuses to mark a lot compliant
              until a human reviewer approves the assessment.
            </p>
          </Reveal>
          <div className="grid-3">
            <div className="card">
              <h3>Plot boundaries</h3>
              <p>Capture geolocated polygons at intake. Missing boundaries surface as compliance gaps — never silently filled in.</p>
            </div>
            <div className="card">
              <h3>Member consent</h3>
              <p>EUDR consent is recorded per member with timestamps and synced to the server record.</p>
            </div>
            <div className="card">
              <h3>Human review gate</h3>
              <p>Satellite audits produce indicative results. Only an approved review flips the verified flag.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="cta-band">
        <div className="wrap">
          <Reveal>
            <h2>See FarmMantle on your own data.</h2>
            <p>We're onboarding a small number of cooperatives for the beta.</p>
            <Link href="/pricing" className="btn btn-primary">Beta pricing &amp; terms</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
