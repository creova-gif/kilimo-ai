// FurrowMark — canonical Rillstone Labs mark (see Paper file, component Ca1).
// Three horizontal rows (40/68/100%) inside a rounded tile; the bottom row
// carries the ochre accent. `inverse` flips the tile for dark surfaces.

export default function BrandMark({ inverse = false }: { inverse?: boolean }) {
  const tile = inverse ? 'var(--paper)' : 'var(--forest)';
  const bar = inverse ? 'var(--forest)' : 'var(--paper)';
  return (
    <svg
      className="brand-mark-svg"
      width="28"
      height="28"
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="0" y="0" width="28" height="28" rx="7" fill={tile} />
      {/* rows: 40% / 68% / 100% of the 18px inner field, centered */}
      <rect x="10.4" y="6.5" width="7.2" height="3" rx="1.5" fill={bar} />
      <rect x="7.9" y="12.5" width="12.2" height="3" rx="1.5" fill={bar} />
      <rect x="5" y="18.5" width="18" height="3" rx="1.5" fill="var(--ochre)" />
    </svg>
  );
}
