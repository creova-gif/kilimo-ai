import type { Metadata } from 'next';
import Link from 'next/link';
import { Package, Wallet, Bot, WifiOff, IdCard, Banknote } from 'lucide-react';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'RillField — Farmer App',
  description:
    'The Rillstone Labs farmer app: deliveries, prices, AI agronomy advice, and AgroNudge inputs — offline-first with M-Pesa settlements.',
};

const features = [
  { icon: Package, title: 'Delivery recording', body: 'Log coffee, tea, or dairy deliveries at the collection point — weight, grade, and price captured on the spot.' },
  { icon: Wallet, title: 'Agro Ledger', body: 'Every shilling in and out, per farmer. Export your own records anytime — your data is yours.' },
  { icon: Bot, title: 'AgroNudge', body: 'Ask agronomy questions in Swahili or English. Answers come from a curated knowledge base with sources shown.' },
  { icon: WifiOff, title: 'True offline mode', body: 'No signal? Keep working. Everything queues on-device and syncs when you reconnect — conflicts resolved honestly.' },
  { icon: IdCard, title: 'RillBadge', body: 'A farmer identity built on delivery history — distinct from KYC, designed to unlock credit and inputs over time.' },
  { icon: Banknote, title: 'M-Pesa settlements', body: 'Payments arrive via mobile money with a receipt trail you can reconcile against your ledger.' },
];

export default function RillFieldPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">For farmers · Free</span>
            <h1>RillField — your farm, in your pocket</h1>
            <p>
              Record deliveries, check what your crop is worth, and get
              agronomy answers — even without signal. Free for farmers,
              always.
            </p>
            <div className="hero-actions" style={{ marginTop: 36 }}>
              <Link href="/pricing" className="btn btn-primary">Get early access</Link>
              <Link href="/farmmantle" className="btn btn-ghost">See FarmMantle ERP →</Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <Reveal className="section-head">
            <h2>Everything a farmer needs</h2>
            <p>Designed for feature phones upgraded to smartphones, patchy signal, and real prices.</p>
          </Reveal>
          <div className="grid-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <Reveal key={f.title}>
                  <div className="card">
                    <div className="card-icon"><Icon size={22} strokeWidth={1.75} /></div>
                    <h3>{f.title}</h3>
                    <p>{f.body}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-alt">
        <div className="wrap">
          <div className="split">
            <Reveal>
              <h2>Offline isn't a fallback. It's the foundation.</h2>
              <p>
                Most farm software assumes connectivity that doesn't exist at
                the collection point. RillField assumes the opposite: the app
                works fully offline and treats sync as a background concern.
              </p>
              <p>
                Every record carries a sync state you can see — queued, synced,
                or failed — so you always know what the cooperative has actually
                received.
              </p>
              <Link href="/pricing" className="btn btn-primary">Join the beta</Link>
            </Reveal>
            <Reveal>
              <div className="phone">
                <div className="phone-screen">
                  <div className="phone-notch" />
                  <div className="phone-row">
                    <span>RillField</span>
                    <span style={{ fontSize: 11, color: 'var(--warning)' }}>● Queued</span>
                  </div>
                  <div className="phone-card">
                    <div className="label">Today's deliveries</div>
                    <div className="value">14</div>
                    <div className="sub">3 awaiting sync</div>
                  </div>
                  <div className="phone-card">
                    <div className="label">Coffee · AA · 60kg</div>
                    <div className="value">KES 38,400</div>
                    <div className="sub">Priced at Nyeri auction</div>
                  </div>
                  <div className="phone-card">
                    <div className="label">AgroNudge</div>
                    <div className="value" style={{ fontFamily: 'var(--sans)', fontSize: 15, fontWeight: 500 }}>
                      "Coffee berry borer? Prune shade trees…"
                    </div>
                    <div className="sub">Answer sourced from knowledge base</div>
                  </div>
                  <div className="phone-card">
                    <div className="label">Agro Ledger · October</div>
                    <div className="value">KES 96,200</div>
                    <div className="sub">In: deliveries · Out: inputs</div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
