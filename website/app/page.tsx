import Link from 'next/link';
import { Sprout, Building2, Store } from 'lucide-react';
import Reveal from '@/components/Reveal';

const flow = [
  {
    num: '01',
    title: 'Record',
    body: 'Farmers log deliveries, inputs, and costs in RillField — fully offline, syncing when signal returns.',
  },
  {
    num: '02',
    title: 'Verify',
    body: 'Cooperatives confirm lots and members through FarmMantle. Every record carries a verifiable RillBadge.',
  },
  {
    num: '03',
    title: 'Finance',
    body: 'Buyers and lenders settle through CropStall — escrowed mobile-money payouts with a reconciliation trail.',
  },
];

const products = [
  {
    icon: Sprout,
    title: 'RillField',
    body: 'The farmer app. Record deliveries, check prices, get AI agronomy advice — fully usable offline, syncing when signal returns.',
    href: '/rillfield',
    cta: 'For farmers',
  },
  {
    icon: Building2,
    title: 'FarmMantle',
    body: 'The cooperative ERP. Members, deliveries, payroll, EUDR-compliant lot traceability, and approval-gated mobile-money payouts.',
    href: '/farmmantle',
    cta: 'For cooperatives',
  },
  {
    icon: Store,
    title: 'CropStall',
    body: 'The marketplace. Verified lots and inputs listed by real cooperatives, settled through transparent mobile money.',
    href: '/pricing',
    cta: 'For buyers',
  },
];

const principles = [
  { title: 'Offline-first', body: 'Field work never waits for signal. Every action queues locally and syncs with conflict handling.' },
  { title: 'Honest by default', body: 'Sample data is labeled MFANO. Nothing shows "live" or "settled" without a real record behind it.' },
  { title: 'You own your data', body: 'Cooperatives export their records anytime. No lock-in, no hostage exports.' },
  { title: 'Human-gated compliance', body: 'EUDR and payment actions route through named approvals — software proposes, people decide.' },
];

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">Invite-only beta · East Africa</span>
            <h1>
              The operating system <em>for agriculture.</em>
            </h1>
            <p className="lede">
              Rillstone Labs records the harvest, verifies the lot, and settles the
              payment — one platform from farm gate to export container.
            </p>
            <div className="hero-actions">
              <Link href="/#farmers" className="btn btn-primary">Get the app</Link>
              <Link href="/farmmantle" className="btn btn-ghost">For cooperatives →</Link>
            </div>
            <p className="hero-note">
              RillField is free for farmers. FarmMantle is custom-priced for cooperatives.
            </p>
          </Reveal>
        </div>
      </section>

      <div className="wrap">
        <Reveal>
          <div className="flow" id="farmers">
            {flow.map((s) => (
              <div className="flow-step" key={s.num}>
                <span className="flow-num">{s.num}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </div>

      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>One platform, three products</h2>
            <p>Built for the whole value chain — from the farm gate to the export container.</p>
          </Reveal>
          <div className="grid-3">
            {products.map((p) => {
              const Icon = p.icon;
              return (
                <Reveal key={p.title}>
                  <Link href={p.href} className="card" style={{ display: 'flex', height: '100%' }}>
                    <div className="card-icon"><Icon size={22} strokeWidth={1.75} /></div>
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                    <p className="card-link">{p.cta} →</p>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-alt" id="field-network">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>How we earn your trust</h2>
            <p>Agtech lives and dies on data honesty. These aren't marketing claims — they're architectural rules.</p>
          </Reveal>
          <div className="grid-2">
            {principles.map((p) => (
              <Reveal key={p.title}>
                <div className="card">
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band">
        <div className="wrap">
          <Reveal>
            <h2>From field to finance.</h2>
            <p>We're onboarding a small number of cooperatives and farmer groups for the beta.</p>
            <Link href="/pricing" className="btn btn-accent">See pricing &amp; beta terms</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
