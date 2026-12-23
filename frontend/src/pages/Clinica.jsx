// Historial clínico: la lista de niños y el expediente de cada uno
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useEstado } from '../estado.js';
import { cambiar, cargarDatosDesdeDB } from '../acciones.js';
import { abrirClinico, cargarRegistros, descargarExcelFicha, descargarExcelNinos, fichaDe, useAlDia, verFicha } from '../accionesClinica.js';
import {
  citasPendientes, estadoAlergias, estadoVence, fechaCorta, filtrarNinos, gruposNinos, haceCuanto, historialSignos, isoDe, listasFicha, textoEdad, textoHora, todasLasAlergias,
} from '../logica/clinica.js';
import { iniciales } from '../logica/comunes.js';
import { nombreCompleto, nombreCorto } from '../logica/roperia.js';
import { tamanosTabla } from '../logica/paginas.js';
import { IconoAgenda, IconoSigno } from '../assets/iconos.jsx';
import { Encabezado, Paginacion, usePaginacion } from '../components/Comunes.jsx';
import { Clase, Fecha, FilaEpisodio, FilaMedicamento, TarjetaConsulta } from '../components/Clinica.jsx';
import { BotonExcel } from './Historial.jsx';
import { filasDe, ListaCorta, ListaPorPaginas } from '../components/ListaFicha.jsx';

const SinDato = ({ children = 'Sin registrar' }) => <span className="sin-dato">{children}</span>;
const Avatar = ({ r, grande }) => <span className={`avatar-nino ${grande ? 'grande' : ''}`} aria-hidden="true">{iniciales(nombreCorto(r.nombre, r.apellidos))}</span>;

// ---------- lista ----------
function Alergias({ ficha }) {
  if (!ficha) return <span className="pastilla gris">Sin ficha</span>;
  const cual = estadoAlergias(ficha);
  const todas = todasLasAlergias(ficha);
  // en el celular no entran los nombres
  if (cual === 'tiene') return <span className="pastilla rojo"><span className="en-ancho">{todas.join(', ')}</span><span className="en-celular">{todas.length === 1 ? '1 alergia' : `${todas.length} alergias`}</span></span>;
  return cual === 'ninguna' ? <span className="pastilla verde">Sin alergias</span> : <span className="pastilla naranja">Falta preguntar<span className="en-celular"> alergias</span></span>;
}

// las dos primeras y cuantas mas tiene
function queTiene(ficha) {
  const nombres = (ficha?.enfermedades ?? []).filter(e => e.estado !== 'Ya se curó').map(e => e.nombre);
  return nombres.length > 3 ? `${nombres.slice(0, 2).join(', ')} y ${nombres.length - 2} más` : nombres.join(', ');
}

const resumen = [
  ['sinFicha', 'Sin ficha', 'gris'], ['alergias', 'Con alergias', 'rojo'], ['documentos', 'Por renovar', 'naranja'], ['citas', 'Cita en 7 días', 'azul'],
];

// al tocar uno se filtra la lista
function Resumen({ grupos, elegido, sinCitas }) {
  return (
    <div className="clinica-resumen" role="group" aria-label="Filtrar por">
      {resumen.map(([clave, titulo, color]) => (
        <button key={clave} type="button" data-grupo={clave} className={clave === elegido ? 'elegido' : ''} aria-pressed={clave === elegido}
          disabled={!grupos[clave].length && clave !== elegido} onClick={() => cambiar(e => (e.clinica.grupo = clave === elegido ? null : clave))}>
          <b className={color}>{clave === 'citas' && sinCitas ? '—' : grupos[clave].length}</b>{titulo}
        </button>
      ))}
    </div>
  );
}

