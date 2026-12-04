import type { ReactNode } from 'react'

export default function CashierPageHeader({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'end', flexWrap: 'wrap' }}>
      <div>
        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(38px, 4.4vw, 56px)',
            lineHeight: 0.95,
            color: '#191715',
            fontFamily: "'Brush Script MT','Segoe Script','Segoe Print',cursive",
            fontStyle: 'italic',
            fontWeight: 700,
          }}
        >
          {title}
        </h1>
        {subtitle && <p style={{ margin: '8px 0 0', color: '#66584B', fontSize: 15 }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}
