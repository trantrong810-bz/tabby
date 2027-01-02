import { useSyncExternalStore } from 'react'
import { ICON_BG_COLORS } from '../icon-colors'
import { siteSprite } from '../video-site-sprite'
import { SITE_LOGOS } from '../video-site-logos'
import { TypeIcon } from './TypeIcon'

const colorOf = (id: string): string => {
  let sum = 0
  for (const char of id) sum = (sum * 31 + char.charCodeAt(0)) % 9973
  return ICON_BG_COLORS[sum % ICON_BG_COLORS.length]!.value
}

/**
 * Icon của trang video: logo vẽ sẵn cho trang nổi tiếng, ảnh gói trong app cho trang khác, không có thì ô chữ
 * cái. Luôn ẩn với trình đọc màn hình: tên trang phải đứng cạnh.
 */
export function VideoSiteIcon({
  id,
  name,
  size = 20,
}: {
  id: string
  name: string
  size?: number
}) {
  const sprite = useSyncExternalStore(siteSprite.subscribe, siteSprite.get)
  const box = { width: size, height: size }
  const logo = Object.hasOwn(SITE_LOGOS, id) ? SITE_LOGOS[id] : undefined
  if (logo)
    return (
      <span className="site-icon" style={{ ...box, background: logo.color }} aria-hidden="true">
        <svg viewBox="0 0 24 24" width={size * 0.64} height={size * 0.64} fill="#fff">
          <path d={logo.path} />
        </svg>
      </span>
    )
  const at = sprite?.index.get(id)
  if (sprite && at !== undefined)
    return (
      <span
        className="site-icon site-icon-image"
        style={{
          ...box,
          backgroundImage: `url("${sprite.url}")`,
          backgroundSize: `${sprite.columns * size}px auto`,
          backgroundPosition: `${-(at % sprite.columns) * size}px ${-Math.floor(at / sprite.columns) * size}px`,
        }}
        aria-hidden="true"
      />
    )
  return (
    <span className="site-icon" style={box} aria-hidden="true">
      <TypeIcon type={{ name, icon: null, autoIcon: null, iconBg: colorOf(id) }} size={size} />
    </span>
  )
}