function Lista({ estado }) {
  const { casa, grupo } = estado.clinica;
  const fichas = new Map(estado.fichas.map(f => [f.residenteId, f]));
  const citas = citasPendientes(estado.citas ?? []);
  const casas = [...new Set(estado.residentes.map(r => r.casa))];
  const grupos = gruposNinos(estado.residentes, fichas, estado.citas ?? []);
  const lista = filtrarNinos(grupo ? grupos[grupo].map(x => x.r) : estado.residentes, { casa, texto: estado.busqueda });
  const pagina = usePaginacion('clinica', lista, tamanosTabla, JSON.stringify([casa, grupo, estado.busqueda]));

  return (
    <>
      <Encabezado titulo="Historial clínico" contador={estado.residentes.length} extra={<><BotonExcel hay={lista.length > 0} titulo="Descargar en Excel los niños que se ven" accion="descargar-ninos" descargar={() => descargarExcelNinos(lista)} /><button type="button" className="btn btn-verde" data-accion="agregar-nino" onClick={() => abrirClinico('residente', { residenteId: null })}>+ Agregar niño</button></>} />
      <Resumen grupos={grupos} elegido={grupo} sinCitas={!estado.citas} />
      <div className="tabla">
        <div className="tabla-header barra-tabla tallas-barra">
          <span className="barra-tabla-resumen"><b>{lista.length}</b> de {estado.residentes.length}{grupo && <> <button type="button" className="link" data-accion="quitar-grupo" onClick={() => cambiar(e => (e.clinica.grupo = null))}>Ver todos</button></>}</span>
          {casas.length > 1 && (
            <div className="filtros tallas-grupos" role="group" aria-label="Grupo">
              {['Todas', ...casas].map(c => (
                <button key={c} type="button" className={c === casa ? 'activo' : ''} aria-pressed={c === casa} onClick={() => cambiar(e => (e.clinica.casa = c))}>{c}</button>
              ))}
            </div>
          )}
        </div>
        <div className="clinica-fila fila-titulos"><span>NIÑO</span><span>ALERGIAS</span><span>ENFERMEDADES</span><span>PRÓXIMA CITA</span></div>
        {pagina.visibles.map(r => {
          const ficha = fichas.get(r.id);
          const cita = citas.find(c => c.residenteId === r.id);
          return (
            <button key={r.id} type="button" className="clinica-fila fila-boton" data-accion="ver-ficha" onClick={() => verFicha(r.id)}>
              <span className="clinica-nino">
                <Avatar r={r} />
                <span><b title={nombreCompleto(r)}>{nombreCorto(r.nombre, r.apellidos)}</b><small>{[r.casa, textoEdad(ficha?.nacimiento), grupo === 'documentos' && `renovar ${grupos.documentos.find(x => x.r === r)?.detalle}`].filter(Boolean).join(' · ')}</small></span>
              </span>
              <span className="clinica-alergias"><Alergias ficha={ficha} /></span>
              <span className="clinica-diagnosticos">{queTiene(ficha)}</span>
              <span className="clinica-cita">{cita && <><span className="en-celular">Cita </span>{fechaCorta(cita.fecha)}<small>{cita.especialidad || cita.motivo}</small></>}</span>
            </button>
          );
        })}
        {lista.length === 0 && <div className="vacio">{estado.residentes.length ? 'Nadie con esos filtros' : 'Todavía no hay niños: agrega el primero con "+ Agregar niño"'}</div>}
        <Paginacion control={pagina.control} nombre="niños" />
      </div>
    </>
  );
}

// ---------- expediente ----------
function Cuadro({ titulo, accion, textoAccion = 'Editar', alTocar, children, clase = '' }) {
  return (
    <section className={`cuadro-clinico ${clase}`}>
      <header><h2>{titulo}</h2>{alTocar && <button type="button" className="link" data-accion={accion} onClick={alTocar}>{textoAccion}</button>}</header>
      {children}
    </section>
  );
}

const Volver = () => (
  <button type="button" className="btn-volver" data-accion="volver-clinica" aria-label="Todos los niños" title="Todos los niños" onClick={() => verFicha(null)}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>
);
const NuevaAtencion = ({ r }) => <button type="button" className="btn btn-verde" data-accion="nueva-atencion" onClick={() => abrirClinico('visita', { residenteId: r.id })}>+ Nueva atención</button>;

