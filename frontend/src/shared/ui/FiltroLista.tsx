'use client'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Filter } from 'lucide-react'

export type GrupoFiltro = { titulo: string; opciones: { valor: string; etiqueta: string }[] }

/** Filtro con lista propia: grupos con título, opción activa marcada y cierre al hacer clic fuera. */
export default function FiltroLista({ valor, grupos, onChange, etiquetaTodos, ariaLabel }: {
  valor: string; grupos: GrupoFiltro[]; onChange: (valor: string) => void; etiquetaTodos: string; ariaLabel: string
}) {
  const [abierto, setAbierto] = useState(false)
  const [alIzquierda, setAlIzquierda] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const actual = grupos.flatMap(g => g.opciones).find(o => o.valor === valor)?.etiqueta ?? etiquetaTodos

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
      <button type="button" className="filtro-rol-boton" aria-haspopup="listbox" aria-expanded={abierto} onClick={() => {
        // Si la lista (280 px) alineada a la derecha se saldría por la izquierda del área visible, se alinea a la izquierda del botón.
        const caja = raiz.current?.getBoundingClientRect()
        const limite = raiz.current?.closest('.dashboard-main')?.getBoundingClientRect().left ?? 0
        if (caja) setAlIzquierda(caja.right - 280 < limite + 8)
        setAbierto(a => !a)
      }}>
        <Filter size={15} aria-hidden="true" />
        <span>{actual}</span>
        <ChevronDown size={16} aria-hidden="true" className={abierto ? 'girada' : undefined} />
      </button>
      {abierto && (
        <div className={`filtro-rol-lista${alIzquierda ? ' izquierda' : ''}`} role="listbox" aria-label={ariaLabel}>
          <button type="button" role="option" aria-selected={valor === 'TODOS'} className={valor === 'TODOS' ? 'activa' : undefined} onClick={() => elegir('TODOS')}>
            <span>{etiquetaTodos}</span>{valor === 'TODOS' && <Check size={15} aria-hidden="true" />}
          </button>
          {grupos.map(g => (
            <div key={g.titulo || 'sin-titulo'} role="group" aria-label={g.titulo || undefined}>
              {g.titulo && <p className="filtro-rol-grupo">{g.titulo}</p>}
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
