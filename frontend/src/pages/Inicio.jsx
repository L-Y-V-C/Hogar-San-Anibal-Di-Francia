// Inicio: el administrador cambia entre los niños y el inventario; los demas ven solo el inventario
import { useEstado } from '../estado.js';
import { usuario } from '../data/datos.js';
import { cambiar } from '../acciones.js';
import { IconoCaja, IconoClinica } from '../assets/iconos.jsx';
import { Encabezado } from '../components/Comunes.jsx';
import { InicioClinico } from './InicioClinico.jsx';
import { InicioInventario } from './InicioInventario.jsx';

const pestanas = [
  ['clinico', 'Historial clínico', 'Citas, documentos y fichas', IconoClinica, 'azul'],
  ['inventario', 'Inventario', 'Productos, vencimientos y movimientos', IconoCaja, 'verde'],
];

export function Inicio() {
  const { inicioVista } = useEstado();
  if (usuario.rol !== 'Administrador') return <><Encabezado titulo="Inicio" /><InicioInventario /></>;
  return (
    <>
      <Encabezado titulo="Inicio" />
      <div className="inicio-pestanas" role="group" aria-label="Ver">
        {pestanas.map(([clave, nombre, detalle, Icono, color]) => (
          <button key={clave} type="button" aria-pressed={clave === inicioVista} onClick={() => cambiar(e => (e.inicioVista = clave))}>
            <span className={`recuadro-icono ${color}`}><Icono /></span><span><b>{nombre}</b><small>{detalle}</small></span>
          </button>
        ))}
      </div>
      {inicioVista === 'clinico' ? <InicioClinico /> : <InicioInventario />}
    </>
  );
}
