'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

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
          <span className="brand-mark">T</span>
          Teravyn Systems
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
          <Link href="/pricing" className="lang-toggle" aria-label="Language: English / Kiswahili">
            EN / SW
          </Link>
          <Link href="/pricing" className="nav-cta">
            Get the app
          </Link>
        </div>
      </div>
    </nav>
  );
}
