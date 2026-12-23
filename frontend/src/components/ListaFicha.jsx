// listas de la ficha: enfermedades, consultas, operaciones, analisis, terapias, vacunas y familiares
import { useLayoutEffect, useRef, useState } from 'react';
import { estado } from '../estado.js';
import { abrirClinico, fichaDe } from '../accionesClinica.js';
import { colorTipo, estadosEnfermedad, fechaVisita, sinTildes, temaDeHoja, temaDeVisita, textoClases, textoFila, textoPaginas } from '../logica/clinica.js';
import { nombreCompleto } from '../logica/roperia.js';
import { IconoClinica } from '../assets/iconos.jsx';
import { Cabecera, Fondo } from './Formulario.jsx';

const titulos = { enfermedades: 'Enfermedades', consultas: 'Consultas y emergencias', operaciones: 'Operaciones y hospitalizaciones', hojas: 'Análisis y otros', terapias: 'Terapias', vacunas: 'Vacunas', familiares: 'Antecedentes familiares' };
// si son mas de estas, en la ficha salen las primeras y el resto en su ventana
const maximo = 7;
const primeras = 5;

// abrir: que ventana sale al tocarla
export function filasDe(lista, residenteId) {
  const ficha = fichaDe(residenteId);
  if (lista === 'enfermedades') {
    // las que tiene ahora van primero y las que ya paso al final
    return (ficha?.enfermedades ?? []).map((e, i) => ({
      clave: e.nombre, nombre: e.nombre, grupo: e.estado, gris: e.estado === 'Ya se curó', texto: `${e.tipo || 'por confirmar'} ${e.doctor ?? ''}`,
      resto: <><span className={`pastilla ${colorTipo(e.tipo)}`}>{e.tipo || 'Tipo por confirmar'}</span>{e.estado}</>,
      abrir: volver => abrirClinico('ver-enfermedad', { residenteId, ficha, indice: i, volver }),
    })).sort((a, b) => estadosEnfermedad.indexOf(a.grupo) - estadosEnfermedad.indexOf(b.grupo));
  }
  if (['consultas', 'operaciones', 'hojas'].includes(lista)) {
    // las atenciones y las hojas de papel van juntas, la mas nueva primero
    const { visitas = [], hojas = [] } = estado.clinica.registros ?? {};
    return [
      ...(lista === 'hojas' ? [] : visitas.filter(v => temaDeVisita(v) === lista)).map(v => ({
        clave: v.id, orden: v.fecha, nombre: v.motivo, texto: `${v.clases} ${fechaVisita(v)} ${v.doctor ?? ''}`,
        resto: <>{textoClases(v.clases)} · {fechaVisita(v)}{v.paginas.length > 0 && <span className="pastilla gris">{textoPaginas(v)}</span>}</>,
        abrir: volver => abrirClinico('ver-visita', { registro: v, volver }),
      })),
      ...hojas.filter(h => temaDeHoja(h) === lista).map(h => ({
        clave: h.id, orden: h.anio, nombre: h.detalle || h.clase, texto: `${h.clase} ${h.anio}`,
        resto: <>{h.clase} · {h.anio || 'Sin año'}<span className="pastilla gris">{textoPaginas(h)}</span></>,
        abrir: volver => abrirClinico('ver-hoja', { registro: h, volver }),
      })),
    ].sort((a, b) => b.orden.localeCompare(a.orden));
  }
  if (lista === 'familiares') return (ficha?.familiares ?? []).map(x => ({ clave: x.nombre, nombre: x.nombre, resto: [x.quien, x.detalle].filter(Boolean).join(' · ') }));
  return (ficha?.[lista] ?? []).map((x, i) => ({ clave: i, nombre: textoFila[lista](x)[0], resto: textoFila[lista](x)[1] }));
}

function Fila({ fila, volver = null }) {
  const dentro = (
    <>
      <b>{fila.nombre}</b>
      <svg className={`visto ${fila.gris ? 'gris' : ''}`} width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 7.5 5.5 10.5 11.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>{fila.resto}</span>
    </>
  );
  return <li>{fila.abrir ? <button type="button" className="fila-corta" data-accion="ver-detalle" onClick={() => fila.abrir(volver)}>{dentro}</button> : <div className="fila-corta">{dentro}</div>}</li>;
}

