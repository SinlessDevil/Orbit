// Orbit brand mark: a nucleus with two crossing orbits and a satellite at
// the end of the rising orbit (proportions of docs/design/orbit/02-welcome.png).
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
        rx="14.4"
        ry="5.4"
        stroke="currentColor"
        strokeWidth="1.35"
        transform="rotate(35 16 16)"
      />
      <ellipse
        cx="16"
        cy="16"
        rx="14.4"
        ry="5.4"
        stroke="currentColor"
        strokeWidth="1.35"
        transform="rotate(-35 16 16)"
      />
      <circle cx="16" cy="16" r="2.7" fill="currentColor" />
      <circle cx="27.6" cy="7.9" r="1.7" fill="currentColor" />
    </svg>
  );
}
