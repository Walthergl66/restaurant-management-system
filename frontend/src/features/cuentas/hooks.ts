'use client'
import { useQuery, useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { queryClient } from '@/shared/api/queryClient'
import { errMsg } from '@/shared/lib/utils'
import { listarCuentas, cerrarCuenta, cobrarCuenta, listarMetodosPago } from './api'
import type { CobroPayload, CuentaResponse } from './types'

export function useCuentas() {
  return useQuery<CuentaResponse[]>({
    queryKey: ['cuentas'],
    queryFn: listarCuentas,
    refetchInterval: 20_000,
  })
}

export function useCerrarCuenta() {
  return useMutation({
    mutationFn: cerrarCuenta,
    onSuccess: () => {
      toast.success('Cuenta cerrada')
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
    },
    onError: (e: unknown) => toast.error(errMsg(e, 'Error')),
  })
}

/** Métodos de pago que el backend acepta hoy; mientras carga solo se ofrece el efectivo. */
export function useMetodosPago() {
  return useQuery<string[]>({
    queryKey: ['pagos', 'metodos'],
    queryFn: listarMetodosPago,
    staleTime: 5 * 60_000,
  })
}

export function useCobrar(opts: { onCobrado?: () => void } = {}) {
  return useMutation<void, unknown, { id: number; payload: CobroPayload }>({
    mutationFn: ({ id, payload }) => cobrarCuenta(id, payload),
    onSuccess: () => {
      toast.success('Pago registrado')
      queryClient.invalidateQueries({ queryKey: ['cuentas'] })
      queryClient.invalidateQueries({ queryKey: ['cajas'] })
      opts.onCobrado?.()
    },
    onError: (e: unknown) => toast.error(errMsg(e, 'Error')),
  })
}
