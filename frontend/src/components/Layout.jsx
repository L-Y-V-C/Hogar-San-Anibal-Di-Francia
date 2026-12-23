// desktop: menu lateral fijo; celular: barra de abajo con lo que usan todos y "Más" con el resto
import { useEffect, useRef } from 'react';
import { useEstado } from '../estado.js';
import { usuario } from '../data/datos.js';
import { largos } from '../validacion.js';
import { IconoBuscar, IconoCampana, IconoFijar, IconoMas, IconoMicrofono } from '../assets/iconos.jsx';
import { irA, buscar, fijarMenu, agregar, empezarDictado, abrirModal, cerrarModal } from '../acciones.js';
import { calcularAlertas } from '../logica/alertas.js';
import logo from '../assets/logo.png';
import { Ventana } from './Ventana.jsx';
import { enBarra, seccionesVisibles } from './secciones.js';
import { Inicio } from '../pages/Inicio.jsx';
import { Inventario } from '../pages/Inventario.jsx';
import { Historial } from '../pages/Historial.jsx';
import { Donadores } from '../pages/Donadores.jsx';
import { Merchandising } from '../pages/Merchandising.jsx';
import { Roperia } from '../pages/Roperia.jsx';
import { Personas } from '../pages/Personas.jsx';
import { Usuarios } from '../pages/Usuarios.jsx';
import { Alertas } from '../pages/Alertas.jsx';
import { Perfil } from '../pages/Perfil.jsx';
import { Clinica } from '../pages/Clinica.jsx';
import { Agenda } from '../pages/Agenda.jsx';
import { CambiosClinicos } from '../pages/CambiosClinicos.jsx';

const paginas = {
  Inicio: () => <Inicio />,
  Alertas: () => <Alertas />,
  Alimentos: () => <Inventario key="Alimentos" categoria="Alimentos" />,
  Salud: () => <Inventario key="Salud" categoria="Salud" />,
  Higiene: () => <Inventario key="Higiene" categoria="Higiene" />,
  Limpieza: () => <Inventario key="Limpieza" categoria="Limpieza" />,
  'Ropería': () => <Roperia />,
  Merchandising: () => <Merchandising />,
  'Historial clínico': () => <Clinica />,
  'Agenda médica': () => <Agenda />,
  'Cambios clínicos': () => <CambiosClinicos />,
  Historial: () => <Historial />,
  Donadores: () => <Donadores />,
  Proveedores: () => <Personas key="proveedor" tipo="proveedor" />,
  Compradores: () => <Personas key="comprador" tipo="comprador" />,
  'Mi perfil': () => <Perfil />,
  Usuarios: () => <Usuarios />,
};

// en estas paginas no hay lista que buscar
const sinBuscador = ['Inicio', 'Alertas', 'Mi perfil', 'Agenda médica'];
// aqui no se registran movimientos; en Alertas y Mi perfil tampoco hay nada que agregar
const sinVoz = ['Donadores', 'Proveedores', 'Compradores', 'Usuarios', 'Alertas', 'Mi perfil', 'Historial clínico', 'Agenda médica', 'Cambios clínicos'];
const sinAgregar = ['Alertas', 'Mi perfil', 'Historial clínico', 'Agenda médica', 'Cambios clínicos'];

