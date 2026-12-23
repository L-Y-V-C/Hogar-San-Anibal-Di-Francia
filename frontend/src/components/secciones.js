// las secciones de la app: las usan el menu de la computadora, la barra de abajo y "Más"
import { usuario } from '../data/datos.js';
import { veClinico } from '../acciones.js';
import {
  IconoInicio, IconoAlimentos, IconoSalud, IconoHigiene, IconoLimpieza, IconoRoperia, IconoMerch,
  IconoHistorial, IconoDonadores, IconoProveedores, IconoCompradores, IconoUsuarios, IconoCampana, IconoPerfil, IconoClinica, IconoAgenda,
} from '../assets/iconos.jsx';

// grupo: titulo que se muestra encima
// soloAdmin: solo aparece si entro un administrador; clinico: solo a quien puede ver el historial
const secciones = [
  { nombre: 'Inicio', Icono: IconoInicio, grupo: 'GENERAL' },
  { nombre: 'Alertas', Icono: IconoCampana, grupo: 'GENERAL' },
  { nombre: 'Alimentos', Icono: IconoAlimentos, grupo: 'INVENTARIO' },
  { nombre: 'Salud', Icono: IconoSalud, grupo: 'INVENTARIO' },
  { nombre: 'Higiene', Icono: IconoHigiene, grupo: 'INVENTARIO' },
  { nombre: 'Limpieza', Icono: IconoLimpieza, grupo: 'INVENTARIO' },
  { nombre: 'Ropería', Icono: IconoRoperia, grupo: 'INVENTARIO' },
  { nombre: 'Merchandising', Icono: IconoMerch, grupo: 'INVENTARIO' },
  { nombre: 'Historial clínico', Icono: IconoClinica, grupo: 'CLÍNICO', clinico: true },
  { nombre: 'Agenda médica', Icono: IconoAgenda, grupo: 'CLÍNICO', clinico: true },
  { nombre: 'Cambios clínicos', Icono: IconoHistorial, grupo: 'CLÍNICO', clinico: true },
  { nombre: 'Historial', Icono: IconoHistorial, grupo: 'REGISTROS' },
  { nombre: 'Donadores', Icono: IconoDonadores, grupo: 'REGISTROS' },
  { nombre: 'Proveedores', Icono: IconoProveedores, grupo: 'REGISTROS' },
  { nombre: 'Compradores', Icono: IconoCompradores, grupo: 'REGISTROS' },
  { nombre: 'Mi perfil', Icono: IconoPerfil, grupo: 'PERFIL' },
  { nombre: 'Usuarios', Icono: IconoUsuarios, grupo: 'PERFIL', soloAdmin: true },
];

// celular: lo que va siempre en la barra de abajo (sirve a todas las areas); el resto va en "Más"
export const enBarra = ['Inicio', 'Historial', 'Alertas'];

// las secciones que puede ver quien entro; al administrador el ultimo grupo le suma la administracion
export function seccionesVisibles() {
  const admin = usuario.rol === 'Administrador';
  return secciones
    .filter(s => (admin || !s.soloAdmin) && (veClinico() || !s.clinico))
    .map(s => (admin && s.grupo === 'PERFIL' ? { ...s, grupo: 'PERFIL / ADMINISTRACIÓN' } : s));
}

export const iconoDe = nombre => secciones.find(s => s.nombre === nombre)?.Icono;
