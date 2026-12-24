/** A stoppered jar with a sprig inside. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M11 4.500h10M12 4.500v4.200M20 4.500v4.200M12 8.700C8.500 10.200 7 12.700 7 16v8.500A3.500 3.500 0 0 0 10.500 28h11a3.500 3.500 0 0 0 3.500-3.500V16c0-3.300-1.500-5.800-5-7.300z" stroke="currentColor" strokeWidth="1.900" />
      <path d="M16 24.500v-9" stroke="var(--sage-deep)" strokeWidth="1.700" />
      <path d="M16 19.500c-3.500 0-4.700-2-4.700-4.200 3 0 4.700 1.500 4.700 4.200zM16 17.200c0-2.700 1.700-4.200 4.700-4.200 0 2.200-1.200 4.200-4.700 4.200z" fill="var(--sage-deep)" />
    </svg>
  );
}
