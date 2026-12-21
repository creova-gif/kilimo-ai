import Link from 'next/link';
import Reveal from '@/components/Reveal';

const products = [
  {
    icon: '🌾',
    title: 'Mkulima',
    body: 'The farmer app. Record deliveries, check prices, get AI agronomy advice — fully usable offline, syncing when signal returns.',
    href: '/mkulima',
    cta: 'For farmers',
  },
  {
    icon: '🏢',
    title: 'Ushirika',
    body: 'The cooperative ERP. Members, deliveries, payroll, EUDR-compliant lot traceability, and approval-gated mobile-money payouts.',
    href: '/ushirika',
    cta: 'For cooperatives',
  },
  {
    icon: '🛒',
    title: 'Soko',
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
              Farm smarter. <em>Grow further.</em>
            </h1>
            <p className="lede">
              Kilimo AI connects farmers, cooperatives, and exporters on one
              platform — offline-first field tools, EUDR-ready traceability,
              and settlements you can actually reconcile.
            </p>
            <div className="hero-actions">
              <Link href="/pricing" className="btn btn-primary">Join the beta</Link>
              <Link href="/mkulima" className="btn btn-ghost">Explore Mkulima →</Link>
            </div>
            <p className="hero-note">
              Mkulima is free for farmers. Ushirika is custom-priced for cooperatives.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>One platform, three products</h2>
            <p>Built for the whole value chain — from the farm gate to the export container.</p>
          </Reveal>
          <div className="grid-3">
            {products.map((p) => (
              <Reveal key={p.title}>
                <Link href={p.href} className="card" style={{ display: 'block', height: '100%' }}>
                  <div className="card-icon">{p.icon}</div>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                  <p style={{ marginTop: 16, fontSize: 13, fontWeight: 600, color: 'var(--primary-bright)' }}>{p.cta} →</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt">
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
            <h2>Ready when you are.</h2>
            <p>We're onboarding a small number of cooperatives and farmer groups for the beta.</p>
            <Link href="/pricing" className="btn btn-primary">See pricing &amp; beta terms</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
