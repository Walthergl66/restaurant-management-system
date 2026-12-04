import type { CSSProperties, ReactNode } from 'react'

export default function CashierCard({
  children,
  style,
  className,
}: {
  children: ReactNode
  style?: CSSProperties
  className?: string
}) {
  return (
    <div
      className={className}
      style={{
        background: '#FFF9F0',
        border: '1px solid #DDCDB9',
        borderRadius: 18,
        boxShadow: '0 8px 24px rgba(25,23,21,.04)',
        ...style,
      }}
    >
      {children}
    </div>
  )
}
