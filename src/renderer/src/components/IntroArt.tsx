/** Cửa sổ xếp quạt trong hình: vị trí, góc nghiêng, sắc độ (1 đậm nhất, ở trước), cỡ. */
const WINDOWS = [
  { x: 120, y: 160, turn: -13, tone: 3, scale: 0.82 },
  { x: 520, y: 160, turn: 13, tone: 3, scale: 0.82 },
  { x: 214, y: 142, turn: -6, tone: 2, scale: 0.94 },
  { x: 426, y: 142, turn: 6, tone: 2, scale: 0.94 },
  { x: 320, y: 130, turn: 0, tone: 1, scale: 1.08 },
] as const

/** Ba dòng tin trong mỗi cửa sổ: cao độ, độ đậm của ảnh đại diện, độ dài hai dòng chữ. */
const ROWS = [
  { y: -22, fade: 0.9, title: 80, text: 142 },
  { y: 16, fade: 0.5, title: 62, text: 170 },
  { y: 54, fade: 0.3, title: 96, text: 120 },
] as const

/** Hình màn chào: nhiều cửa sổ tài khoản mở cùng lúc. Màu lấy theo theme (styles/app-frame.css). */
export function IntroArt() {
  return (
    <svg className="main-intro-art" viewBox="0 0 640 270" aria-hidden="true">
      <defs>
        <filter id="intro-shadow" x="-30%" y="-30%" width="160%" height="180%">
          <feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="black" floodOpacity="0.28" />
        </filter>
      </defs>
      {WINDOWS.map(({ x, y, turn, tone, scale }) => (
        <g
          key={x}
          className={`intro-art-${tone}`}
          transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}
        >
          <rect
            className="intro-art-window"
            x="-125"
            y="-80"
            width="250"
            height="160"
            rx="14"
            filter="url(#intro-shadow)"
          />
          <path
            className="intro-art-fill"
            d="M-125 -66a14 14 0 0 1 14-14h222a14 14 0 0 1 14 14v16h-250z"
          />
          <circle className="intro-art-dot" cx="-108" cy="-65" r="4" opacity="0.9" />
          <circle className="intro-art-dot" cx="-95" cy="-65" r="4" opacity="0.55" />
          <rect
            className="intro-art-dot"
            x="-78"
            y="-70"
            width="92"
            height="10"
            rx="5"
            opacity="0.35"
          />
          {ROWS.map((row) => (
            <g key={row.y}>
              <circle className="intro-art-fill" cx="-98" cy={row.y} r="13" opacity={row.fade} />
              <rect
                className="intro-art-line"
                x="-76"
                y={row.y - 9}
                width={row.title}
                height="8"
                rx="4"
                opacity="0.8"
              />
              <rect
                className="intro-art-line"
                x="-76"
                y={row.y + 5}
                width={row.text}
                height="7"
                rx="3.5"
                opacity="0.18"
              />
            </g>
          ))}
        </g>
      ))}
    </svg>
  )
}