// quien es y a que es alergico
function Barra({ r, ficha }) {
  const cual = estadoAlergias(ficha);
  return (
    <div className="expediente-barra">
      <Volver />
      <Avatar r={r} />
      <div className="expediente-nombre"><h1><span className="en-ancho">{nombreCompleto(r)}</span><span className="en-celular">{nombreCorto(r.nombre, r.apellidos)}</span></h1><small>{[r.casa, textoEdad(ficha?.nacimiento)].filter(Boolean).join(' · ')}</small></div>
      <span className={`expediente-alergias ${{ tiene: 'rojo', ninguna: 'verde', falta: 'naranja' }[cual]}`}>
        {cual === 'tiene' ? <><b>ALERGIAS</b> {todasLasAlergias(ficha).join(' · ')}</> : cual === 'ninguna' ? 'Sin alergias conocidas' : 'Alergias: falta preguntar'}
      </span>
      <NuevaAtencion r={r} />
    </div>
  );
}

// el nombre ya esta en sus datos: la barra sale recien cuando se deja de ver
function BarraAlBajar(datos) {
  const [seVe, setSeVe] = useState(true);
  useEffect(() => {
    const observador = new IntersectionObserver(([x]) => setSeVe(x.isIntersecting || x.boundingClientRect.top > 100), { rootMargin: '-80px 0px 0px 0px' });
    observador.observe(document.querySelector('.perfil-nino'));
    return () => observador.disconnect();
  }, []);
  return (
    <>
      <div className="barra-al-bajar">{!seVe && <Barra {...datos} />}</div>
      <div className="expediente-arriba"><Volver /><BotonExcel hay={datos.listo} titulo="Descargar su ficha en Excel" accion="descargar-ficha" descargar={() => descargarExcelFicha(datos.r)} /><NuevaAtencion r={datos.r} /></div>
    </>
  );
}

function Documento({ titulo, doc }) {
  const vence = estadoVence(doc?.vence);
  return (
    <div>
      <dt>{titulo}</dt>
      <dd>
        {doc?.numero || (!vence && <SinDato />)}
        {vence && <small>Vence {fechaCorta(doc.vence)} <span className={`pastilla ${vence.color}`}>{vence.texto}</span></small>}
      </dd>
    </div>
  );
}

function Perfil({ r, ficha, editar, registros }) {
  const { fotosDni = [], referencias = [] } = registros ?? {};
  const verDni = () => (fotosDni.length ? abrirClinico('ver-hoja', { registro: fotosDni[0] }) : abrirClinico('hoja', { residenteId: r.id, dni: true }));
  const agregarReferencia = <button type="button" className="link foto-dni" data-accion="agregar-referencia" onClick={() => abrirClinico('referencia', { residenteId: r.id })}>+ Agregar</button>;
  return (
    <Cuadro titulo="Datos personales" accion="editar-datos" alTocar={() => editar('datos')}>
      <div className="perfil-nino">
        <Avatar r={r} grande />
        <div><b>{nombreCompleto(r)}</b><small>{ficha?.nacimiento ? `${fechaCorta(ficha.nacimiento)} · ${textoEdad(ficha.nacimiento)}` : 'Sin fecha de nacimiento'}</small></div>
      </div>
      <dl className="ficha-datos">
        <div><dt>Grupo</dt><dd>{r.casa}</dd></div>
        <div className="solo-celular"><dt>Alergias</dt><dd className={`alergias-${estadoAlergias(ficha)}`}>{{ tiene: todasLasAlergias(ficha).join(', '), ninguna: 'No tiene', falta: 'Falta preguntar' }[estadoAlergias(ficha)]}</dd></div>
        <div><dt>Sexo</dt><dd>{ficha?.sexo || <SinDato />}</dd></div>
        <div><dt>DNI</dt><dd>{ficha?.dni || <SinDato />}{registros && <button type="button" className="link foto-dni" data-accion="foto-dni" onClick={verDni}>{fotosDni.length ? 'Ver foto' : '+ Foto'}</button>}</dd></div>
        <div><dt>Sangre</dt><dd>{ficha?.sangre || <SinDato />}</dd></div>
        <Documento titulo="Certificado" doc={ficha?.certificado} />
        <Documento titulo="CONADIS" doc={ficha?.conadis} />
        {registros && (
          <div>
            <dt>Referencia</dt>
            <dd>
              {referencias.slice(0, 2).map((x, i) => (
                <div key={x.id} className="referencia">
                  <button type="button" className="dato-boton" data-accion="editar-referencia" title="Ver o cambiar" onClick={() => abrirClinico('referencia', { registro: x })}>{x.especialidad}</button>
                  {i === 0 && agregarReferencia}
                  <small>{x.lugar}</small>
                  <small>{fechaCorta(x.fecha)} · {haceCuanto(x.fecha)}</small>
                </div>
              ))}
              {!referencias.length && <><SinDato />{agregarReferencia}</>}
              {referencias.length > 2 && <button type="button" className="link" data-accion="todas-referencias" onClick={() => abrirClinico('lista-clinica', { lista: 'referencias', residenteId: r.id })}>Ver las {referencias.length}</button>}
            </dd>
          </div>
        )}
      </dl>
    </Cuadro>
  );
}

