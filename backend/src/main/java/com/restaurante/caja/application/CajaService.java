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
import com.restaurante.caja.web.dto.FondoSugeridoResponse;
import com.restaurante.caja.web.dto.MovimientoResponse;
import com.restaurante.caja.web.dto.PreCierreResponse;
import com.restaurante.configuracion.Parametros;
import com.restaurante.shared.domain.Money;
import com.restaurante.shared.domain.exception.BusinessRuleException;
import com.restaurante.shared.domain.exception.NotFoundException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Caja del establecimiento (RF-32 a RF-35): apertura, movimientos (ingresos
 * por cobros y egresos manuales) y cierre conciliado con diferencia. Una sola
 * caja abierta a la vez (?ndice ?nico parcial en la base) y {@code @Version}
 * optimista contra cierres simult?neos.
 */
@Service
@Transactional
public class CajaService implements Cajas {

    private static final String CFG_FONDO_PREDETERMINADO = "caja.fondo_predeterminado";
    private static final String CFG_ARRASTRE_AUTOMATICO = "caja.arrastre_automatico";
    private static final String CFG_PERMITIR_AJUSTE_APERTURA = "caja.permitir_ajuste_apertura";
    private static final String CFG_SUGERIR_RETIRO_CIERRE = "caja.sugerir_retiro_cierre";
    private static final BigDecimal FONDO_PREDETERMINADO_DEFAULT = new BigDecimal("20.00");

    private final CajaRepository cajaRepository;
    private final MovimientoCajaRepository movimientoRepository;
    private final ArqueoCajaRepository arqueoRepository;
    private final Parametros parametros;

    public CajaService(CajaRepository cajaRepository, MovimientoCajaRepository movimientoRepository,
                       ArqueoCajaRepository arqueoRepository, Parametros parametros) {
        this.cajaRepository = cajaRepository;
        this.movimientoRepository = movimientoRepository;
        this.arqueoRepository = arqueoRepository;
        this.parametros = parametros;
    }

    public CajaResponse apertura(Money aperturaInicial) {
        return apertura(aperturaInicial, null);
    }

    public CajaResponse apertura(Money aperturaInicial, String ajusteMotivo) {
        cajaRepository.findByEstado(EstadoCaja.ABIERTA).ifPresent(c -> {
            throw new BusinessRuleException("Ya existe una caja abierta (id " + c.getId() + ")");
        });
        FondoSugeridoResponse sugerido = calcularFondoSugerido();

        Caja turnoAnterior = null;
        if (sugerido.turnoAnteriorId() != null) {
            turnoAnterior = cajaRepository.findCerradaByIdParaActualizar(sugerido.turnoAnteriorId()).orElse(null);
        }

        BigDecimal montoSugerido = sugerido.montoSugerido();
        Money montoSugeridoMoney = montoSugerido == null ? null : Money.of(montoSugerido);
        boolean hayAjuste = montoSugeridoMoney != null && aperturaInicial.compareTo(montoSugeridoMoney) != 0;

        if (hayAjuste) {
            if (!sugerido.permiteAjuste()) {
                throw new BusinessRuleException("El ajuste del fondo inicial no est? permitido por configuraci?n");
            }
            if (ajusteMotivo == null || ajusteMotivo.isBlank()) {
                throw new BusinessRuleException("Debe indicar un motivo para ajustar el fondo inicial sugerido");
            }
        }

        Caja caja = new Caja(aperturaInicial, usuarioActual());
        caja.registrarOrigenFondo(
                montoSugeridoMoney,
                sugerido.origen(),
                sugerido.turnoAnteriorId(),
                hayAjuste ? montoSugeridoMoney : null,
                hayAjuste ? ajusteMotivo.trim() : null);
        Caja guardada = cajaRepository.save(caja);
        return CajaResponse.from(guardada);
    }

    @Transactional(readOnly = true)
    public FondoSugeridoResponse fondoSugerido() {
        return calcularFondoSugerido();
    }

    private FondoSugeridoResponse calcularFondoSugerido() {
        BigDecimal fondoPredeterminado = obtenerFondoPredeterminado();
        boolean arrastre = obtenerBoolean(CFG_ARRASTRE_AUTOMATICO, true);
        boolean permiteAjuste = obtenerBoolean(CFG_PERMITIR_AJUSTE_APERTURA, true);

        Optional<Caja> ultimoCierre = cajaRepository.findFirstByEstadoOrderByCerradaAtDesc(EstadoCaja.CERRADA);
        if (arrastre && ultimoCierre.isPresent()) {
            Caja anterior = ultimoCierre.get();
            if (anterior.getFondoRestante() != null) {
                return new FondoSugeridoResponse(
                        anterior.getFondoRestante().getAmount(),
                        "TURNO_ANTERIOR",
                        anterior.getId(),
                        fondoPredeterminado,
                        anterior.getCerradaAt(),
                        permiteAjuste);
            }
        }
        if (fondoPredeterminado != null) {
            return new FondoSugeridoResponse(
                    fondoPredeterminado,
                    "PREDETERMINADO",
                    ultimoCierre.map(Caja::getId).orElse(null),
                    fondoPredeterminado,
                    ultimoCierre.map(Caja::getCerradaAt).orElse(null),
                    permiteAjuste);
        }
        return new FondoSugeridoResponse(
                null,
                "MANUAL",
                ultimoCierre.map(Caja::getId).orElse(null),
                null,
                ultimoCierre.map(Caja::getCerradaAt).orElse(null),
                true);
    }

