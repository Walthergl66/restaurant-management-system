'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { errMsg } from '@/shared/lib/utils'
import { listarComandas, marcarComandaEnPreparacion, marcarComandaLista, reimprimirComanda } from './api'
import type { ComandaResponse } from './types'

export function useComandas(options?: { refetchInterval?: number | false; enabled?: boolean; refetchOnWindowFocus?: boolean }) {
  return useQuery<ComandaResponse[]>({
    queryKey: ['comandas'],
    queryFn: listarComandas,
    refetchInterval: options?.refetchInterval ?? 10_000,
    enabled: options?.enabled ?? true,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? false,
  })
}

export function useReimprimir() {
  return useMutation({
    mutationFn: reimprimirComanda,
    onSuccess: () => toast.success('Reimpresión enviada'),
    onError: (e: unknown) => toast.error(errMsg(e, 'Error')),
  })
}

function useInvalidarComandas() {
  const qc = useQueryClient()
  return () => { void qc.invalidateQueries({ queryKey: ['comandas'] }) }
}

export function useMarcarComandaEnPreparacion() {
  const invalidar = useInvalidarComandas()
  return useMutation({
    mutationFn: marcarComandaEnPreparacion,
    onSuccess: () => { toast.success('Comanda en preparación'); invalidar() },
    onError: (e: unknown) => { toast.error(errMsg(e, 'No se pudo iniciar la preparación')); invalidar() },
  })
}

export function useMarcarComandaLista() {
  const invalidar = useInvalidarComandas()
  return useMutation({
    mutationFn: marcarComandaLista,
    onSuccess: () => { toast.success('Comanda marcada como lista'); invalidar() },
    onError: (e: unknown) => { toast.error(errMsg(e, 'No se pudo marcar la comanda como lista')); invalidar() },
  })
}
