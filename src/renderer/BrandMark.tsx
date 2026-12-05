// Orbit brand mark: a nucleus with two thin orbits crossing at +-40 degrees and
// a satellite on the rising orbit a little before its end (proportions of the
// brand tile in docs/design/orbit/01-style-guide.png, which is also the app
// icon: scripts/make-icon.py). Decorative; colors come from `currentColor` and
// CSS.
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="brand-orbit"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        cx="16"
        cy="16"
        rx="14.4"
        ry="6.9"
        stroke="currentColor"
        strokeWidth="1.15"
        transform="rotate(40 16 16)"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="14.4"
        ry="6.9"
        stroke="currentColor"
        strokeWidth="1.15"
        transform="rotate(-40 16 16)"
      />
      <circle cx="16" cy="16" r="3" fill="currentColor" />
      <circle cx="26.3" cy="6.1" r="1.85" fill="currentColor" />
    </svg>
  );
}
