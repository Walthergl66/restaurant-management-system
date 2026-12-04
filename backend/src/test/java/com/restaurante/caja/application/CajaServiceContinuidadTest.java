package com.restaurante.caja.application;

import com.restaurante.caja.domain.Caja;
import com.restaurante.caja.domain.EstadoCaja;
import com.restaurante.caja.domain.MovimientoCaja;
import com.restaurante.caja.infrastructure.ArqueoCajaRepository;
import com.restaurante.caja.infrastructure.CajaRepository;
import com.restaurante.caja.infrastructure.MovimientoCajaRepository;
import com.restaurante.caja.web.dto.CajaResponse;
import com.restaurante.caja.web.dto.FondoSugeridoResponse;
import com.restaurante.configuracion.Parametros;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CajaServiceContinuidadTest {

    @Mock CajaRepository cajaRepository;
    @Mock MovimientoCajaRepository movimientoRepository;
    @Mock ArqueoCajaRepository arqueoRepository;
    @Mock Parametros parametros;

    CajaService service;

    @BeforeEach
    void setUp() {
        service = new CajaService(cajaRepository, movimientoRepository, arqueoRepository, parametros);
    }

    @Test
    void fondoSugeridoUsaPredeterminadoCuandoNoHayTurnoAnterior() {
        when(parametros.obtener("caja.fondo_predeterminado")).thenReturn(Optional.of("20.00"));
        when(parametros.obtener("caja.arrastre_automatico")).thenReturn(Optional.of("true"));
        when(parametros.obtener("caja.permitir_ajuste_apertura")).thenReturn(Optional.of("true"));
        when(cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA)).thenReturn(Optional.empty());

        FondoSugeridoResponse r = service.fondoSugerido();

        assertEquals(new BigDecimal("20.00"), r.montoSugerido());
        assertEquals("PREDETERMINADO", r.origen());
        assertNull(r.turnoAnteriorId());
    }

    @Test
    void fondoSugeridoUsaFondoRestanteDelTurnoAnterior() {
        Caja anterior = new Caja(Money.of("20.00"), "cajero");
        anterior.cerrar(Money.of("115.00"), Money.of("115.00"), "cajero", Money.of("95.00"), Money.of("20.00"));
        setId(anterior, 7L);
        when(parametros.obtener("caja.fondo_predeterminado")).thenReturn(Optional.of("20.00"));
        when(parametros.obtener("caja.arrastre_automatico")).thenReturn(Optional.of("true"));
        when(parametros.obtener("caja.permitir_ajuste_apertura")).thenReturn(Optional.of("true"));
        when(cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA)).thenReturn(Optional.of(anterior));

        FondoSugeridoResponse r = service.fondoSugerido();

        assertEquals(new BigDecimal("20.00"), r.montoSugerido());
        assertEquals("TURNO_ANTERIOR", r.origen());
        assertEquals(7L, r.turnoAnteriorId());
    }

    @Test
    void fondoRestanteCeroEsValidoYNoUsaPredeterminado() {
        Caja anterior = new Caja(Money.of("20.00"), "cajero");
        anterior.cerrar(Money.of("0.00"), Money.of("20.00"), "cajero", Money.of("0.00"), Money.of("0.00"));
        setId(anterior, 3L);
        when(parametros.obtener("caja.fondo_predeterminado")).thenReturn(Optional.of("20.00"));
        when(parametros.obtener("caja.arrastre_automatico")).thenReturn(Optional.of("true"));
        when(parametros.obtener("caja.permitir_ajuste_apertura")).thenReturn(Optional.of("true"));
        when(cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA)).thenReturn(Optional.of(anterior));

        FondoSugeridoResponse r = service.fondoSugerido();

        assertEquals(new BigDecimal("0.00"), r.montoSugerido());
        assertEquals("TURNO_ANTERIOR", r.origen());
    }

    @Test
    void aperturaConAjusteRequiereMotivo() {
        when(cajaRepository.findByEstado(EstadoCaja.ABIERTA)).thenReturn(Optional.empty());
        when(parametros.obtener("caja.fondo_predeterminado")).thenReturn(Optional.of("20.00"));
        when(parametros.obtener("caja.arrastre_automatico")).thenReturn(Optional.of("true"));
        when(parametros.obtener("caja.permitir_ajuste_apertura")).thenReturn(Optional.of("true"));
        when(cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA)).thenReturn(Optional.empty());

        assertThrows(BusinessRuleException.class, () -> service.apertura(Money.of("18.00"), " "));
        verify(cajaRepository, never()).save(any());
    }

    @Test
    void aperturaGuardaOrigenYAjusteAuditado() {
        when(cajaRepository.findByEstado(EstadoCaja.ABIERTA)).thenReturn(Optional.empty());
        when(parametros.obtener("caja.fondo_predeterminado")).thenReturn(Optional.of("20.00"));
        when(parametros.obtener("caja.arrastre_automatico")).thenReturn(Optional.of("true"));
        when(parametros.obtener("caja.permitir_ajuste_apertura")).thenReturn(Optional.of("true"));
        when(cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA)).thenReturn(Optional.empty());
        when(cajaRepository.save(any(Caja.class))).thenAnswer(inv -> { Caja c = inv.getArgument(0); setId(c, 10L); return c; });

        CajaResponse r = service.apertura(Money.of("18.00"), "Faltaba cambio");

        ArgumentCaptor<Caja> cap = ArgumentCaptor.forClass(Caja.class);
        verify(cajaRepository).save(cap.capture());
        Caja guardada = cap.getValue();
        assertEquals("20.00", guardada.getFondoSugerido().getAmount().toPlainString());
        assertEquals("PREDETERMINADO", guardada.getFondoOrigen());
        assertEquals("18.00", guardada.getAperturaInicial().getAmount().toPlainString());
        assertEquals("Faltaba cambio", guardada.getAjusteAperturaMotivo());
        assertEquals(10L, r.id());
    }

    @Test
    void cierrePersisteRetiroFondoRestanteYCreaMovimientoAuditable() {
        Caja caja = new Caja(Money.of("20.00"), "cajero");
        setId(caja, 5L);
        when(cajaRepository.findByIdParaActualizar(5L)).thenReturn(Optional.of(caja));
        when(movimientoRepository.findByCajaId(5L)).thenReturn(List.of(
                new MovimientoCaja(5L, "INGRESO", "Venta", Money.of("100.00"), "EFECTIVO", null, true),
                new MovimientoCaja(5L, "EGRESO", "Gasto", Money.of("5.00"), "EFECTIVO", null, true)
        ));
        when(cajaRepository.save(any(Caja.class))).thenAnswer(inv -> inv.getArgument(0));
        when(movimientoRepository.save(any(MovimientoCaja.class))).thenAnswer(inv -> inv.getArgument(0));

        CajaResponse r = service.cierre(5L, Money.of("115.00"), Money.of("95.00"), Money.of("20.00"));

        assertEquals(new BigDecimal("115.00"), r.cierreReal());
        assertEquals(new BigDecimal("115.00"), r.cierreEsperado());
        assertEquals(new BigDecimal("95.00"), r.retiroRecaudacion());
        assertEquals(new BigDecimal("20.00"), r.fondoRestante());

        ArgumentCaptor<MovimientoCaja> movCap = ArgumentCaptor.forClass(MovimientoCaja.class);
        verify(movimientoRepository).save(movCap.capture());
        MovimientoCaja retiroMov = movCap.getValue();
        assertEquals("EGRESO", retiroMov.getTipo());
        assertEquals("Retiro de recaudaci?n al cierre", retiroMov.getConcepto());
        assertEquals("95.00", retiroMov.getMonto().getAmount().toPlainString());
        assertFalse(retiroMov.isAfectaEfectivo());
    }

    @Test
    void cierreRechazaInconsistenciaRetiroFondo() {
        Caja caja = new Caja(Money.of("20.00"), "cajero");
        setId(caja, 5L);
        when(cajaRepository.findByIdParaActualizar(5L)).thenReturn(Optional.of(caja));
        when(movimientoRepository.findByCajaId(5L)).thenReturn(List.of());

        assertThrows(BusinessRuleException.class,
                () -> service.cierre(5L, Money.of("100.00"), Money.of("90.00"), Money.of("20.00")));
        verify(cajaRepository, never()).save(any());
    }

    @Test
    void cierreConContadoMenorAlFondoPermiteRetiroCero() {
        Caja caja = new Caja(Money.of("20.00"), "cajero");
        setId(caja, 5L);
        when(cajaRepository.findByIdParaActualizar(5L)).thenReturn(Optional.of(caja));
        when(movimientoRepository.findByCajaId(5L)).thenReturn(List.of());
        when(cajaRepository.save(any(Caja.class))).thenAnswer(inv -> inv.getArgument(0));

        CajaResponse r = service.cierre(5L, Money.of("10.00"), Money.of("0.00"), Money.of("10.00"));

        assertEquals(new BigDecimal("0.00"), r.retiroRecaudacion());
        assertEquals(new BigDecimal("10.00"), r.fondoRestante());
        verify(movimientoRepository, never()).save(any(MovimientoCaja.class));
    }

    private static void setId(Caja caja, Long id) {
        try {
            Class<?> c = caja.getClass();
            while (c != null) {
                try {
                    var f = c.getDeclaredField("id");
                    f.setAccessible(true);
                    f.set(caja, id);
                    return;
                } catch (NoSuchFieldException ignored) {
                    c = c.getSuperclass();
                }
            }
            throw new NoSuchFieldException("id");
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
