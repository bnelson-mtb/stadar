import { View } from 'react-native'
import Svg, { Circle, Line, Rect } from 'react-native-svg'
import Blip from './Blip.jsx'

const RADAR = '#2ed3f2'

// The Stadar mark, as on the web (client/src/components/RadarLogo.jsx): a
// stadium-shaped oval with a radar arm and a pulsing signal blip. `size` is
// the height; the cropped viewBox makes the mark ~1.4× as wide.
const VIEW = { x: 14, y: 39, w: 172, h: 122 }

export default function RadarLogo({ size = 22 }) {
  const unit = size / VIEW.h
  const width = VIEW.w * unit
  const blip = 30 * unit

  return (
    <View
      style={{ width, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={width} height={size} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}>
        <Rect x="20" y="45" width="160" height="110" rx="55" stroke={RADAR} strokeWidth="12" fill="none" />
        <Line x1="100" y1="100" x2="148" y2="70" stroke={RADAR} strokeWidth="10" strokeLinecap="round" />
        <Circle cx="100" cy="100" r="7" fill={RADAR} />
      </Svg>
      <Blip
        color="#7ae6fb"
        size={blip}
        style={{ position: 'absolute', left: (148 - VIEW.x) * unit - blip / 2, top: (70 - VIEW.y) * unit - blip / 2 }}
      />
    </View>
  )
}
