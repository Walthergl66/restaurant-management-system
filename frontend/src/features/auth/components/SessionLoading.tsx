'use client'

import styles from './SessionLoading.module.css'

/**
 * Overlay de carga de sesión: una hamburguesa que se arma capa por capa (de abajo hacia arriba), se asienta con un
 * pequeño rebote y humea, en bucle. Con `prefers-reduced-motion` queda armada y estática.
 */
export default function SessionLoading() {
  return (
    <div className={styles.screen}>
      <div className={styles.content} role="status" aria-live="polite" aria-label="Comprobando tu sesión">
        <svg className={styles.burger} viewBox="0 0 240 220" aria-hidden="true">
          <defs>
            <linearGradient id="sl-bun-top" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffcf6a" />
              <stop offset="0.55" stopColor="#f5a623" />
              <stop offset="1" stopColor="#d9831a" />
            </linearGradient>
            <linearGradient id="sl-bun-bottom" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f7bb52" />
              <stop offset="1" stopColor="#d47f1d" />
            </linearGradient>
            <linearGradient id="sl-patty" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8e4c2c" />
              <stop offset="1" stopColor="#4f2819" />
            </linearGradient>
            <linearGradient id="sl-cheese" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffd84d" />
              <stop offset="1" stopColor="#f2b51f" />
            </linearGradient>
            <linearGradient id="sl-lettuce" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9ed35a" />
              <stop offset="1" stopColor="#5f9a2c" />
            </linearGradient>
          </defs>

          <ellipse className={styles.shadow} cx="120" cy="200" rx="86" ry="8" />

          <g className={styles.stack}>
            <g className={`${styles.layer} ${styles.bottomBun}`}>
              <path d="M44 160 H196 Q202 160 200 167 Q194 192 168 192 H72 Q46 192 40 167 Q38 160 44 160 Z" fill="url(#sl-bun-bottom)" />
              <path d="M52 166 H188" stroke="#ffe3a3" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
            </g>

            <g className={`${styles.layer} ${styles.patty}`}>
              <rect x="36" y="138" width="168" height="25" rx="12.5" fill="url(#sl-patty)" />
              <path d="M50 144 H190" stroke="#c57a47" strokeOpacity="0.4" strokeWidth="2.5" strokeLinecap="round" />
              <g fill="#3b1d12" fillOpacity="0.55">
                <circle cx="62" cy="153" r="2" />
                <circle cx="88" cy="150" r="1.6" />
                <circle cx="112" cy="155" r="2" />
                <circle cx="140" cy="151" r="1.6" />
                <circle cx="164" cy="155" r="2" />
                <circle cx="184" cy="150" r="1.6" />
              </g>
            </g>

            <g className={`${styles.layer} ${styles.cheese}`}>
              <path
                className={styles.melt}
                d="M42 130 H198 L200 140 L186 140 L180 156 Q177 160 174 156 L168 140 L132 140 L124 162 Q120 167 116 162 L108 140 L74 140 L66 152 Q63 156 60 152 L54 140 L40 140 Z"
                fill="url(#sl-cheese)"
              />
            </g>

            <g className={`${styles.layer} ${styles.tomato}`}>
              <rect x="52" y="121" width="64" height="13" rx="6.5" fill="#e0452f" />
              <rect x="124" y="121" width="64" height="13" rx="6.5" fill="#d23a27" />
              <path d="M60 125 H104 M132 125 H176" stroke="#ff8a6b" strokeOpacity="0.6" strokeWidth="2" strokeLinecap="round" />
            </g>

            <g className={`${styles.layer} ${styles.lettuce}`}>
              <g transform="translate(0 -5)">
                <path
                  d="M32 116 Q40 106 50 116 Q60 106 70 117 Q80 106 90 117 Q100 106 110 117 Q120 106 130 117 Q140 106 150 117 Q160 106 170 117 Q180 106 190 116 Q200 106 208 116 Q206 128 196 125 Q186 132 176 125 Q166 132 156 125 Q146 132 136 125 Q126 132 116 125 Q106 132 96 125 Q86 132 76 125 Q66 132 56 125 Q46 132 40 125 Q30 126 32 116 Z"
                  fill="url(#sl-lettuce)"
                />
              </g>
            </g>

            <g className={`${styles.layer} ${styles.topBun}`}>
              <g transform="translate(0 -9)">
                <path d="M34 112 Q32 50 120 48 Q208 50 206 112 Q206 119 198 119 H42 Q34 119 34 112 Z" fill="url(#sl-bun-top)" />
                <path d="M62 74 Q84 58 116 57" stroke="#fff3cf" strokeOpacity="0.55" strokeWidth="6" strokeLinecap="round" fill="none" />
                <g fill="#fff4d6">
                  <ellipse cx="82" cy="80" rx="2.6" ry="5" transform="rotate(-30 82 80)" />
                  <ellipse cx="104" cy="68" rx="2.6" ry="5" transform="rotate(20 104 68)" />
                  <ellipse cx="128" cy="76" rx="2.6" ry="5" transform="rotate(-15 128 76)" />
                  <ellipse cx="150" cy="66" rx="2.6" ry="5" transform="rotate(35 150 66)" />
                  <ellipse cx="166" cy="86" rx="2.6" ry="5" transform="rotate(-25 166 86)" />
                  <ellipse cx="116" cy="94" rx="2.6" ry="5" transform="rotate(40 116 94)" />
                  <ellipse cx="72" cy="100" rx="2.6" ry="5" transform="rotate(10 72 100)" />
                  <ellipse cx="146" cy="100" rx="2.6" ry="5" transform="rotate(-40 146 100)" />
                </g>
              </g>
            </g>
          </g>

          <g className={styles.steamGroup} fill="none" stroke="#fff1d6" strokeWidth="4" strokeLinecap="round">
            <path className={`${styles.steam} ${styles.steamOne}`} d="M96 34 Q88 25 96 16 Q104 7 96 -2" />
            <path className={`${styles.steam} ${styles.steamTwo}`} d="M120 32 Q112 23 120 14 Q128 5 120 -4" />
            <path className={`${styles.steam} ${styles.steamThree}`} d="M144 34 Q136 25 144 16 Q152 7 144 -2" />
          </g>
        </svg>

        <p className={styles.message}>Preparando tu espacio<span className={styles.ellipsis}>…</span></p>
        <span className={styles.track} aria-hidden="true"><span /></span>
      </div>
    </div>
  )
}
