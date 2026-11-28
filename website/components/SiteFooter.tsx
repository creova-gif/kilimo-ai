import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Link href="/" className="brand">
              <span className="brand-mark">K</span>
              Kilimo AI
            </Link>
            <p>
              Farm smarter. Grow further. Built for East African farmers,
              cooperatives, and exporters.
            </p>
          </div>
          <div>
            <h4>Products</h4>
            <Link href="/mkulima">Mkulima — Farmer app</Link>
            <Link href="/ushirika">Ushirika — Cooperative ERP</Link>
            <Link href="/pricing">Soko Marketplace</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link href="/about">About &amp; Trust</Link>
            <Link href="/pricing">Pricing &amp; Beta</Link>
          </div>
          <div>
            <h4>Honesty</h4>
            <Link href="/about">Our data policy</Link>
            <Link href="/about">MFANO demo labeling</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Kilimo AI</span>
          <span>Invite-only beta — features marked MFANO are sample data.</span>
        </div>
      </div>
    </footer>
  );
}