function Signos({ registros, residenteId }) {
  const [abierto, setAbierto] = useState(null);
  return (
    <Cuadro titulo="Últimos signos vitales" clase="cuadro-signos" accion="agregar-signos" textoAccion="+ Agregar" alTocar={() => abrirClinico('signos', { residenteId })}>
      {historialSignos(registros).map(({ clave, nombre, unidad, datos }) => {
        const [ultimo, ...antes] = datos;
        const ver = abierto === clave;
        return (
          <div key={clave} className={`signo signo-${clave}`}>
            <button type="button" disabled={!antes.length} aria-expanded={ver} data-signo={clave} onClick={() => setAbierto(ver ? null : clave)}>
              <IconoSigno signo={clave} />
              <span>{nombre}{ultimo && <small>{fechaCorta(ultimo.fecha)}</small>}</span>
              {ultimo ? <span className="signo-valor"><b>{ultimo.valor}</b> {unidad}</span> : <SinDato>—</SinDato>}
              <svg className="signo-flecha" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            </button>
            {ver && <ul>{antes.slice(0, 6).map((d, i) => <li key={i}><span>{fechaCorta(d.fecha)}</span><b>{d.valor} {unidad}</b></li>)}</ul>}
          </div>
        );
      })}
      {registros.signos.length > 0 && (
        <button type="button" className="link cuadro-pie" data-accion="corregir-signos" onClick={() => abrirClinico('signos', { registro: registros.signos[0] })}>Corregir la última toma</button>
      )}
    </Cuadro>
  );
}

const iconosParte = {
  alergias: 'M12 4 2.8 20h18.4zM12 10v4.5M12 17.2v.1', enfermedades: 'M3 12h4l2.5-6.5 4 13 2.5-6.5h5', operaciones: 'M3 19V6M3 15.5h18V19M21 15.5v-2a3.5 3.5 0 0 0-3.5-3.5H10v5.5M6.5 12.5v-1',
  consultas: 'M6 3.5v5a4 4 0 0 0 8 0v-5M10 12.5V15a5 5 0 0 0 10 0v-2.5M20 12.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z', hojas: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M10 12h5M10 16h5',
  terapias: 'M4 9.5v5M7 7v10M17 7v10M20 9.5v5M7 12h10', vacunas: 'M17.5 3 21 6.5M19 5l-3.5 3.5M12 5.5l6.5 6.5M16.5 10 8.5 18H6v-2.5l8-8M6 18l-3 3',
  familiares: 'M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.5c1.6.7 2.7 2.2 3 4.5',
};

function Parte({ titulo, icono, accion, textoAccion = 'Editar', alTocar, children }) {
  return (
    <section className="antecedentes-parte">
      <header>
        <h3><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconosParte[icono]} /></svg>{titulo}</h3>
        <button type="button" className="link" data-accion={accion} aria-label={`${textoAccion}: ${titulo}`} onClick={alTocar}>{textoAccion}</button>
      </header>
      {children}
    </section>
  );
}

function ParteLista({ clave, ficha, editar }) {
  return (
    <Parte titulo={listasFicha[clave].titulo} icono={clave} accion={`editar-${clave}`} textoAccion={ficha?.[clave].length ? 'Editar' : '+ Agregar'} alTocar={() => editar(clave)}>
      <ListaCorta lista={clave} residenteId={ficha?.residenteId} />
    </Parte>
  );
}

