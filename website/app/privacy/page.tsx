import type { Metadata } from 'next';
import Link from 'next/link';
import Reveal from '@/components/Reveal';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'How Rillstone Labs collects, uses, stores, and shares personal data across RillField, FarmMantle, and CropStall.',
};

const sections = [
  {
    title: '1. Who we are',
    body: 'Rillstone Labs Ltd. ("Rillstone," "we," "our") operates RillField, FarmMantle, and CropStall. This policy explains how we handle personal information when you use our apps and services. By using them, you consent to the practices described here.',
  },
  {
    title: '2. Information we collect',
    body: 'Account & identity data (name, phone number, RillBadge ID); farm profile data (region, farm size, crops, livestock); location at region/district level (precise GPS only for map features, while in use); agricultural activity data (delivery records, scan images, task and contract records); voice audio for AgroNudge transcription only; financial data (wallet history, M-Pesa-linked number — never full M-Pesa credentials); and device/diagnostic data (device type, OS, app version, anonymized crash reports via Sentry).',
  },
  {
    title: '3. How we use it',
    body: 'To create and manage your account; provide AI agronomy advice, crop diagnosis, and market insights; deliver regional weather; process wallet and cooperative payments; send in-app notifications and (with consent) SMS alerts; improve models using anonymized, aggregated data; prevent fraud; and meet legal obligations.',
  },
  {
    title: '4. Legal basis',
    body: 'Contract performance (the services you signed up for), legitimate interests (improving the platform, fraud prevention, security), consent (SMS alerts, voice, camera — withdrawable anytime in Settings), and legal compliance.',
  },
  {
    title: '5. Third parties',
    body: 'OpenAI — crop images and chat messages for AI analysis (processed under OpenAI’s own policy; no identifiable personal data sent with images). Supabase — backend database and authentication. Africa’s Talking — SMS alerts. Safaricom Daraja / M-Pesa — mobile-money payments. OpenWeatherMap — weather forecasts. We do not sell your personal data.',
  },
  {
    title: '6. Permissions',
    body: 'Camera — crop photos for diagnosis (processed in real time; stored only if you save the result). Photo library — upload existing photos. Microphone — voice input for AgroNudge, transcribed by Whisper and not retained. Location — farm map and precise weather; region-level weather works without it. Revoke any permission in your device Settings.',
  },
  {
    title: '7. Data retention',
    body: 'Account data: while active plus 90 days after a deletion request. Scan images: not stored on our servers. Voice recordings: deleted after transcription. Farm activity logs: 3 years for yield history. Financial records: 7 years per financial regulations. Crash diagnostics: up to 90 days with our error-reporting provider.',
  },
  {
    title: '8. Your rights',
    body: 'You may request access, correction, deletion, portability (CSV/JSON export), object to certain processing, or withdraw consent — without affecting prior processing. Email privacy@rillstonelabs.com; we respond within 30 days.',
  },
  {
    title: '9. Security',
    body: 'TLS 1.3 in transit; cryptographically secure RillBadge identifiers; credentials in the device keychain; restricted production-database access; regular audits. We notify affected users within 72 hours of a qualifying breach.',
  },
  {
    title: '10. Children',
    body: 'Our services are not directed at children under 16. We do not knowingly collect minors’ data — contact us and we will delete any such account.',
  },
  {
    title: '11. International transfers',
    body: 'Data may be processed in the US and EU where our providers operate, under appropriate safeguards including Standard Contractual Clauses.',
  },
  {
    title: '12. AI disclaimer',
    body: 'AgroNudge diagnoses, forecasts, and advice are informational only and derived from AI models — they do not replace professional agronomic advice.',
  },
  {
    title: '13. Changes & contact',
    body: 'We may update this policy and will notify you of material changes in-app. Questions or complaints: privacy@rillstonelabs.com. Unsatisfied? You may lodge a complaint with the relevant data-protection authority in your jurisdiction.',
  },
];

export default function PrivacyPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <Reveal>
            <span className="eyebrow">Legal</span>
            <h1>Privacy Policy</h1>
            <p>
              Last updated May 25, 2026. Applies to RillField, FarmMantle, and
              CropStall — the apps and services operated by Rillstone Labs Ltd.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 48 }}>
        <div className="wrap" style={{ maxWidth: 760 }}>
          {sections.map((s) => (
            <Reveal key={s.title}>
              <div className="card" style={{ marginBottom: 16 }}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </Reveal>
          ))}
          <Reveal>
            <p className="price-footnote">
              Questions about your data? <Link href="/contact">Contact us</Link> or email{' '}
              <a href="mailto:privacy@rillstonelabs.com">privacy@rillstonelabs.com</a>.
            </p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
