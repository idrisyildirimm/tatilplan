/** Page background: soft light drifting over sea and sky, with slow waves at the bottom. Pure CSS, still when the person asks for less motion. */
export function Backdrop() {
  return (
    <div aria-hidden className="backdrop pointer-events-none fixed inset-0 -z-1 overflow-hidden">
      <i className="bd-blob bd-1" /><i className="bd-blob bd-2" /><i className="bd-blob bd-3" /><i className="bd-blob bd-4" />
      <svg className="bd-wave bd-wave-1" viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 60 C 240 10 480 110 720 60 S 1200 10 1440 60 V120 H0 Z" /></svg>
      <svg className="bd-wave bd-wave-2" viewBox="0 0 1440 120" preserveAspectRatio="none"><path d="M0 70 C 240 120 480 20 720 70 S 1200 120 1440 70 V120 H0 Z" /></svg>
    </div>
  );
}
