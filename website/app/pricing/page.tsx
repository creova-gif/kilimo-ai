import type { Metadata } from 'next';
import Link from 'next/link';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'Pricing & Beta',
  description:
    'Rillstone Labs pricing: RillField free for farmers, FarmMantle custom for cooperatives, CropStall marketplace at 5%. What beta means — and what we don\'t do.',
};

const tiers = [
  {
    name: 'RillField',
    amount: 'Free',
    suffix: 'forever',
    desc: 'The farmer app — deliveries, prices, AI advice, offline mode.',
    features: [
      'Unlimited delivery records',
      'Agro Ledger & price checks',
      'AgroNudge agronomy (Swahili + English)',
      'Offline-first sync',
      'RillBadge identity',
    ],
    cta: 'Get early access',
    featured: false,
  },
  {
    name: 'FarmMantle',
    amount: 'Custom',
    suffix: 'per cooperative',
    desc: 'The full cooperative ERP — members, payroll, EUDR, payouts.',
    features: [
      'Everything in RillField, for all members',
      'Field intake & exception flags',
      'Approval-gated payout workflow',
      'EUDR lot traceability',
      'Statement reconciliation',
      'Role-based dashboards',
    ],
    cta: 'Talk to us',
    featured: true,
    badge: 'BETA',
  },
  {
    name: 'CropStall',
    amount: '5%',
    suffix: 'per transaction',
    desc: 'The marketplace — buyers pay a flat commission.',
    features: [
      'List verified cooperative lots',
      'Escrow-style settlement tracking',
      'No listing fees',
      'Payouts via mobile money',
    ],
    cta: 'List your first lot',
    featured: false,
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">Pricing &amp; Beta</span>
            <h1>Simple pricing, honest beta terms</h1>
            <p>
              Farmers never pay. Cooperatives pay for the tools that run their
              business. Buyers pay a small marketplace commission.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 48 }}>
        <div className="wrap">
          <div className="price-grid">
            {tiers.map((t) => (
              <Reveal key={t.name}>
                <div className={`price-card ${t.featured ? 'featured' : ''}`}>
                  {t.badge && <span className="price-badge">{t.badge}</span>}
                  <div className="price-name">{t.name}</div>
                  <div className="price-amount">
                    {t.amount} <span>{t.suffix}</span>
                  </div>
                  <p className="price-desc">{t.desc}</p>
                  <ul>
                    {t.features.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                  <Link href="/contact" className={`btn ${t.featured ? 'btn-primary' : 'btn-ghost'}`}>
                    {t.cta}
                  </Link>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <p className="price-footnote">
              <strong>About mobile-money payouts:</strong> settlement speed and
              availability depend on the mobile-money provider in each market.
              Rillstone Labs routes payouts through PawaPay where supported; where a
              provider isn't configured, batches remain in a pending state until
              approved and dispatched — we never show money as sent when it isn't.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>What beta means</h2>
            <p>We'd rather under-promise and over-deliver.</p>
          </Reveal>
          <div className="grid-2">
            <div className="card">
              <h3>What you get</h3>
              <p>
                Working software — not a demo. Real data sync, real approvals,
                real reconciliation. Beta pricing locked for early cooperatives.
                Direct line to the team when something breaks.
              </p>
            </div>
            <div className="card">
              <h3>What we don't do</h3>
              <p>
                No fabricated metrics, no "live" badges without real data, no
                auto-approvals on payments or compliance. Sample data is always
                labeled MFANO. If something isn't built, the UI says so.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