// texto: lo que se esta buscando (para mostrar la x)
// el input no lo maneja React: buscar() limpia el texto y se comeria el espacio que se esta escribiendo
function Buscador({ texto, ayuda }) {
  const campo = useRef(null);
  return (
    <div className="buscador">
      <IconoBuscar />
      <input id="buscador" ref={campo} type="search" maxLength={largos.busqueda} autoComplete="off" placeholder={ayuda} defaultValue={texto} onInput={e => buscar(e.target.value)} />
      {texto && (
        <button
          type="button"
          className="buscador-borrar"
          data-accion="borrar-busqueda"
          aria-label="Borrar búsqueda"
          onClick={() => {
            campo.current.value = '';
            buscar('');
            campo.current.focus();
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>
  );
}

function Marca() {
  return (
    <div className="marca">
      <img className="marca-logo" src={logo} alt="Logo Hogar San Aníbal di Francia" />
      <div>
        <div className="marca-nombre">Hogar San Aníbal</div>
        <div className="marca-sub-movil">{usuario.nombre} · {usuario.rol}</div>
      </div>
    </div>
  );
}

function Menu({ seccion }) {
  const lista = seccionesVisibles();
  return lista.map((s, i) => [
    s.grupo !== lista[i - 1]?.grupo && <span key={s.grupo} className="menu-grupo">{s.grupo}</span>,
    <button
      key={s.nombre}
      className={s.nombre === seccion ? 'activo' : ''}
      data-accion="seccion"
      data-seccion={s.nombre}
      title={s.nombre}
      onClick={e => {
        // con el mouse suelta el foco para que el menu se cierre (con teclado se queda donde estaba)
        if (e.detail > 0) e.currentTarget.blur();
        irA(s.nombre);
      }}
    >
      <s.Icono />
      <span>{s.nombre}</span>
    </button>,
  ]);
}

const textoUrgentes = n => (n > 9 ? '9+' : n);

// "Más" queda marcado cuando se esta en una de sus secciones o esta abierto (la barra sigue visible encima)
function MenuMovil({ seccion, urgentes, masAbierto }) {
  const visibles = seccionesVisibles();
  const ir = nombre => {
    if (masAbierto) cerrarModal();
    irA(nombre);
  };
  return (
    <>
      {enBarra.map(nombre => {
        const { Icono } = visibles.find(s => s.nombre === nombre);
        return (
          <button key={nombre} className={nombre === seccion && !masAbierto ? 'activo' : ''} data-accion="seccion" data-seccion={nombre} aria-current={nombre === seccion ? 'page' : undefined} onClick={() => ir(nombre)}>
            <span className="menu-movil-icono">
              <Icono />
              {nombre === 'Alertas' && urgentes > 0 && <span className="campana-numero">{textoUrgentes(urgentes)}</span>}
            </span>
            <span>{nombre}</span>
          </button>
        );
      })}
      <button className={masAbierto || !enBarra.includes(seccion) ? 'activo' : ''} data-accion="mas-secciones" aria-haspopup="dialog" aria-expanded={masAbierto} onClick={() => (masAbierto ? cerrarModal() : abrirModal({ tipo: 'mas' }))}>
        <span className="menu-movil-icono"><IconoMas /></span>
        <span>Más</span>
      </button>
    </>
  );
}

export function Layout() {
  const estado = useEstado();
  // si no puede ver la seccion, va a Inicio
  const seccion = seccionesVisibles().some(s => s.nombre === estado.seccion) ? estado.seccion : 'Inicio';
  const esClinica = seccion === 'Historial clínico';
  // con una ficha abierta no hay lista que buscar
  const enFicha = esClinica && estado.clinica.residenteId;
  // en la pestaña de los niños no se registran productos
  const inicioClinico = seccion === 'Inicio' && usuario.rol === 'Administrador' && estado.inicioVista === 'clinico';
  const masAbierto = estado.modal?.tipo === 'mas';
  // numero de la campanita: alertas urgentes
  const urgentes = calcularAlertas(estado).filter(a => a.prioridad === 'Alta').length;

  // el css usa la seccion actual y si el menu esta fijo
  useEffect(() => {
    document.body.dataset.seccion = seccion;
    document.body.classList.toggle('menu-fijo', estado.menuFijo);
  }, [seccion, estado.menuFijo]);

  return (
    <>
      <aside className="lateral">
        <Marca />
        <nav className="menu" id="menu"><Menu seccion={seccion} /></nav>
        <div className="menu menu-pie">
          <button data-accion="fijar-menu" id="fijar-menu" onClick={e => { fijarMenu(); e.currentTarget.blur(); }}>
            <IconoFijar />
            <span>{estado.menuFijo ? 'Soltar menú' : 'Fijar menú'}</span>
          </button>
        </div>
      </aside>

      <div className="principal">
        <header className="topbar">
          <Marca />

          {!sinBuscador.includes(seccion) && !enFicha && <Buscador texto={estado.busqueda} ayuda={esClinica ? 'Buscar niño' : seccion === 'Cambios clínicos' ? 'Buscar niño o persona' : 'Buscar insumo o categoría'} />}

          <div className="topbar-derecha">
            <button className="campana" data-accion="ver-alertas" aria-label="Alertas" onClick={() => irA('Alertas')}>
              <IconoCampana />
              <span className="campana-numero" id="campana-numero" hidden={urgentes === 0}>{textoUrgentes(urgentes)}</span>
            </button>
            <button className="usuario" data-accion="mi-perfil" aria-label="Mi perfil" onClick={() => irA('Mi perfil')}>
              <div className="avatar">{usuario.iniciales}</div>
              <div className="usuario-datos">
                <span className="usuario-nombre">{usuario.nombre}</span>
                <span className="usuario-rol">{usuario.rol}</span>
              </div>
            </button>
          </div>
        </header>

        <main className="contenedor" id="contenido">{paginas[seccion]()}</main>
      </div>

      <nav className={`menu-movil ${masAbierto ? 'encima' : ''}`} id="menu-movil" aria-label="Secciones"><MenuMovil seccion={seccion} urgentes={urgentes} masAbierto={masAbierto} /></nav>
      {!inicioClinico && !sinVoz.includes(seccion) && (
        <button className="btn-flotante btn-flotante-voz" data-accion="dictar" aria-label="Registrar por voz" title="Registrar por voz" onClick={empezarDictado}>
          <IconoMicrofono />
        </button>
      )}
      {!inicioClinico && !sinAgregar.includes(seccion) && (
        <button className="btn-flotante" data-accion="agregar" aria-label="Agregar" onClick={agregar}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      )}
      <div id="modal">{estado.modal && <Ventana key={estado.modal.id} modal={estado.modal} />}</div>
      <div id="toast">{estado.toast && <div className="toast" key={estado.toast.id}>{estado.toast.texto}</div>}</div>
    </>
  );
}
