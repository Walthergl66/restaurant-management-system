'use client'
import { useMutation, useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { queryClient } from '@/shared/api/queryClient'
import { errMsg } from '@/shared/lib/utils'
import { cobrarPedido, listarPorCobrar, listarRendiciones, recibirRendicion } from './api'
import type { CobrarPayload, CobroRegistrado, EfectivoPorRendir, PedidoPorCobrar, RecibirPayload } from './types'

const REFRESH = 15_000

function invalidar() {
  queryClient.invalidateQueries({ queryKey: ['cobros'] })
  queryClient.invalidateQueries({ queryKey: ['cajas'] })
}

export function usePorCobrar(habilitado: boolean) {
  return useQuery<PedidoPorCobrar[]>({
    queryKey: ['cobros', 'por-cobrar'],
    queryFn: listarPorCobrar,
    refetchInterval: REFRESH,
    enabled: habilitado,
  })
}

export function useRendiciones(habilitado: boolean) {
  return useQuery<EfectivoPorRendir[]>({
    queryKey: ['cobros', 'rendiciones'],
    queryFn: listarRendiciones,
    refetchInterval: REFRESH,
    enabled: habilitado,
  })
}

export function useCobrarPedido(opts: { onCobrado?: () => void } = {}) {
  return useMutation<CobroRegistrado, unknown, { codigo: string; payload: CobrarPayload }>({
    mutationFn: ({ codigo, payload }) => cobrarPedido(codigo, payload),
    onSuccess: () => {
      toast.success('Pedido cobrado')
      invalidar()
      opts.onCobrado?.()
    },
    onError: (e: unknown) => toast.error(errMsg(e, 'No se pudo cobrar el pedido')),
  })
}

export function useRecibirRendicion(opts: { onRecibido?: () => void } = {}) {
  return useMutation<CobroRegistrado, unknown, { cobroId: number; payload: RecibirPayload }>({
    mutationFn: ({ cobroId, payload }) => recibirRendicion(cobroId, payload),
    onSuccess: () => {
      toast.success('Efectivo recibido y registrado en caja')
      invalidar()
      opts.onRecibido?.()
    },
    onError: (e: unknown) => toast.error(errMsg(e, 'No se pudo recibir el efectivo')),
  })
}
