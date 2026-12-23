// estado de toda la app; las acciones lo cambian y llaman a refrescar() para que React vuelva a dibujar
import { useSyncExternalStore } from 'react';
import { inventarioVacio } from './logica/inventario.js';
import { filtrosHistorialVacios } from './logica/historial.js';
import { merchVacio } from './logica/merch.js';
import { personasVacio } from './logica/personas.js';
import { clinicaVacia } from './logica/clinica.js';
import { minimosIniciales } from './logica/roperia.js';

export const estado = {
  seccion: 'Inicio',
  // pestaña del Inicio del administrador: 'clinico' o 'inventario'
  inicioVista: 'clinico',
  grafico: { vista: 'Movimientos', periodo: 'Mes', categoria: 'Alimentos' },
  usuarios: { rol: 'Todos', estado: 'Todos', area: 'Todos', orden: 'acceso', invertido: false },
  // Alertas: 'Todas' o una categoria del inventario
  alertasArea: 'Todas',
  // el grupo que se ve: 'Alta', 'Media' o 'Baja'
  alertasPrioridad: 'Alta',
  historialFiltros: filtrosHistorialVacios(),
  donadoresFiltros: { actividad: 'Todos', anio: 'Todos' },
  inventarioFiltros: inventarioVacio(),
  merchFiltros: merchVacio(),
  // Ropería: pestaña elegida ('falta', 'prendas' o 'tallas') y casa de la pestaña Tallas
  roperiaVista: { pestana: 'falta', casa: 'Todas', soloFalta: false },
  proveedoresFiltros: personasVacio(),
  compradoresFiltros: personasVacio(),
  // panel de filtros abierto (o null)
  filtrosAbiertos: null,
  filtro: 'Todos',
  busqueda: '',
  // ventana abierta: { tipo, ... } o null
  modal: null,
  // lista de varios productos que se esta armando (o null)
  lote: null,
  toast: null,
  menuFijo: false,
  // se llenan con los datos del backend al entrar
  alimentos: [],
  salud: [],
  higiene: [],
  limpieza: [],
  roperia: [],
  merch: [],
  // Ropería > Tallas: la talla de cada residente
  residentes: [],
  // Ropería: cuantas prendas debe tener cada niño
  minimosRoperia: minimosIniciales,
  // Historial clínico (solo administradores): null hasta que cargan las fichas
  fichas: null,
  // citas de todos los niños
  citas: null,
  clinica: clinicaVacia(),
  historial: [],
  donadores: [],
  proveedores: [],
  compradores: [],
  cuentas: [],
};

let version = 0;
const oyentes = new Set();

export function refrescar() {
  version++;
  oyentes.forEach(oyente => oyente());
}

function suscribirse(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

export const alRefrescar = suscribirse;

// los componentes que lo usan se vuelven a dibujar en cada refrescar()
export function useEstado() {
  useSyncExternalStore(suscribirse, () => version);
  return estado;
}
