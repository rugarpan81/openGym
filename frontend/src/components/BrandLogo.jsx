// The openGym WOD logo: the kettlebell with a clock of the app icon (android/app/src/wod/res), and the
// lockup (mark, then "open" plus "Gym" in brand green, plus "WOD"). Brand colours, not the accent:
// the accent is the user's, the logo is not. Never mirrored in RTL.

const VIEW = '33 24 42 56'
const Bell = ({ color }) => <g fill="none" strokeLinecap="round" strokeLinejoin="round">
  <path d="M43 49 40 38C38.5 31.5 42.5 28 47.5 28H60.5C65.5 28 69.5 31.5 68 38L65 49" stroke={color} strokeWidth="6.5" />
  <path d="M54 44C66 44 75 52.5 75 63C75 69.5 72 75 67.5 78.5C66.5 79.5 65.5 80 64 80H44C42.5 80 41.5 79.5 40.5 78.5C36 75 33 69.5 33 63C33 52.5 42 44 54 44Z" fill={color} />
  <path d="M54 53V63L61 67.5" stroke="#0c0e12" strokeWidth="4.5" />
</g>

/** The mark alone, `height` px high (width follows, 42:56). `color` only for a one-colour use. */
export function BrandMark({ height = 24, color = '#ffb020', className, style }) {
  return (
    <svg className={className} viewBox={VIEW} width={height * 42 / 56} height={height}
      aria-hidden="true" focusable="false" style={{ flex: 'none', ...style }}>
      <Bell color={color} />
    </svg>
  )
}

/**
 * The lockup at `size` px type. "open" and "WOD" follow the theme (index.css .brand-lockup).
 */
export default function BrandLogo({ size = 34, as: Tag = 'span', className = '', style }) {
  return (
    <Tag className={('brand-lockup ' + className).trim()} dir="ltr" style={{ fontSize: size, ...style }}>
      <svg className="brand-lockup-mark" viewBox={VIEW} aria-hidden="true" focusable="false" style={{ width: '.8em' }}>
        <Bell color="#ffb020" />
      </svg>
      <span className="brand-lockup-open">open</span><span className="brand-lockup-gym">Gym</span><span className="brand-lockup-open">&nbsp;WOD</span>
    </Tag>
  )
}
