package com.restaurante.caja.application;

import com.restaurante.caja.CajaResumen;
import com.restaurante.caja.Cajas;
import com.restaurante.caja.Cajas.MovimientoRegistro;
import com.restaurante.caja.domain.ArqueoCaja;
import com.restaurante.caja.domain.ArqueoDenominacion;
import com.restaurante.caja.domain.Caja;
import com.restaurante.caja.domain.EstadoCaja;
import com.restaurante.caja.domain.MovimientoCaja;
import com.restaurante.caja.infrastructure.ArqueoCajaRepository;
import com.restaurante.caja.infrastructure.CajaRepository;
import com.restaurante.caja.infrastructure.MovimientoCajaRepository;
import com.restaurante.caja.web.dto.ArqueoDenominacionRequest;
import com.restaurante.caja.web.dto.ArqueoRequest;
import com.restaurante.caja.web.dto.ArqueoResponse;
import com.restaurante.caja.web.dto.CajaResponse;
import com.restaurante.caja.web.dto.MovimientoResponse;
import com.restaurante.caja.web.dto.PreCierreResponse;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.domain.exception.NotFoundException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Caja del establecimiento (RF-32 a RF-35): apertura, movimientos (ingresos
 * por cobros y egresos manuales) y cierre conciliado con diferencia. Una sola
 * caja abierta a la vez (índice único parcial en la base) y {@code @Version}
 * optimista contra cierres simultáneos.
 */
@Service
@Transactional
public class CajaService implements Cajas {

    private final CajaRepository cajaRepository;
    private final MovimientoCajaRepository movimientoRepository;
    private final ArqueoCajaRepository arqueoRepository;

    public CajaService(CajaRepository cajaRepository, MovimientoCajaRepository movimientoRepository, ArqueoCajaRepository arqueoRepository) {
        this.cajaRepository = cajaRepository;
        this.movimientoRepository = movimientoRepository;
        this.arqueoRepository = arqueoRepository;
    }

    public CajaResponse apertura(Money aperturaInicial) {
        cajaRepository.findByEstado(EstadoCaja.ABIERTA).ifPresent(c -> {
            throw new BusinessRuleException("Ya existe una caja abierta (id " + c.getId() + ")");
        });
        Caja caja = cajaRepository.save(new Caja(aperturaInicial, usuarioActual()));
        return CajaResponse.from(caja);
    }

    public MovimientoResponse egreso(Long cajaId, String concepto, Money monto, String metodo) {
        Caja caja = cargarAbiertaBloqueada(cajaId);
        MovimientoCaja movimiento = movimientoRepository.save(new MovimientoCaja(caja.getId(), "EGRESO", concepto, monto, metodo, null, true));
        return tipoMovimiento(movimiento);
    }

    public MovimientoResponse ingresoManual(Long cajaId, String concepto, Money monto, String metodo) {
        cargarAbiertaBloqueada(cajaId);
        MovimientoCaja movimiento = movimientoRepository.save(new MovimientoCaja(cajaId, "INGRESO", concepto, monto, metodo, null, true));
        return tipoMovimiento(movimiento);
    }

    public CajaResponse cierre(Long id, Money montoReal) {
        Caja caja = cargarBloqueada(id);
        Money esperado = calcularEsperado(caja);
        caja.cerrar(montoReal, esperado, usuarioActual());
        cajaRepository.save(caja);
        return CajaResponse.from(caja);
    }

