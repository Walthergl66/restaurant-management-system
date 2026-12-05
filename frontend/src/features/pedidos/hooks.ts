'use client'
import { useQuery } from '@tanstack/react-query'
import { listarPedidos, listarPedidosMonitor, obtenerPedido, obtenerPedidoApp } from './api'
import type { PedidoMonitor, PedidoResponse } from './types'

export function usePedidos() {
  return useQuery<PedidoResponse[]>({
    queryKey: ['pedidos', 'list'],
    queryFn: listarPedidos,
    refetchInterval: 15_000,
  })
}

export function usePedidosMonitor() {
  return useQuery<PedidoMonitor[]>({
    queryKey: ['pedidos', 'monitor'],
    queryFn: listarPedidosMonitor,
    refetchInterval: 15_000,
  })
}

export function usePedido(codigo?: string) {
  return useQuery<PedidoResponse>({
    queryKey: ['pedido', codigo],
    queryFn: () => obtenerPedido(codigo as string),
    enabled: !!codigo,
  })
}

export function usePedidoApp(codigo?: string) {
  return useQuery<PedidoMonitor>({
    queryKey: ['pedido-app', codigo],
    queryFn: () => obtenerPedidoApp(codigo as string),
    enabled: !!codigo,
  })
}
