ALTER TABLE seguridad.usuarios
    ADD COLUMN verificacion_envios INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN verificacion_ultimo_envio TIMESTAMPTZ,
    ADD COLUMN verificacion_bloqueado_hasta TIMESTAMPTZ,
    ADD COLUMN recuperacion_envios INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN recuperacion_ultimo_envio TIMESTAMPTZ,
    ADD COLUMN recuperacion_bloqueado_hasta TIMESTAMPTZ;
