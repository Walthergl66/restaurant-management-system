import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const size = { width: 128, height: 128 }
export const contentType = 'image/png'

export default async function Icon() {
  const logo = await readFile(join(process.cwd(), 'public/estacion-burger-identidad.png'))
  // La imagen aprobada es cuadrada y ya incluye el fondo oscuro de la marca.
  const imageSize = size.width

  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        background: 'transparent',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renderiza HTML, no componentes next/image */}
      <img
        src={`data:image/png;base64,${logo.toString('base64')}`}
        width={imageSize}
        height={imageSize}
        alt=""
        style={{ flexShrink: 0 }}
      />
    </div>,
    size,
  )
}
