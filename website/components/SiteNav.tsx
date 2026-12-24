'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import BrandMark from './BrandMark';

const links = [
  { href: '/#farmers', label: 'Farmers' },
  { href: '/farmmantle', label: 'Cooperatives' },
  { href: '/pricing', label: 'Lenders' },
  { href: '/#field-network', label: 'Field network' },
];

export default function SiteNav() {
  const pathname = usePathname();
  return (
    <nav className="nav">
      <div className="wrap nav-inner">
        <Link href="/" className="brand">
          <BrandMark />
          Rillstone Labs
        </Link>
        <div className="nav-links">
          {links.map((l) => (
            <Link
              key={l.label}
              href={l.href}
              className={pathname === l.href.split('#')[0] && l.href.includes('#') ? '' : pathname === l.href ? 'active' : ''}
            >
              {l.label}
            </Link>
          ))}
          <Link href="/contact" className="nav-cta">
            Get early access
          </Link>
        </div>
      </div>
    </nav>
  );
}
