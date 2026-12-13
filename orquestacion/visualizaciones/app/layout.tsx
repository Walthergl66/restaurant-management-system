import './globals.css'
import Actualizador from './actualizador'
export const metadata = { title: 'Orquestación · Estación Burger' }
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es"><body><Actualizador />{children}</body></html>
}
