package com.restaurante.shared.web;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import javax.sql.DataSource;
import java.lang.reflect.Proxy;
import java.sql.SQLException;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("SaludController sin base de datos")
class SaludControllerTest {

    /** DataSource que falla como lo hace el pool cuando PostgreSQL está detenido. */
    private static DataSource baseCaida() {
        return (DataSource) Proxy.newProxyInstance(DataSource.class.getClassLoader(),
                new Class<?>[]{DataSource.class}, (proxy, metodo, args) -> {
                    throw new SQLException("Connection refused");
                });
    }

    @Test
    @DisplayName("ready responde 503 sin exponer el error, health sigue en 200")
    void readyFallaConBaseCaida() {
        SaludController controller = new SaludController(baseCaida(), "api-test", 500);

        var ready = controller.ready();
        assertThat(ready.getStatusCode().value()).isEqualTo(503);
        assertThat(ready.getBody()).containsEntry("status", "NOT_READY")
                .containsEntry("checks", Map.of("database", "DOWN"))
                .containsEntry("instance_id", "api-test");
        assertThat(ready.getBody().toString()).doesNotContain("refused");

        assertThat(controller.health()).containsEntry("status", "UP");
    }
}
