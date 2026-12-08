'use client'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Filter } from 'lucide-react'

export type GrupoRol = { titulo: string; opciones: { valor: string; etiqueta: string }[] }

/** Filtro de rol con lista propia: grupos con título, opción activa marcada y cierre al hacer clic fuera. */
export default function FiltroRol({ valor, grupos, onChange }: { valor: string; grupos: GrupoRol[]; onChange: (valor: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const actual = grupos.flatMap(g => g.opciones).find(o => o.valor === valor)?.etiqueta ?? 'Todos los roles'

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAbierto(false) }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierto])

  function elegir(v: string) {
    onChange(v)
    setAbierto(false)
  }

  return (
    <div className="filtro-rol" ref={raiz} onKeyDown={e => { if (e.key === 'Escape') setAbierto(false) }}>
      <button type="button" className="filtro-rol-boton" aria-haspopup="listbox" aria-expanded={abierto} onClick={() => setAbierto(a => !a)}>
        <Filter size={15} aria-hidden="true" />
        <span>{actual}</span>
        <ChevronDown size={16} aria-hidden="true" className={abierto ? 'girada' : undefined} />
      </button>
      {abierto && (
        <div className="filtro-rol-lista" role="listbox" aria-label="Filtrar por rol">
          <button type="button" role="option" aria-selected={valor === 'TODOS'} className={valor === 'TODOS' ? 'activa' : undefined} onClick={() => elegir('TODOS')}>
            <span>Todos los roles</span>{valor === 'TODOS' && <Check size={15} aria-hidden="true" />}
          </button>
          {grupos.map(g => (
            <div key={g.titulo} role="group" aria-label={g.titulo}>
              <p className="filtro-rol-grupo">{g.titulo}</p>
              {g.opciones.map(o => (
                <button key={o.valor} type="button" role="option" aria-selected={valor === o.valor} className={valor === o.valor ? 'activa' : undefined} onClick={() => elegir(o.valor)}>
                  <span>{o.etiqueta}</span>{valor === o.valor && <Check size={15} aria-hidden="true" />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