function CuadroAlergias({ ficha }) {
  const cual = estadoAlergias(ficha);
  if (cual !== 'tiene') return <p className={`caja-alergias ${cual === 'ninguna' ? 'verde' : 'naranja'}`}>{cual === 'ninguna' ? 'No tiene alergias conocidas' : 'Falta preguntar si tiene alergias'}</p>;
  return (
    <div className="caja-alergias rojo">
      {[['A medicamentos', ficha.alergias], ['Otras alergias', ficha.otrasAlergias]].map(([titulo, lista]) => lista.length > 0 && <div key={titulo}><b>{titulo}</b><ul>{lista.map(a => <li key={a}>{a}</li>)}</ul></div>)}
    </div>
  );
}

// en la computadora: un tema a la vez, para que el cuadro no crezca
const temas = [
  ['enfermedades', 'Enfermedades', 'enfermedad'], ['consultas', 'Consultas', 'consulta'], ['operaciones', 'Operaciones', 'operación'], ['hojas', 'Análisis', 'análisis'], ['terapias', 'Terapias', 'terapias'], ['vacunas', 'Vacunas', 'vacunas'], ['familiares', 'Familiares', 'familiares'],
];
function AntecedentesPestanas({ r, ficha, editar, tema, setTema }) {
  const cuantas = lista => filasDe(lista, r.id).length;
  const agregar = {
    enfermedades: () => abrirClinico('enfermedad', { residenteId: r.id, ficha }),
    consultas: () => abrirClinico('visita', { residenteId: r.id }),
    operaciones: () => abrirClinico('visita', { residenteId: r.id, clase: 'Operación' }),
    hojas: () => abrirClinico('hoja', { residenteId: r.id, clase: 'Análisis' }),
  }[tema];
  const nombre = temas.find(([t]) => t === tema)[2];
  return (
    <Cuadro titulo="Antecedentes" clase="antecedentes-pestanas">
      <Parte titulo="Alergias" icono="alergias" accion="editar-alergias" alTocar={() => editar('alergias')}><CuadroAlergias ficha={ficha} /></Parte>
      <div className="pestanas" role="group" aria-label="Qué antecedentes ver">
        {temas.map(([t, texto]) => <button key={t} type="button" data-tema={t} className={t === tema ? 'activo' : ''} aria-pressed={t === tema} onClick={() => setTema(t)}>{texto} <small>{cuantas(t)}</small></button>)}
      </div>
      <button type="button" className="link agregar-tema" data-accion={agregar ? `agregar-${tema}` : `editar-${tema}`} onClick={agregar ?? (() => editar(tema))}>{agregar || !cuantas(tema) ? '+ Agregar' : 'Editar'} {nombre}</button>
      <ListaPorPaginas key={tema} lista={tema} residenteId={r.id} />
    </Cuadro>
  );
}

function Medicamentos({ medicamentos, residenteId }) {
  const activos = medicamentos.filter(m => !m.hasta);
  const antes = medicamentos.length - activos.length;
  return (
    <Cuadro titulo="Medicamentos activos" accion="agregar-medicamento" textoAccion="+ Agregar" alTocar={() => abrirClinico('medicamento', { residenteId })}>
      {activos.slice(0, 3).map(m => <FilaMedicamento key={m.id} m={m} />)}
      {!activos.length && <p><SinDato>No toma medicamentos</SinDato></p>}
      {(activos.length > 3 || antes > 0) && <button type="button" className="link cuadro-pie" data-accion="todos-medicamentos" onClick={() => abrirClinico('lista-clinica', { lista: 'medicamentos', residenteId })}>{activos.length > 3 ? `Ver los ${medicamentos.length}` : `Ver anteriores (${antes})`}</button>}
    </Cuadro>
  );
}

