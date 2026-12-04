import Providers from '@/shared/layout/Providers'
import { AuthGuard } from '@/features/auth'

export default function CocinaLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <AuthGuard>{children}</AuthGuard>
    </Providers>
  )
}
