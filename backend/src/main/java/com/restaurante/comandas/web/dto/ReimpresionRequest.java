package com.restaurante.comandas.web.dto;

import jakarta.validation.constraints.Size;

public record ReimpresionRequest(@Size(max = 500) String motivo) {}