function Episodios({ episodios, residenteId }) {
  const desde = isoDe(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
  const delMes = episodios.filter(e => e.fecha >= desde).length;
  return (
    <Cuadro titulo="Convulsiones y espasmos" accion="agregar-episodio" textoAccion="+ Registrar" alTocar={() => abrirClinico('episodio', { residenteId })}>
      {episodios.length > 0 && <p className="episodios-mes"><b>{delMes}</b> en los últimos 30 días</p>}
      {episodios.slice(0, 2).map(e => <FilaEpisodio key={e.id} e={e} />)}
      {!episodios.length && <p><SinDato>Sin episodios registrados</SinDato></p>}
      {episodios.length > 2 && <button type="button" className="link cuadro-pie" data-accion="todos-episodios" onClick={() => abrirClinico('lista-clinica', { lista: 'episodios', residenteId })}>Ver los {episodios.length}</button>}
    </Cuadro>
  );
}

// arriba la proxima cita y debajo las ultimas consultas; el resto se abre en una ventana
function Consultas({ visitas, citas, residenteId }) {
  const [verCitas, setVerCitas] = useState(false);
  const proximas = citasPendientes((citas ?? []).filter(c => c.residenteId === residenteId));
  return (
    <Cuadro titulo="Atenciones médicas" accion="agregar-cita" textoAccion="+ Agendar cita" alTocar={() => abrirClinico('cita', { residenteId })}>
      <h3 className="cuadro-subtitulo">Próxima cita</h3>
      {proximas.slice(0, verCitas ? undefined : 1).map(c => (
        <button key={c.id} type="button" className="consulta-tarjeta cita" data-accion="editar-cita" onClick={() => abrirClinico('cita', { registro: c })}>
          <Fecha iso={c.fecha} />
          <span><span className="consulta-titulo"><b>{c.motivo}</b><span className="clases-de"><Clase clase={c.clase} /></span></span><small>{[textoHora(c.hora), c.doctor, c.especialidad].filter(Boolean).join(' · ')}</small></span>
        </button>
      ))}
      {proximas.length > 1 && <button type="button" className="link cuadro-pie" data-accion="ver-citas" onClick={() => setVerCitas(!verCitas)}>{verCitas ? 'Ver solo la próxima' : `Ver las ${proximas.length} citas`}</button>}
      {!proximas.length && <p className="sin-citas"><IconoAgenda /> {citas ? 'No tiene citas agendadas.' : 'Las citas no cargaron.'}</p>}
      <h3 className="cuadro-subtitulo">Últimas atenciones</h3>
      {visitas.slice(0, 3).map(v => <TarjetaConsulta key={v.id} v={v} corta />)}
      {!visitas.length && <p><SinDato>Todavía no hay atenciones</SinDato></p>}
      {visitas.length > 3 && <button type="button" className="link cuadro-pie" data-accion="todas-atenciones" onClick={() => abrirClinico('lista-clinica', { lista: 'visitas', residenteId })}>Ver las {visitas.length} atenciones</button>}
    </Cuadro>
  );
}

function SinCargar({ fallo, reintentar }) {
  return <div className="vacio">{fallo ? <>No se pudo cargar. <button type="button" className="link" data-accion="volver-a-cargar" onClick={reintentar}>Volver a cargar</button></> : 'Cargando…'}</div>;
}

// en cuantas columnas entra la ficha: depende de lo que deja libre el menu, no de la pantalla
function useColumnas() {
  const marco = useRef(null);
  const [cuantas, setCuantas] = useState(3);
  useLayoutEffect(() => {
    const medir = () => {
      const ancho = marco.current.clientWidth;
      setCuantas(ancho > 1080 ? 3 : ancho > 740 ? 2 : 1);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(marco.current);
    return () => observador.disconnect();
  }, []);
  return [marco, cuantas];
}

const repartos = {
  3: [['datos', 'signos'], ['antecedentes'], ['atenciones', 'medicamentos', 'episodios']],
  2: [['datos', 'atenciones', 'medicamentos', 'episodios'], ['antecedentes', 'signos']],
};
// en el celular, una parte a la vez
const partesCelular = [
  ['Datos', ['datos', 'signos']], ['Antecedentes', ['antecedentes']], ['Atenciones', ['atenciones']], ['Medicamentos', ['medicamentos']], ['Convulsiones', ['episodios']],
];

function Expediente({ r, estado }) {
  const ficha = fichaDe(r.id);
  const { registros, fallo } = estado.clinica;
  const [marco, columnas] = useColumnas();
  const [parte, setParte] = useState('Datos');
  const [tema, setTema] = useState('enfermedades');
  const columnasDe = repartos[columnas] ?? [partesCelular.find(([p]) => p === parte)[1]];
  const editar = cual => abrirClinico('ficha', { residenteId: r.id, parte: cual, ficha });
  const cuadros = {
    datos: <Perfil r={r} ficha={ficha} editar={editar} registros={registros} />,
    signos: registros && <Signos registros={registros} residenteId={r.id} />,
    antecedentes: columnas > 1 ? <AntecedentesPestanas r={r} ficha={ficha} editar={editar} tema={tema} setTema={setTema} /> : (
      <Cuadro titulo="Antecedentes">
        <Parte titulo="Alergias" icono="alergias" accion="editar-alergias" alTocar={() => editar('alergias')}><CuadroAlergias ficha={ficha} /></Parte>
        <Parte titulo="Enfermedades" icono="enfermedades" accion="agregar-enfermedad" textoAccion="+ Agregar" alTocar={() => abrirClinico('enfermedad', { residenteId: r.id, ficha })}><ListaCorta lista="enfermedades" residenteId={r.id} /></Parte>
        {registros && <Parte titulo="Consultas y emergencias" icono="consultas" accion="agregar-consulta" textoAccion="+ Agregar" alTocar={() => abrirClinico('visita', { residenteId: r.id })}><ListaCorta lista="consultas" residenteId={r.id} /></Parte>}
        {registros && <Parte titulo="Operaciones y hospitalizaciones" icono="operaciones" accion="agregar-operacion" textoAccion="+ Agregar" alTocar={() => abrirClinico('visita', { residenteId: r.id, clase: 'Operación' })}><ListaCorta lista="operaciones" residenteId={r.id} /></Parte>}
        {registros && <Parte titulo="Análisis y otros" icono="hojas" accion="agregar-hoja" textoAccion="+ Agregar" alTocar={() => abrirClinico('hoja', { residenteId: r.id, clase: 'Análisis' })}><ListaCorta lista="hojas" residenteId={r.id} /></Parte>}
        <ParteLista clave="terapias" ficha={ficha} editar={editar} />
        <ParteLista clave="vacunas" ficha={ficha} editar={editar} />
        <Parte titulo="Antecedentes familiares" icono="familiares" accion="editar-familiares" textoAccion={ficha?.familiares.length ? 'Editar' : '+ Agregar'} alTocar={() => editar('familiares')}>
          <ListaCorta lista="familiares" residenteId={r.id} />
        </Parte>
      </Cuadro>
    ),
    atenciones: registros ? <Consultas visitas={registros.visitas} citas={estado.citas} residenteId={r.id} /> : <SinCargar fallo={fallo} reintentar={() => cargarRegistros()} />,
    medicamentos: registros && <Medicamentos medicamentos={registros.medicamentos} residenteId={r.id} />,
    episodios: registros && <Episodios episodios={registros.episodios} residenteId={r.id} />,
  };
  return (
    <div className="expediente-marco" ref={marco}>
      {/* en el celular, solo Datos muestra el nombre: en las otras partes la barra va siempre */}
      {columnas > 1 || parte === 'Datos' ? <BarraAlBajar key={columnas} r={r} ficha={ficha} listo={!!registros} /> : <Barra r={r} ficha={ficha} />}
      {columnas === 1 && (
        <div className="partes-celular" role="group" aria-label="Qué ver">
          {partesCelular.map(([p]) => <button key={p} type="button" className={p === parte ? 'activo' : ''} aria-pressed={p === parte} onClick={e => { setParte(p); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' }); }}>{p}</button>)}
        </div>
      )}
      <div className={`expediente en-${columnas}`}>
        {columnasDe.map((nombres, i) => (
          <div key={i} className="expediente-columna">{nombres.map(n => <Fragment key={n}>{cuadros[n] || (columnas === 1 && n !== 'signos' && <SinCargar fallo={fallo} reintentar={() => cargarRegistros()} />)}</Fragment>)}</div>
        ))}
      </div>
    </div>
  );
}

export function Clinica() {
  const estado = useEstado();
  useAlDia();
  // sin las fichas no se muestra nada: pareceria que nadie tiene alergias
  if (!estado.fichas) return <><Encabezado titulo="Historial clínico" /><SinCargar fallo reintentar={() => cargarDatosDesdeDB()} /></>;
  const r = estado.residentes.find(x => x.id === estado.clinica.residenteId);
  return r ? <Expediente key={r.id} r={r} estado={estado} /> : <Lista estado={estado} />;
}
