// The Stadar mark: a stadium-shaped oval with a radar arm and a signal blip.
// This is the design's small-size version (inner ovals dropped, heavier
// strokes) for header use; the full mark and icons come from
// scripts/brand/generate.mjs. The viewBox is cropped to the oval, so the
// mark is ~1.4× as wide as it is tall. The blip pulses (reduced-motion safe).
function RadarLogo({ className = 'h-[22px] w-[31px]' }) {
  return (
    <svg viewBox="14 39 172 122" className={className} aria-hidden="true" fill="none">
      <rect x="20" y="45" width="160" height="110" rx="55" className="stroke-radar-400" strokeWidth="12" />
      <line x1="100" y1="100" x2="148" y2="70" className="stroke-radar-400" strokeWidth="10" strokeLinecap="round" />
      <circle cx="100" cy="100" r="7" className="fill-radar-400" />
      <circle cx="148" cy="70" r="15" className="fill-radar-300 radar-blip" />
    </svg>
  )
}

export default RadarLogo