export function ListaCorta({ lista, residenteId }) {
  const filas = filasDe(lista, residenteId);
  if (!filas.length) return <p><span className="sin-dato">Sin registrar</span></p>;
  const muchas = filas.length > maximo;
  return (
    <>
      <ul className="filas-cortas">{filas.slice(0, muchas ? primeras : undefined).map(f => <Fila key={f.clave} fila={f} />)}</ul>
      {muchas && <button type="button" className="link ver-todas" data-accion={`todas-${lista}`} onClick={() => abrirClinico('lista-ficha', { lista, residenteId })}>Ver {lista === 'familiares' ? 'los' : 'las'} {filas.length}</button>}
    </>
  );
}

// ocupa el alto que queda libre: si no entran todas, se pasa con las flechas
// (en una columna angosta cada fila sale en dos lineas)
export function ListaPorPaginas({ lista, residenteId }) {
  const caja = useRef(null);
  const [caben, setCaben] = useState(8);
  const [pagina, setPagina] = useState(0);
  useLayoutEffect(() => {
    const medir = () => setCaben(Math.max(3, Math.floor(caja.current.clientHeight / (caja.current.clientWidth > 420 ? 41 : 51))));
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(caja.current);
    return () => observador.disconnect();
  }, []);
  const filas = filasDe(lista, residenteId);
  const paginas = Math.max(1, Math.ceil(filas.length / caben));
  const cual = Math.min(pagina, paginas - 1);
  const desde = cual * caben;
  return (
    <>
      <div className="lista-paginas" ref={caja}>
        {filas.length ? <ul className="filas-cortas">{filas.slice(desde, desde + caben).map(f => <Fila key={f.clave} fila={f} />)}</ul> : <p><span className="sin-dato">Sin registrar</span></p>}
      </div>
      <div className="lista-flechas">
        {paginas > 1 && (
          <>
            <span>{desde + 1} a {Math.min(desde + caben, filas.length)} de {filas.length}</span>
            <button type="button" className="link" data-accion={`todas-${lista}`} onClick={() => abrirClinico('lista-ficha', { lista, residenteId })}>Buscar</button>
            <button type="button" className="btn-volver" aria-label="Anteriores" disabled={!cual} onClick={() => setPagina(cual - 1)}>‹</button>
            <button type="button" className="btn-volver" aria-label="Siguientes" disabled={cual === paginas - 1} onClick={() => setPagina(cual + 1)}>›</button>
          </>
        )}
      </div>
    </>
  );
}

export function ModalListaFicha({ modal }) {
  const { lista, residenteId } = modal;
  const [texto, setTexto] = useState(modal.texto ?? '');
  const [grupo, setGrupo] = useState(modal.grupo ?? 'Todas');
  const r = estado.residentes.find(x => x.id === residenteId);
  const filas = filasDe(lista, residenteId);
  const grupos = lista === 'enfermedades' ? ['Todas', ...estadosEnfermedad.filter(e => filas.some(f => f.grupo === e))] : [];
  const buscado = sinTildes(texto.trim());
  const hay = filas.filter(f => (grupo === 'Todas' || f.grupo === grupo) && sinTildes([f.nombre, f.texto, typeof f.resto === 'string' && f.resto].filter(Boolean).join(' ')).includes(buscado));
  const volver = () => abrirClinico('lista-ficha', { lista, residenteId, texto, grupo });
  return (
    <Fondo>
      <div className="modal modal-medio modal-fijo" role="dialog" aria-label={titulos[lista]}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={`${titulos[lista]} (${filas.length})`} subtitulo={r && `${nombreCompleto(r)} · ${r.casa}`} />
        <div className="modal-cuerpo">
          <div className="campo"><input type="search" id="buscar-lista" autoComplete="off" aria-label="Buscar en la lista" placeholder="Buscar" value={texto} onChange={e => setTexto(e.target.value)} /></div>
          {grupos.length > 2 && (
            <div className="clases-atencion" role="group" aria-label="Cómo está">
              {grupos.map(g => <button key={g} type="button" className={g === grupo ? 'activo' : ''} aria-pressed={g === grupo} onClick={() => setGrupo(g)}>{g}</button>)}
            </div>
          )}
          <ul className="filas-cortas">{hay.map(f => <Fila key={f.clave} fila={f} volver={volver} />)}</ul>
          {!hay.length && <p className="sin-dato">No se encontró nada</p>}
        </div>
      </div>
    </Fondo>
  );
}
