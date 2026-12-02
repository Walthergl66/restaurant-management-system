-- El agente de impresion busca la comanda por su numero (cada ~3 s por cada orden pendiente).
CREATE INDEX IF NOT EXISTS idx_comandas_numero ON operaciones.comandas (numero_comanda);
