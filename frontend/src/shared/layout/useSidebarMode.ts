'use client'
import { useCallback, useSyncExternalStore } from 'react'

/**
 * Preferencia de la barra lateral en escritorio, guardada por navegador:
 * - `fijada`: siempre abierta; el contenido se ajusta a su ancho.
 * - `automatica`: riel de iconos que se abre sobre el contenido al pasar el cursor.
 */
export type SidebarMode = 'fijada' | 'automatica'

const STORAGE_KEY = 'estacion-burger:sidebar-mode'
const DEFAULT_MODE: SidebarMode = 'automatica'
const listeners = new Set<() => void>()

function read(): SidebarMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'fijada' ? 'fijada' : DEFAULT_MODE
  } catch {
    return DEFAULT_MODE
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Mantiene sincronizadas las pestañas abiertas del mismo navegador.
  const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY) listener() }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSidebarMode() {
  const mode = useSyncExternalStore(subscribe, read, () => DEFAULT_MODE)
  const setMode = useCallback((next: SidebarMode) => {
    try { localStorage.setItem(STORAGE_KEY, next) } catch { /* Sin almacenamiento la preferencia no persiste. */ }
    listeners.forEach(listener => listener())
  }, [])
  return [mode, setMode] as const
}
