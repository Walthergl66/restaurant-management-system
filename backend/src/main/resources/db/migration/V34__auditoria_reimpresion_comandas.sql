-- Auditoría de solicitudes de reimpresión de comandas.
CREATE TABLE auditoria.reimpresiones_comanda (
    id                  BIGSERIAL PRIMARY KEY,
    comanda_id          BIGINT NOT NULL REFERENCES operaciones.comandas(id),
    numero_comanda      INTEGER NOT NULL,
    pedido_codigo       VARCHAR(40) NOT NULL,
    solicitado_por      VARCHAR(100) NOT NULL,
    rol_solicitante     VARCHAR(100),
    motivo              VARCHAR(500),
    outbox_evento_id    BIGINT REFERENCES auditoria.outbox(id),
    estado_procesamiento VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE', -- PENDIENTE | ENVIADO | FALLIDO
    error               VARCHAR(500),
    procesada_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by          VARCHAR(50),
    updated_by          VARCHAR(50)
);

CREATE INDEX idx_reimpresiones_comanda_comanda_id ON auditoria.reimpresiones_comanda(comanda_id);
CREATE INDEX idx_reimpresiones_comanda_created_at ON auditoria.reimpresiones_comanda(created_at);
CREATE INDEX idx_reimpresiones_comanda_outbox ON auditoria.reimpresiones_comanda(outbox_evento_id);
