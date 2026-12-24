import type { Metadata } from 'next';
import Link from 'next/link';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'Contact',
  description:
    'Reach the Rillstone Labs team — beta access for cooperatives, farmer groups, buyers, and press.',
};

const channels = [
  {
    title: 'Email the team',
    body: 'One inbox for everything — beta access, pricing, partnerships, and support.',
    cta: 'hello@rillstonelabs.com',
    href: 'mailto:hello@rillstonelabs.com',
  },
  {
    title: 'Cooperatives & farmer groups',
    body: 'Tell us your region, crops, and member count. We onboard a small number of beta partners at a time.',
    cta: 'Apply for FarmMantle beta',
    href: 'mailto:hello@rillstonelabs.com?subject=FarmMantle%20beta%20application',
  },
  {
    title: 'Buyers & lenders',
    body: 'Looking for verified lots or settlement terms? Tell us what you buy and where.',
    cta: 'List your requirements',
    href: 'mailto:hello@rillstonelabs.com?subject=CropStall%20buyer%20inquiry',
  },
];

export default function ContactPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">Contact</span>
            <h1>Talk to a human</h1>
            <p>
              No ticket maze, no sales funnel. Email us and a person on the
              Rillstone Labs team replies — usually within two working days.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 48 }}>
        <div className="wrap">
          <div className="grid-3">
            {channels.map((c) => (
              <Reveal key={c.title}>
                <div className="card" style={{ display: 'flex', height: '100%' }}>
                  <h3>{c.title}</h3>
                  <p>{c.body}</p>
                  <p className="card-link">
                    <a href={c.href}>{c.cta} →</a>
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <p className="price-footnote">
              <strong>Privacy &amp; data requests:</strong> use{' '}
              <a href="mailto:privacy@rillstonelabs.com">privacy@rillstonelabs.com</a>{' '}
              for account, deletion, or data-export requests — see our{' '}
              <Link href="/privacy">privacy policy</Link> for details.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="cta-band">
        <div className="wrap">
          <Reveal>
            <h2>Prefer to explore first?</h2>
            <p>Read how the platform works before you write.</p>
            <Link href="/about" className="btn btn-ghost">About &amp; trust →</Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
