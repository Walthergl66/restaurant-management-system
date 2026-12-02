# Impresión de comandas

Documento de operación de la impresión de comandas. Por ahora cubre el formato del ticket que genera el agente local (`print-agent/`); el resto del flujo (cola, reintentos, instalación del agente) se documenta con cada tarea del plan de impresión.

## Cómo se ve el ticket

Impresora térmica POS58C3 de 58 mm: 32 columnas en tamaño normal (16 en doble tamaño), ESC/POS genérico, tabla de caracteres CP858 (`ESC t 19`). El ticket no lleva precios. El número de comanda va con ceros a 4 dígitos y la fecha como `dd/MM/yyyy HH:mm` en la zona horaria del equipo donde corre el agente. Un carácter que la tabla no puede representar se imprime como `?`.

Los extras salen cada uno en su línea con `+` y cada ingrediente removido con `- Sin ...`. El backend entrega varios extras (o ingredientes) de una línea como un solo texto separado por el carácter de control `U+001F`; el agente lo separa.

Ticket de cocina (salón):

```
|--------------------------------|
|            COCINA              |   <- doble tamaño, negrita
|             #0042              |   <- doble tamaño, negrita
| Mesa 5                         |
| Pedido P-100                   |
| 01/12/2026 18:30               |
| ------------------------------ |
| 2 x Hamburguesa Clásica        |   <- negrita
|   + Queso extra                |
|   + Tocino                     |
|   - Sin cebolla                |
|   Nota: bien cocida            |
| ------------------------------ |
|                                |   <- avance y corte (GS V 0)
```

Ticket de la app (el destino reemplaza a la mesa):

```
|            BARRA               |
|             #0043              |
| Domicilio                      |   <- o "Retirar"
| Pedido P-101                   |
| 01/12/2026 18:42               |
| ------------------------------ |
| 1 x Limonada                   |
```

Ticket de cancelación (aviso en doble alto bajo el número):

```
|            COCINA              |
|             #0042              |
|       *** CANCELADO ***        |   <- doble alto
| Mesa 5                         |
| ...                            |
```

Ticket de reimpresión (aviso bajo el número, el resto igual):

```
|            COCINA              |
|             #0042              |
|      *** REIMPRESION ***       |
| Mesa 5                         |
| ...                            |
```

Los nombres largos se parten sin cortar palabras y las líneas de continuación van sangradas; una palabra de más de 32 letras se corta en 32.

Orden sin detalle (la comanda ya no existe en el backend; llega sin tipo, canal ni líneas). Se imprime un ticket mínimo, sin mesa ni destino, y se corta:

```
|            COCINA              |
|             #0042              |
| Pedido P-100                   |
| 01/12/2026 18:30               |
| ------------------------------ |
| SIN DETALLE: la comanda ya no  |
| existe                         |
| ------------------------------ |
```