    @Transactional(readOnly = true)
    public List<CajaResponse> listar() {
        return cajaRepository.findAllByOrderByAbiertaAtDesc().stream()
                .map(CajaResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<CajaResponse> historial(Pageable pageable) {
        return cajaRepository.findAllByOrderByAbiertaAtDesc(pageable).map(CajaResponse::from);
    }

    @Transactional(readOnly = true)
    public CajaResponse detalle(Long id) {
        return CajaResponse.from(cargar(id));
    }

    @Transactional(readOnly = true)
    public List<MovimientoResponse> movimientos(Long cajaId) {
        return movimientoRepository.findByCajaId(cajaId).stream()
                .map(this::tipoMovimiento)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<MovimientoResponse> movimientos(Long cajaId, Pageable pageable) {
        cargar(cajaId);
        return movimientoRepository.findByCajaId(cajaId, pageable).map(this::tipoMovimiento);
    }

    @Transactional(readOnly = true)
    public Page<MovimientoResponse> buscarMovimientos(Long cajaId, String tipo, String metodo,
                                                      Instant desde, Instant hasta, Pageable pageable) {
        return movimientoRepository.buscar(cajaId, blankToNull(tipo), blankToNull(metodo), desde, hasta, pageable)
                .map(this::tipoMovimiento);
    }

    @Override
    public Optional<CajaResumen> cajaAbierta() {
        return cajaRepository.findByEstado(EstadoCaja.ABIERTA)
                .map(this::resumen);
    }

    public void registrarIngreso(Long cajaId, String concepto, Money monto, String metodo, Long pagoId) {
        registrarIngreso(cajaId, concepto, monto, metodo, pagoId, metodoAfectaEfectivo(metodo));
    }

    public void registrarIngreso(Long cajaId, String concepto, Money monto, String metodo, Long pagoId, boolean afectaEfectivo) {
        cargarAbiertaBloqueada(cajaId);
        movimientoRepository.save(new MovimientoCaja(cajaId, "INGRESO", concepto, monto, metodo, pagoId, afectaEfectivo));
    }

    private boolean metodoAfectaEfectivo(String metodo) {
        if (metodo == null) return true;
        String m = metodo.trim().toUpperCase();
        return !("TRANSFERENCIA".equals(m) || "TARJETA".equals(m));
    }

    @Override
    @Transactional(readOnly = true)
    public List<MovimientoRegistro> movimientosEnPeriodo(Instant desde, Instant hasta) {
        return movimientoRepository.findByCreatedAtBetween(desde, hasta).stream()
                .map(m -> new MovimientoRegistro(m.getTipo(), m.getMetodo(),
                        m.getMonto().getAmount(), m.getPagoId(), m.isAfectaEfectivo(), m.getCreatedAt()))
                .toList();
    }

    @Override
    public void registrarIngreso(Long cajaId, String concepto, java.math.BigDecimal monto,
                                 String metodo, Long pagoId) {
        registrarIngreso(cajaId, concepto, Money.of(monto), metodo, pagoId, metodoAfectaEfectivo(metodo));
    }

    @Override
    public void registrarIngreso(Long cajaId, String concepto, java.math.BigDecimal monto,
                                 String metodo, Long pagoId, boolean afectaEfectivo) {
        registrarIngreso(cajaId, concepto, Money.of(monto), metodo, pagoId, afectaEfectivo);
    }

    private boolean esIngreso(MovimientoCaja m) {
        return "INGRESO".equals(m.getTipo());
    }

    private Money esperadoDe(List<MovimientoCaja> movimientos) {
        Money suma = Money.ZERO;
        for (MovimientoCaja m : movimientos) {
            if (!m.isAfectaEfectivo()) continue;
            suma = esIngreso(m) ? suma.add(m.getMonto()) : suma.subtract(m.getMonto());
        }
        return suma;
    }

    private Money calcularEsperado(Caja caja) {
        Money esperado = esperadoDe(movimientoRepository.findByCajaId(caja.getId()));
        return Money.ZERO.add(caja.getAperturaInicial()).add(esperado);
    }

    private Caja cargar(Long id) {
        return cajaRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Caja " + id + " no encontrada"));
    }

    /** A-02: lecturas para mutar o cerrar la caja bloquean la fila. Un egreso,
     *  ingreso o cierre concurrente espera y vuelve a leer el estado: el que
     *  cierra primero deja la caja CERRADA y el movimiento posterior se rechaza,
     *  de modo que no quedan movimientos fuera de la conciliación calculada. */
    private Caja cargarBloqueada(Long id) {
        return cajaRepository.findByIdParaActualizar(id)
                .orElseThrow(() -> new NotFoundException("Caja " + id + " no encontrada"));
    }

    private Caja cargarAbiertaBloqueada(Long id) {
        Caja caja = cargarBloqueada(id);
        if (caja.getEstado() != EstadoCaja.ABIERTA) {
            throw new BusinessRuleException("La caja " + id + " está cerrada");
        }
        return caja;
    }

    private Caja cargarAbierta(Long id) {
        Caja caja = cargar(id);
        if (caja.getEstado() != EstadoCaja.ABIERTA) {
            throw new BusinessRuleException("La caja " + id + " está cerrada");
        }
        return caja;
    }

    private CajaResumen resumen(Caja caja) {
        return new CajaResumen(
                caja.getId(),
                caja.getEstado().name(),
                caja.getAperturaInicial().getAmount(),
                caja.getCierreEsperado() == null ? null : caja.getCierreEsperado().getAmount(),
                caja.getCierreReal() == null ? null : caja.getCierreReal().getAmount(),
                caja.getDiferencia() == null ? null : caja.getDiferencia().getAmount(),
                caja.getAbiertaPor(),
                caja.getCerradaPor(),
                caja.getAbiertaAt(),
                caja.getCerradaAt());
    }

    private MovimientoResponse tipoMovimiento(MovimientoCaja m) {
        return new MovimientoResponse(
                m.getId(), m.getCajaId(), m.getTipo(), m.getConcepto(),
                m.getMonto().getAmount(), m.getMetodo(), m.getPagoId(), m.isAfectaEfectivo(), m.getCreatedAt());
    }



    public ArqueoResponse registrarArqueo(Long cajaId, ArqueoRequest request) {
        Caja caja = cargarAbiertaBloqueada(cajaId);
        Money esperado = calcularEsperado(caja);
        boolean conDenominaciones = request.denominaciones() != null && !request.denominaciones().isEmpty();
        String metodo = conDenominaciones ? "DENOMINACIONES" : "MANUAL";
        if (request.metodoConteo() != null && !request.metodoConteo().isBlank()) {
            metodo = request.metodoConteo().trim().toUpperCase();
        }

        Money contado;
        if (conDenominaciones) {
            contado = totalDenominaciones(request.denominaciones());
            if (request.efectivoContado() != null && Money.of(request.efectivoContado()).compareTo(contado) != 0) {
                throw new BusinessRuleException("El efectivo contado no coincide con el total de denominaciones");
            }
            metodo = "DENOMINACIONES";
        } else {
            if (request.efectivoContado() == null) {
                throw new BusinessRuleException("efectivoContado es obligatorio");
            }
            contado = Money.of(request.efectivoContado());
        }

        ArqueoCaja arqueo = new ArqueoCaja(cajaId, usuarioActual(), metodo, esperado, contado, request.observaciones());
        if (conDenominaciones) {
            for (ArqueoDenominacionRequest d : request.denominaciones()) {
                if (d.cantidad() == null || d.cantidad() < 0) {
                    throw new BusinessRuleException("Cantidad de denominaci?n inv?lida");
                }
                String tipo = d.tipo() == null ? "" : d.tipo().trim().toUpperCase();
                if (!"BILLETE".equals(tipo) && !"MONEDA".equals(tipo)) {
                    throw new BusinessRuleException("Tipo de denominaci?n inv?lido: " + d.tipo());
                }
                if (d.valorNominal() == null || d.valorNominal().signum() < 0) {
                    throw new BusinessRuleException("Valor nominal inv?lido");
                }
                arqueo.agregarDenominacion(new ArqueoDenominacion(tipo, Money.of(d.valorNominal()), d.cantidad()));
            }
        }
        return ArqueoResponse.from(arqueoRepository.save(arqueo));
    }


    @Transactional(readOnly = true)
    public PreCierreResponse preCierre(Long cajaId) {
        Caja caja = cargar(cajaId);
        List<MovimientoCaja> movs = movimientoRepository.findByCajaId(cajaId);
        Money ingresos = Money.ZERO;
        Money egresos = Money.ZERO;
        for (MovimientoCaja m : movs) {
            if ("INGRESO".equals(m.getTipo())) ingresos = ingresos.add(m.getMonto());
            else egresos = egresos.add(m.getMonto());
        }
        Money esperado = Money.ZERO.add(caja.getAperturaInicial()).add(ingresos).subtract(egresos);
        java.util.ArrayList<String> advertencias = new java.util.ArrayList<>();
        java.util.ArrayList<String> bloqueos = new java.util.ArrayList<>();
        if (caja.getEstado() != EstadoCaja.ABIERTA) {
            bloqueos.add("La caja ya est? cerrada.");
        }
        if (movs.isEmpty()) {
            advertencias.add("No hay movimientos registrados en este turno.");
        }
        return new PreCierreResponse(caja.getId(), caja.getAperturaInicial().getAmount(),
                ingresos.getAmount(), egresos.getAmount(), esperado.getAmount(), advertencias, bloqueos);
    }
    @Transactional(readOnly = true)
    public List<ArqueoResponse> arqueos(Long cajaId) {
        cargar(cajaId);
        return arqueoRepository.findByCajaIdOrderByCreatedAtDesc(cajaId).stream().map(ArqueoResponse::from).toList();
    }

    private Money totalDenominaciones(List<ArqueoDenominacionRequest> denoms) {
        Money total = Money.ZERO;
        for (ArqueoDenominacionRequest d : denoms) {
            if (d.cantidad() == null || d.cantidad() < 0) throw new BusinessRuleException("Cantidad de denominaci?n inv?lida");
            if (d.valorNominal() == null) throw new BusinessRuleException("Valor nominal inv?lido");
            total = total.add(Money.of(d.valorNominal()).multiply(java.math.BigDecimal.valueOf(d.cantidad())));
        }
        return total;
    }
    private String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    private String usuarioActual() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getPrincipal() == null
                || "anonymousUser".equals(auth.getPrincipal())) {
            return "sistema";
        }
        return auth.getName();
    }
}