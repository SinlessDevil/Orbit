// Orbit brand mark: a nucleus with two crossing orbits and a satellite.
// Decorative; colors come from `currentColor` and CSS.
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
        rx="13"
        ry="6.2"
        stroke="currentColor"
        strokeWidth="1.8"
        transform="rotate(35 16 16)"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="13"
        ry="6.2"
        stroke="currentColor"
        strokeWidth="1.8"
        transform="rotate(-35 16 16)"
      />
      <circle cx="16" cy="16" r="3.4" fill="currentColor" />
      <circle cx="25.6" cy="7.4" r="2.1" fill="currentColor" />
    </svg>
  );
}
