import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Link href="/" className="brand">
              <span className="brand-mark">T</span>
              Rillstone Labs
            </Link>
            <p>
              The operating system for agriculture — records, verification,
              and finance in one place. Nairobi, Kenya.
            </p>
          </div>
          <div>
            <h4>Product</h4>
            <Link href="/rillfield">RillField</Link>
            <Link href="/farmmantle">FarmMantle</Link>
            <Link href="/pricing">CropStall &amp; pricing</Link>
            <Link href="/about">RillBadge</Link>
          </div>
          <div>
            <h4>Company</h4>
            <Link href="/about">About</Link>
            <Link href="/about">Trust &amp; data</Link>
            <Link href="/about">Contact</Link>
          </div>
          <div>
            <h4>Legal</h4>
            <Link href="/about">Privacy</Link>
            <Link href="/about">Terms</Link>
            <Link href="/about">Data processing</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Rillstone Labs. Built for East African farms.</span>
          <span>Demo surfaces are always labelled.</span>
        </div>
      </div>
    </footer>
  );
}
