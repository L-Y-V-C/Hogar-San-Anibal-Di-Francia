// Cambios clínicos: quién agregó, cambió o borró algo del historial clínico
import { useEffect, useState } from 'react';
import { useEstado } from '../estado.js';
import { irA } from '../acciones.js';
import { verFicha } from '../accionesClinica.js';
import { getCambiosClinicosAPI } from '../servicios/api.js';
import { fechaCorta, fechaHora, filtrarCambios, partirCambio } from '../logica/clinica.js';
import { nombreCorto } from '../logica/roperia.js';
import { tamanosTabla } from '../logica/paginas.js';
import { Encabezado, Paginacion, usePaginacion } from '../components/Comunes.jsx';

const acciones = [['Todos', 'Todos'], ['agregó', 'Agregó'], ['cambió', 'Cambió'], ['borró', 'Borró']];
const colores = { agregó: 'verde', cambió: 'azul', borró: 'rojo' };

// de una lista larga se ven tres; el resto al tocar
function QueCambio({ c }) {
  const [todos, setTodos] = useState(false);
  const { titulo, nombres, ocultos } = partirCambio(c.que);
  return (
    <div className="cambio-que">
      <span className={`pastilla ${colores[c.accion]}`}>{c.accion[0].toUpperCase()}{c.accion.slice(1)}</span> <b>{titulo}</b>{c.dia && <small> del {fechaCorta(c.dia)}</small>}
      {nombres.length > 0 && <p>{(todos ? nombres : nombres.slice(0, 3)).join(', ')}{nombres.length > 3 && <> <button type="button" className="link" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `y ${ocultos} más`}</button></>}</p>}
      {c.accion === 'cambió' && c.cambios.map(x => <p key={x.campo}>{x.campo}{'ahora' in x && <>: <s>{x.antes || 'vacío'}</s> → {x.ahora || 'vacío'}</>}</p>)}
    </div>
  );
}

export function CambiosClinicos() {
  const estado = useEstado();
  const [cambios, setCambios] = useState(null);
  const [fallo, setFallo] = useState(false);
  const [accion, setAccion] = useState('Todos');
  const [antiguos, setAntiguos] = useState(false);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let sigue = true;
    getCambiosClinicosAPI().then(c => sigue && setCambios(c), () => sigue && setFallo(true));
    return () => { sigue = false; };
  }, [intento]);

  const nombres = new Map(estado.residentes.map(r => [r.id, nombreCorto(r.nombre, r.apellidos)]));
  // llegan con los mas nuevos primero
  const filtrados = filtrarCambios(cambios ?? [], { accion, texto: estado.busqueda }, nombres);
  const lista = antiguos ? filtrados.toReversed() : filtrados;
  const pagina = usePaginacion('cambios', lista, tamanosTabla, JSON.stringify([accion, estado.busqueda, antiguos]));
  if (!cambios) {
    return <><Encabezado titulo="Cambios clínicos" /><div className="vacio">{fallo ? <>No se pudo cargar. <button type="button" className="link" onClick={() => { setFallo(false); setIntento(intento + 1); }}>Volver a cargar</button></> : 'Cargando…'}</div></>;
  }
  return (
    <>
      <Encabezado titulo="Cambios clínicos" contador={cambios.length} />
      <div className="tabla">
        <div className="tabla-header barra-tabla tallas-barra">
          <span className="barra-tabla-resumen"><b>{lista.length}</b> de {cambios.length}</span>
          <div className="filtros tallas-grupos" role="group" aria-label="Qué se hizo">
            {acciones.map(([a, texto]) => <button key={a} type="button" className={a === accion ? 'activo' : ''} aria-pressed={a === accion} onClick={() => setAccion(a)}>{texto}</button>)}
          </div>
        </div>
        <div className="cambio-fila fila-titulos">
          <span><button type="button" className="titulo-orden activo" data-accion="ordenar-cambios" title="Cambiar el orden" onClick={() => setAntiguos(!antiguos)}>FECHA {antiguos ? '↑' : '↓'}</button></span>
          <span>QUÉ HIZO</span><span>NIÑO</span><span>RESPONSABLE</span>
        </div>
        {pagina.visibles.map(c => (
          <div key={c._id} className="cambio-fila">
            <span className="cambio-fecha">{fechaHora(c.fecha)}</span>
            <QueCambio c={c} />
            <span className="cambio-nino">{nombres.has(c.residente_id) ? <button type="button" className="link" data-accion="ver-expediente" onClick={() => { irA('Historial clínico'); verFicha(c.residente_id); }}>{nombres.get(c.residente_id)}</button> : 'Ya no está en la lista'}</span>
            <span className="cambio-quien">{c.quien || 'Sin nombre'}</span>
          </div>
        ))}
        {!lista.length && <div className="vacio">{cambios.length ? 'Nada con esos filtros' : 'Todavía no hay cambios anotados'}</div>}
        <Paginacion control={pagina.control} nombre="cambios" />
      </div>
    </>
  );
}
