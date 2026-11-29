export { deliveryService } from './api';
export { useMisEntregas } from './useMisEntregas';
export { useDisponibles } from './useDisponibles';
export { useMiEfectivo, useEfectivoDeRepartidores } from './useEfectivo';
export { dinero, textoACobrar, totalPorRendir } from './efectivo';
export { useEntregaIndividual } from './useEntregaIndividual';
export { useMultientrega, MIN_PARADAS_MULTIENTREGA } from './useMultientrega';
export { useRecorridoActivo } from './useRecorridoActivo';
export { decodePolyline } from './polyline';
export { nuevoUuid } from './uuid';
export { esPinValido, limpiarPin, LONGITUD_PIN } from './pin';
export { esRepartidorNoHabilitado } from './acceso';
export {
  estiloEstadoAsignacion,
  estiloEstadoParada,
  estiloEstadoRecorrido,
} from './estados';
export { default as MisEntregasScreen } from './components/MisEntregasScreen';
export { default as DisponiblesScreen } from './components/DisponiblesScreen';
export { default as EfectivoRepartidoresScreen } from './components/EfectivoRepartidoresScreen';
export { default as PinEntregaModal } from './components/PinEntregaModal';
export { default as DetalleEntregaScreen } from './components/DetalleEntregaScreen';
export { default as MultientregaScreen } from './components/MultientregaScreen';
export { default as RecorridoActivoScreen } from './components/RecorridoActivoScreen';
export { default as EntregaCard } from './components/EntregaCard';
export { default as EstadoBadge } from './components/EstadoBadge';

// NOTA: MapaRuta (react-native-maps) y useUbicacion (expo-location) NO se
// re-exportan desde el barrel a propósito: solo se importan por ruta relativa
// desde DetalleEntregaScreen (pantalla del grupo (delivery)), para no arrastrar
// módulos nativos a flujos de cliente/mesero en Expo Go.
export type { LatLng } from './polyline';
export type { EstadoEntregaIndividual, AccionCargando } from './useEntregaIndividual';
export type { EstadoMultientrega, AccionMultientrega } from './useMultientrega';
export type {
  EstadoRecorridoActivo,
  AccionRecorrido,
  EstadoParadaUi,
} from './useRecorridoActivo';
export type {
  CobroPorRendir,
  CriterioOptimizacion,
  EfectivoPorRendir,
  EntregaResumen,
  MisEntregas,
  ParadaPropuesta,
  PedidoDisponible,
  ParadaResponse,
  ParadaResumen,
  PropuestaMultientrega,
  RecorridoResumen,
  RutaCalculada,
  TipoRecorrido,
} from './types';