    private BigDecimal obtenerFondoPredeterminado() {
        return parametros.obtener(CFG_FONDO_PREDETERMINADO)
                .filter(v -> !v.isBlank())
                .map(v -> {
                    try { return new BigDecimal(v.trim()); }
                    catch (NumberFormatException e) { return FONDO_PREDETERMINADO_DEFAULT; }
                })
                .filter(v -> v.compareTo(BigDecimal.ZERO) >= 0)
                .orElse(FONDO_PREDETERMINADO_DEFAULT);
    }

    private boolean obtenerBoolean(String clave, boolean defecto) {
        return parametros.obtener(clave)
                .map(v -> "true".equalsIgnoreCase(v.trim()) || "1".equals(v.trim()))
                .orElse(defecto);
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
        return cierre(id, montoReal, null, null);
    }

    public CajaResponse cierre(Long id, Money montoReal, Money retiroRecaudacion, Money fondoRestante) {
        Caja caja = cargarBloqueada(id);
        if (caja.getEstado() != EstadoCaja.ABIERTA) {
            throw new BusinessRuleException("La caja ya est? cerrada");
        }
        Money esperado = calcularEsperado(caja);

        Money retiro = retiroRecaudacion != null ? retiroRecaudacion : Money.ZERO;
        Money restante = fondoRestante != null ? fondoRestante : montoReal.subtract(retiro);

        if (retiro.isLessThan(Money.ZERO) || restante.isLessThan(Money.ZERO)) {
            throw new BusinessRuleException("El retiro y el fondo restante no pueden ser negativos");
        }
        // Validaci?n de consistencia: contado = retiro + fondo restante
        if (retiro.add(restante).compareTo(montoReal) != 0) {
            throw new BusinessRuleException("El efectivo contado debe ser igual al retiro de recaudaci?n m?s el fondo restante");
        }
        if (retiro.isGreaterThan(montoReal)) {
            throw new BusinessRuleException("El retiro de recaudaci?n no puede ser mayor que el efectivo contado");
        }

        caja.cerrar(montoReal, esperado, usuarioActual(), retiro, restante);
        cajaRepository.save(caja);

        if (retiro.isGreaterThan(Money.ZERO)) {
            // Movimiento auditable post-conteo. No afecta el cierreEsperado ya persistido.
            movimientoRepository.save(new MovimientoCaja(caja.getId(), "EGRESO", "Retiro de recaudaci?n al cierre", retiro, "EFECTIVO", null, false));
        }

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

    @Override
    @Transactional(readOnly = true)
    public List<String> cajerosEntre(Instant desde, Instant hasta) {
        return cajaRepository.findAbiertasEntre(desde, hasta).stream()
                .map(Caja::getAbiertaPor).filter(java.util.Objects::nonNull).distinct().toList();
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
    public void registrarIngreso(Long cajaId, String concepto, BigDecimal monto,
                                 String metodo, Long pagoId) {
        registrarIngreso(cajaId, concepto, Money.of(monto), metodo, pagoId, metodoAfectaEfectivo(metodo));
    }

    @Override
    public void registrarIngreso(Long cajaId, String concepto, BigDecimal monto,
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

    private Caja cargarBloqueada(Long id) {
        return cajaRepository.findByIdParaActualizar(id)
                .orElseThrow(() -> new NotFoundException("Caja " + id + " no encontrada"));
    }

    private Caja cargarAbiertaBloqueada(Long id) {
        Caja caja = cargarBloqueada(id);
        if (caja.getEstado() != EstadoCaja.ABIERTA) {
            throw new BusinessRuleException("La caja " + id + " est? cerrada");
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
                caja.getCerradaAt(),
                caja.getRetiroRecaudacion() == null ? null : caja.getRetiroRecaudacion().getAmount(),
                caja.getFondoRestante() == null ? null : caja.getFondoRestante().getAmount(),
                caja.getFondoSugerido() == null ? null : caja.getFondoSugerido().getAmount(),
                caja.getFondoOrigen(),
                caja.getTurnoAnteriorId());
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
            if (!m.isAfectaEfectivo()) continue;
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
