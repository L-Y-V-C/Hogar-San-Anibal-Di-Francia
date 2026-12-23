// ventanas del historial clínico y de la agenda
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { estado } from '../estado.js';
import { largos } from '../validacion.js';
import {
  abrirClinico, borrarRegistro, guardarEnfermedad, guardarFicha, guardarRegistro, leerCambioDosis, leerCita, leerEpisodio, leerHoja, leerMedicamento, leerReferencia, leerToma, leerVisita, quitarEnfermedad, useMedicamentosActivos,
} from '../accionesClinica.js';
import {
  buscarVisitas, cambiosDosis, clasesAtencion, clasesEpisodio, clasesHoja, colorTipo, conInternado, deReceta, duracion, especialidades, esPdf, estadoAlergias, estadosCita, estadosEnfermedad, familia, fechaCorta, fechaVisita, haceCuanto, historialSignos, internado, isoDe, leerCantidad, listasFicha, marcarClase, porMes, problemasFamilia, resumenEnfermedad, sexos, signosVitales, textoCantidad, textoClases, textoDuracion, textoHora, textoReceta, tipoDe, tiposEnfermedad, tiposSangre, titulosAtencion, todasLasAlergias, yaLoToma,
} from '../logica/clinica.js';
import { getArchivoAPI } from '../servicios/api.js';
import { casasSugeridas, etiquetasNinos, nombreCompleto, opcionesPorCasa } from '../logica/roperia.js';
import { IconoAgenda, IconoBorrar, IconoClinica, IconoSigno } from '../assets/iconos.jsx';
import { useFormulario, CampoNumero, Fondo, Cabecera, Botones, MensajeError } from './Formulario.jsx';
import { Desplegable } from './Desplegable.jsx';
import { Sugerido } from './Sugerido.jsx';
import { CampoFecha, CampoHora } from './Fecha.jsx';

const hoy = () => isoDe(new Date());
const ninoDe = id => estado.residentes.find(r => r.id === id);

// ---------- piezas ----------
function Campo({ id, titulo, ayuda, children, ...resto }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{titulo}</label>
      {children ?? <input id={id} name={id} type="text" autoComplete="off" {...resto} />}
      {ayuda && <small>{ayuda}</small>}
    </div>
  );
}

function CampoTexto({ id, titulo, inicial, ejemplo, ayuda, filas = 3 }) {
  return (
    <Campo id={id} titulo={titulo} ayuda={ayuda}>
      <textarea id={id} name={id} rows={filas} maxLength={largos.textoClinico} defaultValue={inicial} placeholder={ejemplo} />
    </Campo>
  );
}

function Elegir({ id, titulo, inicial = '', opciones, buscar }) {
  const [valor, setValor] = useState(inicial);
  return <Campo id={id} titulo={titulo}><Desplegable id={id} name={id} valor={valor} onChange={setValor} opciones={opciones} buscar={buscar} /></Campo>;
}

function FechaYHora({ registro, futura = false }) {
  return (
    <>
      <Campo id="fecha" titulo="FECHA"><CampoFecha id="fecha" max={futura ? undefined : hoy()} inicial={registro?.fecha ?? hoy()} /></Campo>
      <Campo id="hora" titulo="HORA (OPCIONAL)"><CampoHora id="hora" inicial={registro?.hora} ahora={!futura} /></Campo>
    </>
  );
}

// se escribe o se elige de las sugeridas
function Especialidad({ inicial }) {
  return (
    <Campo id="especialidad" titulo="ESPECIALIDAD"><Sugerido id="especialidad" opciones={especialidades} maxLength={60} inicial={inicial} placeholder="Ej. Neurología" /></Campo>
  );
}

function CamposSignos({ signos = {}, onAviso }) {
  return (
    <div className="signos-campos">
      {signosVitales.map(([clave, nombre, unidad, decimales]) => (
        <div key={clave} className="campo">
          <label htmlFor={`signo-${clave}`}>{nombre} <span>{unidad}</span></label>
          <CampoNumero id={`signo-${clave}`} decimales={decimales} defaultValue={signos[clave] ?? ''} onAviso={onAviso} />
        </div>
      ))}
    </div>
  );
}

function Borrar({ que = 'registro', alBorrar, f }) {
  const [seguro, setSeguro] = useState(false);
  const borrar = () => alBorrar().catch(err => f.setError(err.message || 'No se pudo borrar: vuelve a intentarlo.'));
  if (!seguro) return <button type="button" className="link link-rojo" data-accion="borrar-registro" onClick={() => setSeguro(true)}>Borrar {que}</button>;
  return (
    <div className="aviso-quitar">
      <span>¿Borrar {que}? No se puede recuperar.</span>
      <button type="button" className="btn btn-blanco" onClick={() => setSeguro(false)}>No</button>
      <button type="button" className="btn btn-rojo" data-accion="confirmar-borrar" onClick={borrar}>Sí, borrar</button>
    </div>
  );
}

// ventana con formulario; leer: valores -> datos del registro
function VentanaRegistro({ modal, tipo, titulo, leer, clase = '', Icono = IconoClinica, textoGuardar = 'Guardar', sinBorrar = false, que, children }) {
  const f = useFormulario();
  const r = ninoDe(modal.registro?.residenteId ?? modal.residenteId);
  return (
    <Fondo>
      <form className={`modal ${clase}`} id={`form-${tipo}`} ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarRegistro(tipo, modal, leer(v)))}>
        <Cabecera codigo={<Icono />} color="verde" titulo={titulo} subtitulo={r ? `${nombreCompleto(r)} · ${r.casa}` : 'Elige el niño'} />
        <div className="modal-cuerpo">
          {children(f)}
          {modal.registro && !sinBorrar && <Borrar que={que} alBorrar={() => borrarRegistro(tipo, modal.registro)} f={f} />}
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar={textoGuardar} enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// ---------- ficha, por partes ----------
function DatosDocumento({ id, titulo, inicial }) {
  return (
    <fieldset className="grupo-campos">
      <legend>{titulo}</legend>
      <div className="dos-columnas">
        <Campo id={`${id}-numero`} titulo="NÚMERO" maxLength={largos.numeroDocumento} defaultValue={inicial?.numero} />
        <Campo id={`${id}-vence`} titulo="VENCE"><CampoFecha id={`${id}-vence`} inicial={inicial?.vence} /></Campo>
      </div>
    </fieldset>
  );
}

function ParteDatos({ ficha, r, fotos, setFotos, ocupado }) {
  // si se abrio desde Inicio, sus registros no estan cargados
  const [referencias] = useState(estado.clinica.residenteId === r.id ? estado.clinica.registros?.referencias : null);
  const referencia = referencias?.[0];
  const { registros } = estado.clinica;
  const campoFotos = (cual, registro, titulo) => <CampoFotos chico id={`fotos-${cual}`} titulo={titulo} registro={registro} fotos={fotos[cual]} setFotos={x => setFotos(antes => ({ ...antes, [cual]: x }))} ocupado={ocupado} />;
  return (
    <>
      <div className="dos-columnas">
        <Campo id="nombre" titulo="NOMBRES" maxLength={largos.nombreResidente} defaultValue={r.nombre} />
        <Campo id="apellidos" titulo="APELLIDOS" maxLength={largos.apellidosResidente} defaultValue={r.apellidos} />
      </div>
      <div className="dos-columnas">
        <Elegir id="casa" titulo="GRUPO" inicial={r.casa} opciones={[...new Set([...casasSugeridas, r.casa])].map(c => [c, c])} />
        <Campo id="nacimiento" titulo="FECHA DE NACIMIENTO"><CampoFecha id="nacimiento" max={hoy()} inicial={ficha?.nacimiento} /></Campo>
        <Elegir id="sexo" titulo="SEXO" inicial={ficha?.sexo} opciones={[['', 'Sin registrar'], ...sexos.map(s => [s, s])]} />
        <Elegir id="sangre" titulo="TIPO DE SANGRE" inicial={ficha?.sangre} opciones={[['', 'No se sabe'], ...tiposSangre.map(t => [t, t])]} />
        <Campo id="dni" titulo="DNI" inputMode="numeric" maxLength={largos.dni} defaultValue={ficha?.dni} />
        {referencias && campoFotos('dni', registros?.fotosDni[0], 'FOTO DEL DNI')}
      </div>
      <DatosDocumento id="certificado" titulo="Certificado de discapacidad" inicial={ficha?.certificado} />
      <DatosDocumento id="conadis" titulo="Carnet CONADIS" inicial={ficha?.conadis} />
      {referencias && (
        <fieldset className="grupo-campos">
          <legend>Hoja de referencia{referencias.length > 1 && ' (la última)'}</legend>
          <div className="dos-columnas">
            <Especialidad inicial={referencia?.especialidad} />
            <Campo id="lugar" titulo="HOSPITAL" maxLength={60} defaultValue={referencia?.lugar} placeholder="Ej. Hospital del Niño" />
            <Campo id="fecha" titulo="CUÁNDO LA DIERON"><CampoFecha id="fecha" max={hoy()} inicial={referencia?.fecha ?? ''} /></Campo>
            {campoFotos('referencia', registros?.referencias[0], 'FOTO O PDF')}
          </div>
        </fieldset>
      )}
    </>
  );
}

function ParteAlergias({ ficha }) {
  const [estadoActual, setEstado] = useState(estadoAlergias(ficha));
  return (
    <>
      <Campo id="alergias-estado" titulo="¿TIENE ALERGIAS?">
        <Desplegable id="alergias-estado" name="alergias-estado" valor={estadoActual} onChange={setEstado}
          opciones={[['falta', 'Falta preguntar'], ['ninguna', 'No tiene alergias conocidas'], ['tiene', 'Sí tiene']]} />
      </Campo>
      {estadoActual === 'tiene' && (
        <>
          <CampoTexto id="alergias" titulo="A MEDICAMENTOS" inicial={ficha?.alergias.join('\n')} ejemplo="Ej. Penicilina" ayuda="Uno en cada línea." />
          <CampoTexto id="otras-alergias" titulo="OTRAS ALERGIAS" inicial={ficha?.otrasAlergias.join('\n')} ejemplo="Ej. Maní, polen, látex" ayuda="Una en cada línea." />
        </>
      )}
    </>
  );
}

// un numero y su unidad: "2 veces al mes"
function Cantidad({ id, titulo, inicial = '', tipo }) {
  const [{ n, cual }, setValor] = useState(() => leerCantidad(inicial, tipo) ?? {});
  // lo que se escribio antes de otra forma se deja como texto
  if (n === undefined) return <Campo id={id} titulo={titulo} maxLength={largos.detalle} defaultValue={inicial} />;
  return (
    <Campo id={id} titulo={titulo}>
      <div className="cantidad-unidad">
        <input id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={n} placeholder="Ej. 2" onChange={e => setValor({ n: e.target.value.replace(/\D/g, ''), cual })} />
        <Desplegable id={`${id}-unidad`} name={`${id}-unidad`} valor={String(cual)} onChange={v => setValor({ n, cual: Number(v) })} opciones={tipo.unidades.map((u, i) => [String(i), u[n === '1' ? 0 : 1]])} />
      </div>
      <input type="hidden" name={id} value={textoCantidad(n, tipo, cual)} />
    </Campo>
  );
}

function Celda({ id, titulo, ejemplo, tipo, valor }) {
  if (tipo === 'fecha') return <Campo id={id} titulo={titulo}><CampoFecha id={id} max={hoy()} inicial={valor} /></Campo>;
  if (tipo?.sugeridas) return <Campo id={id} titulo={titulo}><Sugerido id={id} opciones={tipo.sugeridas} maxLength={largos.detalle} inicial={valor} placeholder={`Ej. ${ejemplo}`} /></Campo>;
  return <Campo id={id} titulo={titulo} maxLength={largos.detalle} defaultValue={valor} placeholder={`Ej. ${ejemplo}`} />;
}

// una linea por cosa. Lo que se quita se puede recuperar hasta que se guarde
function ParteLista({ clave, inicial = [] }) {
  const { otra, columnas } = listasFicha[clave];
  const [filas, setFilas] = useState(() => (inicial.length ? inicial : [{}]).map((datos, n) => ({ n, datos })));
  const cambiarFila = (n, cambio) => setFilas(filas.map(f => (f.n === n ? { ...f, ...cambio } : f)));
  const quitar = (n, fila) => {
    const escrito = [...fila.querySelectorAll('input[name]')].map(i => i.value.trim()).filter(Boolean);
    if (escrito.length) cambiarFila(n, { quitada: escrito.slice(0, 2).join(', ') });
    else setFilas(filas.filter(f => f.n !== n));
  };
  return (
    <div className={`filas-ficha de-${columnas.length}`}>
      <input type="hidden" name="filas" value={filas.filter(f => !f.quitada).map(f => f.n).join()} />
      <div className="fila-ficha titulos" aria-hidden="true">{columnas.map(([c, titulo]) => <span key={c}>{titulo}</span>)}</div>
      {filas.map(({ n, datos, quitada }) => (
        <div key={n}>
          <div className="fila-ficha" hidden={!!quitada}>
            {columnas.map(([c, titulo, ejemplo, tipo]) => <Celda key={c} id={`${n}-${c}`} titulo={titulo} ejemplo={ejemplo} tipo={tipo} valor={datos[c] ?? ''} />)}
            <button type="button" className="btn-borrar-fila" data-accion="quitar-fila" title="Quitar esta línea" aria-label="Quitar esta línea" onClick={e => quitar(n, e.currentTarget.parentElement)}><IconoBorrar /></button>
          </div>
          {quitada && <p className="fila-quitada">Se quitará <b>{quitada}</b> <button type="button" className="link" data-accion="deshacer-quitar" onClick={() => cambiarFila(n, { quitada: null })}>Deshacer</button></p>}
        </div>
      ))}
      {filas.length < 60 && <button type="button" className="link" data-accion="otra-fila" onClick={() => setFilas([...filas, { n: Math.max(-1, ...filas.map(f => f.n)) + 1, datos: {} }])}>+ {otra}</button>}
    </div>
  );
}

// los problemas de siempre ya estan escritos: solo se elige quien lo tiene
function ParteFamilia({ inicial = [] }) {
  const [filas, setFilas] = useState(() => {
    const guardada = nombre => inicial.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
    const otras = inicial.filter(x => !problemasFamilia.some(p => p.toLowerCase() === x.nombre.toLowerCase()));
    return [...problemasFamilia.map(p => ({ fija: p, ...guardada(p) })), ...otras].map(x => ({ ...x, quien: x.quien ? x.quien.split(', ') : [] }));
  });
  const elegir = (n, quien) => setFilas(filas.map((x, i) => (i === n ? { ...x, quien } : x)));
  return (
    <div className="familia">
      <p className="seccion-ayuda">Llena solo lo que tenga alguien de su familia; lo demás déjalo vacío.</p>
      <input type="hidden" name="filas" value={filas.map((x, n) => n).join()} />
      <div className="familia-fila titulos" aria-hidden="true"><span>ENFERMEDAD O PROBLEMA</span><span>QUIÉN LO TIENE</span><span>DETALLE (OPCIONAL)</span></div>
      {filas.map((x, n) => (
        <div key={n} className={`familia-fila ${x.quien.length ? 'llena' : ''}`}>
          {x.fija ? <b>{x.fija}<input type="hidden" name={`${n}-nombre`} value={x.fija} /><input type="hidden" name={`${n}-fija`} value="1" /></b>
            : <Campo id={`${n}-nombre`} titulo="ENFERMEDAD O PROBLEMA" maxLength={largos.detalle} defaultValue={x.nombre} placeholder="Escribe cuál" />}
          <Campo id={`${n}-quien`} titulo={`QUIÉN TIENE ${x.fija ?? 'ESTO'}`}>
            <Desplegable id={`${n}-quien`} multiple valor={x.quien} onChange={quien => elegir(n, quien)} placeholder="Elige…" opciones={[...new Set([...familia, ...x.quien])].map(q => [q, q])} />
            <input type="hidden" name={`${n}-quien`} value={x.quien.join(', ')} />
          </Campo>
          <Campo id={`${n}-detalle`} titulo="DETALLE" maxLength={largos.detalle} defaultValue={x.detalle} placeholder="Ej. cuál, desde cuándo" />
        </div>
      ))}
      {filas.length < 60 && <button type="button" className="link" data-accion="otra-fila" onClick={() => setFilas([...filas, { quien: [] }])}>+ Agregar otra enfermedad o problema</button>}
    </div>
  );
}

const partes = {
  datos: ['Datos personales', (ficha, r, resto) => <ParteDatos ficha={ficha} r={r} {...resto} />],
  alergias: ['Alergias', ficha => <ParteAlergias ficha={ficha} />],
  ...Object.fromEntries(Object.entries(listasFicha).map(([clave, { titulo }]) => [clave, [titulo, ficha => <ParteLista clave={clave} inicial={ficha?.[clave]} />]])),
  familiares: ['Antecedentes familiares', ficha => <ParteFamilia inicial={ficha?.familiares} />],
};

export function ModalFicha({ modal }) {
  const f = useFormulario();
  const r = ninoDe(modal.residenteId);
  const [titulo, contenido] = partes[modal.parte];
  const [fotos, setFotos] = useState({ dni: sinFotos, referencia: sinFotos });
  if (!r) return null;
  return (
    <Fondo>
      <form className={`modal ${modal.parte === 'familiares' ? 'modal-grande' : 'modal-medio'}`} id="form-ficha" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarFicha(modal, v, fotos, cual => setFotos(antes => ({ ...antes, [cual]: sinFotos }))))}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={titulo} subtitulo={`${nombreCompleto(r)} · ${r.casa}`} />
        <div className="modal-cuerpo">
          {contenido(modal.ficha, r, { fotos, setFotos, ocupado: f.enviando })}
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// ---------- atencion: consulta, emergencia, operacion u hospitalizacion ----------
function Seccion({ titulo, children }) {
  return <section className="consulta-seccion"><h3><span />{titulo}</h3>{children}</section>;
}

const enfermedadesComunes = tiposEnfermedad.flatMap(([, , , comunes]) => comunes).sort((a, b) => a.localeCompare(b));

// una enfermedad con todo lo que hay que saber de ella
export function ModalEnfermedad({ modal }) {
  const f = useFormulario();
  const r = ninoDe(modal.residenteId);
  const e = modal.ficha?.enfermedades[modal.indice];
  const [tipo, setTipo] = useState(e?.tipo ?? '');
  // si se elige a mano, ya no se cambia solo al escribir
  const [aMano, setAMano] = useState(!!e?.tipo);
  if (!r) return null;
  return (
    <Fondo>
      <form className="modal modal-grande" id="form-enfermedad" ref={f.formulario} noValidate onSubmit={ev => f.enviar(ev, v => guardarEnfermedad(modal, v))}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={e ? 'Editar enfermedad' : 'Agregar enfermedad'} subtitulo={`${nombreCompleto(r)} · ${r.casa}`} />
        <div className="modal-cuerpo">
          <Seccion titulo="La enfermedad">
            <div className="dos-columnas">
              <Campo id="nombre" titulo="ENFERMEDAD">
                <Sugerido id="nombre" opciones={enfermedadesComunes} maxLength={120} inicial={e?.nombre} placeholder="Ej. Epilepsia" onChange={x => !aMano && setTipo(tipoDe(x))} />
              </Campo>
              <Campo id="tipo" titulo="TIPO">
                <Desplegable id="tipo" name="tipo" valor={tipo} onChange={t => { setTipo(t); setAMano(true); }} opciones={[['', 'Por confirmar'], ...tiposEnfermedad.map(([t, que]) => [t, `${t} (${que})`])]} />
              </Campo>
              <Elegir id="estado" titulo="CÓMO ESTÁ" inicial={e ? e.estado ?? '' : estadosEnfermedad[0]} opciones={[...(e && !e.estado ? [['', 'Sin registrar']] : []), ...estadosEnfermedad.map(x => [x, x])]} />
              <Campo id="desde" titulo="DESDE CUÁNDO" maxLength={60} defaultValue={e?.desde} placeholder="Ej. 2019, los 3 años, al nacer" />
            </div>
          </Seccion>
          <Seccion titulo="Control médico">
            <div className="dos-columnas">
              <Campo id="doctor" titulo="DOCTOR/A QUE LA CONTROLA" maxLength={60} defaultValue={e?.doctor} placeholder="Ej. Dra. Salas" />
              <Especialidad inicial={e?.especialidad} />
              <Campo id="lugar" titulo="HOSPITAL O CLÍNICA" maxLength={60} defaultValue={e?.lugar} placeholder="Ej. Hospital del Niño" />
              <Campo id="control" titulo="CADA CUÁNTO VA A CONTROL" maxLength={largos.dosis} defaultValue={e?.control} placeholder="Ej. Cada 6 meses" />
            </div>
          </Seccion>
          <Seccion titulo="Cuidados">
            <div className="dos-columnas">
              <CampoTexto id="cuidados" titulo="QUÉ CUIDADOS NECESITA" inicial={e?.cuidados} ejemplo="Ej. No dejarlo solo en el baño" />
              <CampoTexto id="queHacer" titulo="QUÉ HACER SI SE PONE MAL" inicial={e?.queHacer} ejemplo="Lo que indicó el doctor" />
            </div>
            <CampoTexto id="detalle" titulo="OTROS DETALLES" inicial={e?.detalle} filas={2} />
          </Seccion>
          {e && <Borrar que="enfermedad" alBorrar={() => quitarEnfermedad(modal)} f={f} />}
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// desde que nacio (o 40 años atras si no se sabe), el mas nuevo primero
function aniosDesde(...fechas) {
  const actual = new Date().getFullYear();
  const primero = Math.min(...fechas.filter(Boolean).map(f => Number(f.slice(0, 4))), fechas[0] ? actual : actual - 40);
  return Array.from({ length: actual - primero + 1 }, (_, i) => String(actual - i)).map(a => [a, a]);
}

// un medicamento recetado; activos: lo que toma ahora (null si no se compara)
function FilaReceta({ m, activos, alQuitar }) {
  const [nombre, setNombre] = useState(m.nombre ?? '');
  const [dosis, setDosis] = useState(m.dosis ?? '');
  const [frecuencia, setFrecuencia] = useState(m.frecuencia ?? '');
  // al elegir uno parecido se vuelve a dibujar el campo con ese nombre
  const [elegido, setElegido] = useState(0);
  const { igual, parecido } = yaLoToma(activos ?? [], nombre);
  // si ya lo toma, empieza con su dosis de ahora; lo que se escribio a mano no se toca
  function ponerNombre(x) {
    const nuevo = yaLoToma(activos ?? [], x).igual;
    setNombre(x);
    setDosis(d => (!d || d === igual?.dosis ? nuevo?.dosis ?? '' : d));
    setFrecuencia(d => (!d || d === igual?.frecuencia ? nuevo?.frecuencia ?? '' : d));
  }
  const cambio = igual && ((dosis.trim() && dosis.trim() !== igual.dosis) || (frecuencia.trim() && frecuencia.trim() !== igual.frecuencia));
  const id = `med-${m.n}`;
  return (
    <div className="receta-fila">
      <Campo id={`${id}-nombre`} titulo="MEDICAMENTO"><Sugerido key={elegido} id={`${id}-nombre`} opciones={(activos ?? []).map(x => x.nombre)} maxLength={largos.medicamento} inicial={nombre} placeholder="Ej. Clonazepam 2 mg" onChange={ponerNombre} /></Campo>
      <Campo id={`${id}-dosis`} titulo="DOSIS" maxLength={largos.dosis} value={dosis} onChange={e => setDosis(e.target.value)} placeholder="Ej. 1/2 tableta" />
      <Campo id={`${id}-frecuencia`} titulo="CADA CUÁNTO" maxLength={largos.dosis} value={frecuencia} onChange={e => setFrecuencia(e.target.value)} placeholder="Ej. Cada 12 horas" />
      <button type="button" className="btn-cerrar" aria-label="Quitar medicamento" onClick={alQuitar}>×</button>
      {activos && nombre.trim().length > 2 && (
        <p className="receta-aviso" role="status">
          {igual && !cambio && <><b>Ya lo toma.</b> Si el doctor cambió la dosis, escribe la nueva.</>}
          {cambio && <><b>Ya lo toma:</b> {textoReceta(igual) || 'sin dosis anotada'}. Al guardar cambia a la nueva.</>}
          {parecido && <><b>Ya toma {parecido.nombre}.</b> ¿Es el mismo? <button type="button" className="link" data-accion="usar-parecido" onClick={() => { ponerNombre(parecido.nombre); setElegido(elegido + 1); }}>Sí, es ese</button></>}
          {!igual && !parecido && <><b>Es nuevo.</b> Al guardar se agrega a lo que toma ahora.</>}
        </p>
      )}
    </div>
  );
}

let siguienteFila = 1;
const soloPaginas = (registro, cuales) => registro && { ...registro, paginas: registro.paginas.filter(cuales) };

export function ModalVisita({ modal }) {
  const { registro: v, cita } = modal;
  const ficha = estado.fichas?.find(x => x.residenteId === (v?.residenteId ?? modal.residenteId));
  const alergias = todasLasAlergias(ficha);
  // una fila por medicamento; n no cambia al quitar otra
  const [filas, setFilas] = useState(() => (v?.medicamentos.length ? v.medicamentos : [{}]).map(m => ({ n: siguienteFila++, ...m })));
  const [clases, setClases] = useState(v?.clases ?? [cita?.clase ?? modal.clase ?? 'Consulta']);
  const [soloAnio, setSoloAnio] = useState(v?.soloAnio ?? false);
  const [activar, setActivar] = useState(true);
  const [fotos, setFotos] = useState(sinFotos);
  const [fotosReceta, setFotosReceta] = useState(sinFotos);
  const activos = useMedicamentosActivos(v?.residenteId ?? modal.residenteId);
  const [, tituloMotivo, ejemploMotivo, tituloExamen] = titulosAtencion(clases);
  const esConsulta = clases.includes('Consulta');
  // en una operacion o un internamiento no se piden, salvo que ya tenga
  const conSignos = (!clases.some(c => ['Operación', 'Hospitalización'].includes(c)) && !soloAnio) || Object.keys(v?.signos ?? {}).length > 0;
  return (
    <VentanaRegistro modal={modal} tipo="visita" titulo={v ? 'Editar atención' : 'Nueva atención'} clase="modal-grande" textoGuardar="Guardar" leer={valores => leerVisita(valores, filas.map(x => x.n), fotos, fotosReceta)}>
      {f => (
        <>
          {alergias.length > 0 && <div className="consulta-alergias rojo"><b>ALERGIAS</b> {alergias.join(' · ')}</div>}
          <Seccion titulo="¿Qué fue?">
            <input type="hidden" name="clases" value={clases.join()} />
            <p className="seccion-ayuda">Marca todo lo que pasó en la misma ida. Si fue por emergencia y se quedó internado, marca las dos.</p>
            <div className="clases-atencion" role="group" aria-label="Qué fue">
              {clasesAtencion.map(([c]) => <button key={c} type="button" className={clases.includes(c) ? 'activo' : ''} aria-pressed={clases.includes(c)} onClick={() => setClases(marcarClase(clases, c))}>{clases.includes(c) && '✓ '}{c}</button>)}
            </div>
            <div className="dos-columnas">
              <Campo id="motivo" titulo={tituloMotivo} maxLength={largos.motivo} defaultValue={v?.motivo ?? cita?.motivo} placeholder={`Ej. ${ejemploMotivo}`} />
              <CampoFotos chico titulo="FOTO O PDF DE LA HOJA (OPCIONAL)" registro={soloPaginas(v, p => !deReceta(p))} fotos={fotos} setFotos={setFotos} ocupado={f.enviando} />
            </div>
          </Seccion>
          <Seccion titulo="Cuándo, dónde y con quién">
            <label className="check-campo solo-anio"><input type="checkbox" name="solo-anio" checked={soloAnio} onChange={e => setSoloAnio(e.target.checked)} /> Fue hace tiempo y solo sé el año</label>
            <div className="dos-columnas">
              {soloAnio ? <Elegir id="anio" titulo="AÑO" inicial={v?.fecha.slice(0, 4)} opciones={[['', 'Elige el año'], ...aniosDesde(ficha?.nacimiento, v?.fecha)]} /> : <FechaYHora registro={v} />}
              {conInternado(clases) && !soloAnio && <Campo id="salida" titulo="SALIÓ DEL HOSPITAL" ayuda="Vacío si sigue internado."><CampoFecha id="salida" max={hoy()} inicial={v?.salida} /></Campo>}
              <Campo id="lugar" titulo="HOSPITAL O CLÍNICA" maxLength={60} defaultValue={v?.lugar} placeholder="Ej. Hospital del Niño" />
              <Campo id="acompanante" titulo="QUIÉN LO LLEVÓ" maxLength={60} defaultValue={v?.acompanante} placeholder="Ej. Hna. Rosa" />
              <Campo id="doctor" titulo={esConsulta && !soloAnio ? 'DOCTOR/A' : 'DOCTOR/A (OPCIONAL)'} maxLength={60} defaultValue={v?.doctor ?? cita?.doctor} placeholder="Ej. Dra. Salas" />
              <Especialidad inicial={v?.especialidad ?? cita?.especialidad} />
            </div>
          </Seccion>
          {conSignos && <Seccion titulo="Signos vitales"><CamposSignos signos={v?.signos} onAviso={f.setError} /></Seccion>}
          <Seccion titulo="Qué dijo el doctor">
            <div className="dos-columnas">
              <CampoTexto id="examen" titulo={tituloExamen} inicial={v?.examen} />
              <CampoTexto id="diagnosticos" titulo="DIAGNÓSTICO" inicial={v?.diagnosticos.join('\n')} ejemplo="Uno en cada línea" />
            </div>
          </Seccion>
          {(!soloAnio || v?.medicamentos.length > 0 || v?.paginas.some(deReceta) || fotosReceta.nuevas.length > 0) && <Seccion titulo="Medicamentos recetados">
            {filas.map(m => (
              <FilaReceta key={m.n} m={m} activos={!v && activar ? activos : null} alQuitar={() => setFilas(x => x.filter(y => y.n !== m.n))} />
            ))}
            <div className="dos-columnas">
              <div className="receta-opciones">
                {filas.length < 20 && <button type="button" className="link" data-accion="otro-medicamento" onClick={() => setFilas(x => [...x, { n: siguienteFila++ }])}>+ Otro medicamento</button>}
                {!v && <label className="check-campo"><input type="checkbox" name="activar" checked={activar} onChange={e => setActivar(e.target.checked)} /> Ponerlo también en lo que toma ahora</label>}
              </div>
              <CampoFotos chico titulo="FOTO O PDF DE LA RECETA (OPCIONAL)" id="fotos-receta" registro={soloPaginas(v, deReceta)} fotos={fotosReceta} setFotos={setFotosReceta} ocupado={f.enviando} />
            </div>
          </Seccion>}
          <Seccion titulo="Estudios e indicaciones">
            <div className="dos-columnas">
              <CampoTexto id="estudios" titulo="ESTUDIOS PEDIDOS" inicial={v?.estudios} ejemplo="Análisis, radiografías…" />
              <CampoTexto id="indicaciones" titulo="INDICACIONES" inicial={v?.indicaciones} ejemplo="Cuidados, dieta, reposo…" />
            </div>
          </Seccion>
          {!v && !soloAnio && (
            <Seccion titulo="Próxima cita (opcional)">
              <div className="dos-columnas">
                <Campo id="proxima-fecha" titulo="FECHA"><CampoFecha id="proxima-fecha" min={hoy()} /></Campo>
                <Campo id="proxima-hora" titulo="HORA"><CampoHora id="proxima-hora" /></Campo>
              </div>
            </Seccion>
          )}
        </>
      )}
    </VentanaRegistro>
  );
}

const Dato = ({ titulo, ancho, children }) => (children ? <section className={ancho ? 'ancho' : ''}><h3>{titulo}</h3>{children}</section> : null);

const SinMasDatos = () => <p className="sin-mas-datos">Todavía no hay más datos. Toca Editar para completarlos.</p>;

export function ModalVerEnfermedad({ modal }) {
  const e = modal.ficha.enfermedades[modal.indice];
  const parrafo = texto => texto && <p className="parrafo">{texto}</p>;
  const vacia = ![e.doctor, e.especialidad, e.lugar, e.control, e.cuidados, e.queHacer, e.detalle].some(Boolean);
  return (
    <Fondo>
      <div className="modal modal-consulta" role="dialog" aria-label={e.nombre}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={e.nombre} subtitulo={resumenEnfermedad(e)} />
        <div className="modal-cuerpo">
          <div className="consulta-detalle">
            <Dato titulo="Tipo" ancho><span className={`pastilla ${colorTipo(e.tipo)}`}>{e.tipo || 'Por confirmar'}</span></Dato>
            {e.queHacer && <section className="ancho si-se-pone-mal"><h3>Qué hacer si se pone mal</h3>{parrafo(e.queHacer)}</section>}
            <Dato titulo="Doctor/a que la controla">{[e.doctor, e.especialidad].filter(Boolean).join(' · ')}</Dato>
            <Dato titulo="Cada cuánto va a control">{e.control}</Dato>
            <Dato titulo="Hospital o clínica">{e.lugar}</Dato>
            <Dato titulo="Qué cuidados necesita" ancho>{parrafo(e.cuidados)}</Dato>
            <Dato titulo="Otros detalles" ancho>{parrafo(e.detalle)}</Dato>
          </div>
          {vacia && <SinMasDatos />}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-verde" data-accion="editar-enfermedad" onClick={() => abrirClinico('enfermedad', { residenteId: modal.residenteId, ficha: modal.ficha, indice: modal.indice })}>Editar</button>
        </div>
      </div>
    </Fondo>
  );
}

export function ModalVerVisita({ modal }) {
  const { registro: v } = modal;
  const medidos = historialSignos({ visitas: [v], signos: [] }).filter(s => s.datos.length);
  const vacia = !v.paginas.length && !medidos.length && !v.diagnosticos.length && !v.medicamentos.length && !internado(v) && ![v.lugar, v.acompanante, v.salida, v.examen, v.estudios, v.indicaciones].some(Boolean);
  const parrafo = texto => texto && <p className="parrafo">{texto}</p>;
  return (
    <Fondo>
      <div className="modal modal-consulta" role="dialog" aria-label={textoClases(v.clases)}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={v.motivo} subtitulo={[textoClases(v.clases), fechaVisita(v), textoHora(v.hora), v.doctor, v.especialidad].filter(Boolean).join(' · ')} />
        <div className="modal-cuerpo">
          <div className="consulta-detalle">
            <Dato titulo="Hospital o clínica">{v.lugar}</Dato>
            <Dato titulo="Quién lo llevó">{v.acompanante}</Dato>
            <Dato titulo="Salió del hospital">{v.salida ? fechaCorta(v.salida) : internado(v) && 'Sigue internado'}</Dato>
            <Dato titulo="Diagnóstico" ancho>{v.diagnosticos.length > 0 && <div className="diagnosticos">{v.diagnosticos.map(d => <span key={d} className="pastilla azul">{d}</span>)}</div>}</Dato>
            <Dato titulo="Signos vitales" ancho>
              {medidos.length > 0 && (
                <div className="consulta-signos">
                  {medidos.map(({ clave, nombre, unidad, datos }) => (
                    <div key={clave} className={`signo-${clave}`}><IconoSigno signo={clave} /><span><small>{nombre}</small><b>{datos[0].valor}</b> {unidad}</span></div>
                  ))}
                </div>
              )}
            </Dato>
            <Dato titulo="Medicamentos recetados" ancho>
              {(v.medicamentos.length > 0 || v.paginas.some(deReceta)) && (<>
                <ul className="consulta-recetados">
                  {v.medicamentos.map((m, i) => <li key={i}><b>{m.nombre}</b><span>{m.dosis || 'Sin dosis'}</span><span>{m.frecuencia}</span></li>)}
                </ul>
                <Miniaturas registro={v} guardadas={v.paginas.filter(deReceta)} />
              </>)}
            </Dato>
            <Dato titulo={v.clases.includes('Consulta') ? 'Lo que encontró el doctor' : v.clases.includes('Operación') ? 'Cómo salió la operación' : 'Qué le hicieron'}>{parrafo(v.examen)}</Dato>
            <Dato titulo="Estudios pedidos">{parrafo(v.estudios)}</Dato>
            <Dato titulo="Indicaciones">{parrafo(v.indicaciones)}</Dato>
            <Dato titulo="Foto de la hoja" ancho>{v.paginas.some(p => !deReceta(p)) && <Miniaturas registro={v} guardadas={v.paginas.filter(p => !deReceta(p))} />}</Dato>
          </div>
          {vacia && <SinMasDatos />}
          <small className="consulta-registro">Registrado por {v.creadoPor}{v.actualizadoPor && ` · cambiado por ${v.actualizadoPor}`}</small>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-verde" data-accion="editar-visita" onClick={() => abrirClinico('visita', { registro: v })}>Editar</button>
        </div>
      </div>
    </Fondo>
  );
}

// ---------- signos, medicamentos, episodios y citas ----------
export function ModalSignos({ modal }) {
  return (
    <VentanaRegistro modal={modal} tipo="signos" titulo="Signos vitales" clase="modal-medio" leer={leerToma}>
      {f => (
        <>
          <div className="dos-columnas"><FechaYHora registro={modal.registro} /></div>
          <CamposSignos signos={modal.registro?.signos} onAviso={f.setError} />
        </>
      )}
    </VentanaRegistro>
  );
}

export function ModalMedicamento({ modal }) {
  const m = modal.registro;
  return (
    <VentanaRegistro modal={modal} tipo="medicamento" titulo={m ? 'Editar medicamento' : 'Agregar medicamento'} clase="modal-medio" leer={leerMedicamento}>
      {() => (
        <>
          {m && !m.hasta && <p className="seccion-ayuda">Aquí solo se corrige lo que está mal escrito. Si el doctor cambió la dosis, usa <button type="button" className="link" data-accion="cambiar-dosis" onClick={() => abrirClinico('cambiar-dosis', { registro: m })}>Cambiar dosis</button></p>}
          <Campo id="nombre" titulo="MEDICAMENTO" maxLength={largos.medicamento} defaultValue={m?.nombre} placeholder="Ej. Clonazepam 2 mg" />
          <div className="dos-columnas">
            <Campo id="dosis" titulo="DOSIS" maxLength={largos.dosis} defaultValue={m?.dosis} placeholder="Ej. 1/2 tableta" />
            <Campo id="frecuencia" titulo="CADA CUÁNTO" maxLength={largos.dosis} defaultValue={m?.frecuencia} placeholder="Ej. Cada 12 horas" />
            <Campo id="desde" titulo="DESDE"><CampoFecha id="desde" max={hoy()} inicial={m?.desde ?? hoy()} /></Campo>
            <Campo id="hasta" titulo="LO DEJÓ EL" ayuda="Vacío si todavía lo toma."><CampoFecha id="hasta" max={hoy()} inicial={m?.hasta} /></Campo>
          </div>
          <Campo id="nota" titulo="NOTA (OPCIONAL)" maxLength={largos.detalle} defaultValue={m?.nota} />
        </>
      )}
    </VentanaRegistro>
  );
}

export function ModalVerMedicamento({ modal }) {
  const { registro: m } = modal;
  const cambios = cambiosDosis(m);
  return (
    <Fondo>
      <div className="modal modal-medio" role="dialog" aria-label={m.nombre}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={m.nombre} subtitulo={`Desde ${fechaCorta(m.desde)}${m.hasta ? ` hasta ${fechaCorta(m.hasta)}` : ''}`} />
        <div className="modal-cuerpo">
          <div className="dosis-ahora"><small>{m.hasta ? 'Lo que tomaba' : 'Toma ahora'}</small><b>{textoReceta(m) || 'Sin dosis registrada'}</b></div>
          {m.nota && <p className="parrafo">{m.nota}</p>}
          <h3 className="cuadro-subtitulo">Cambios de dosis</h3>
          {!cambios.length && <p className="sin-dato">Todavía no le han cambiado la dosis</p>}
          {cambios.length > 0 && (
            <ul className="dosis-cambios">
              {cambios.map((c, i) => (
                <li key={i}>
                  <b>{fechaCorta(c.fecha)}</b>
                  <span><s>{c.antes || 'sin dosis'}</s> → <b>{c.despues || 'sin dosis'}</b></span>
                  {c.motivo && <small>{c.motivo}</small>}
                  <small>{c.doctor && `Lo indicó ${c.doctor} · `}Lo anotó {c.quien}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-blanco" data-accion="editar-medicamento" onClick={() => abrirClinico('medicamento', { registro: m })}>Editar</button>
          {!m.hasta && <button type="button" className="btn btn-verde" data-accion="cambiar-dosis" onClick={() => abrirClinico('cambiar-dosis', { registro: m })}>Cambiar dosis</button>}
        </div>
      </div>
    </Fondo>
  );
}

export function ModalCambiarDosis({ modal }) {
  const { registro: m } = modal;
  return (
    <VentanaRegistro modal={modal} tipo="medicamento" titulo={`Cambiar dosis: ${m.nombre}`} clase="modal-medio" textoGuardar="Guardar cambio" sinBorrar leer={v => leerCambioDosis(v, m)}>
      {() => (
        <>
          <div className="dosis-ahora"><small>Toma ahora</small><b>{textoReceta(m) || 'Sin dosis registrada'}</b></div>
          <div className="dos-columnas">
            <Campo id="dosis" titulo="DOSIS NUEVA" maxLength={largos.dosis} placeholder="Ej. 1/2 tableta" />
            <Campo id="frecuencia" titulo="CADA CUÁNTO" maxLength={largos.dosis} defaultValue={m.frecuencia} placeholder="Ej. Cada 12 horas" />
            <Campo id="fecha" titulo="DESDE CUÁNDO"><CampoFecha id="fecha" max={hoy()} inicial={hoy()} /></Campo>
            <Campo id="doctor" titulo="DOCTOR/A QUE LO INDICÓ" maxLength={60} placeholder="Ej. Dra. Salas" />
          </div>
          <Campo id="motivo" titulo="POR QUÉ (OPCIONAL)" maxLength={largos.detalle} placeholder="Ej. Seguía con convulsiones" />
        </>
      )}
    </VentanaRegistro>
  );
}

export function ModalEpisodio({ modal }) {
  const e = modal.registro;
  return (
    <VentanaRegistro modal={modal} tipo="episodio" titulo={e ? 'Editar episodio' : 'Registrar episodio'} clase="modal-medio" leer={leerEpisodio}>
      {() => (
        <>
          <div className="dos-columnas">
            <Elegir id="clase" titulo="QUÉ FUE" inicial={e?.clase ?? 'Convulsión'} opciones={clasesEpisodio.map(c => [c, c])} />
            <Cantidad id="minutos" titulo="CUÁNTO DURÓ" inicial={textoDuracion(e?.minutos)} tipo={duracion} />
            <FechaYHora registro={e} />
          </div>
          <Campo id="testigo" titulo="QUIÉN LO VIO" maxLength={60} defaultValue={e?.testigo} placeholder="Ej. Hna. Rosa" />
          <CampoTexto id="descripcion" titulo="QUÉ PASÓ" inicial={e?.descripcion} ejemplo="Cómo empezó, qué parte del cuerpo…" />
          <CampoTexto id="accion" titulo="QUÉ SE HIZO" inicial={e?.accion} filas={2} />
        </>
      )}
    </VentanaRegistro>
  );
}

export function ModalCita({ modal }) {
  const c = modal.registro;
  const fijo = c?.residenteId ?? modal.residenteId;
  // el nombre como se elige en el resto de la app, agrupado por casa
  const etiquetas = etiquetasNinos(estado.residentes);
  const idDe = new Map([...etiquetas].map(([id, etiqueta]) => [etiqueta, id]));
  const opciones = opcionesPorCasa([...etiquetas.values()], estado.residentes).map(([etiqueta, texto]) => [etiqueta === null ? null : idDe.get(etiqueta), texto]);
  return (
    <VentanaRegistro modal={modal} tipo="cita" titulo={c ? 'Editar cita' : 'Nueva cita'} clase="modal-medio" Icono={IconoAgenda} leer={leerCita}>
      {() => (
        <>
          {fijo ? <input type="hidden" name="residente" value={fijo} /> : <Elegir id="residente" titulo="NIÑO" buscar="Buscar niño" opciones={[['', 'Elige…'], ...opciones]} />}
          <div className="dos-columnas">
            <FechaYHora registro={c ?? { fecha: modal.fecha ?? '' }} futura />
            <Elegir id="clase" titulo="PARA QUÉ ES" inicial={c?.clase ?? 'Consulta'} opciones={clasesAtencion.map(([x]) => x).filter(x => x !== 'Emergencia' || x === c?.clase).map(x => [x, x])} />
            <Campo id="doctor" titulo="DOCTOR/A (OPCIONAL)" maxLength={60} defaultValue={c?.doctor} />
            <Especialidad inicial={c?.especialidad} />
          </div>
          <Campo id="motivo" titulo="MOTIVO" maxLength={largos.motivo} defaultValue={c?.motivo} placeholder="Ej. Control mensual" />
          {c && <Elegir id="estado" titulo="ESTADO" inicial={c.estado} opciones={estadosCita} />}
        </>
      )}
    </VentanaRegistro>
  );
}

// ---------- consultas y convulsiones ----------
export function Fecha({ iso, soloAnio }) {
  if (soloAnio) return <span className="fecha-bloque"><b>{iso.slice(0, 4)}</b></span>;
  const [dia, mes, anio] = fechaCorta(iso).split(' ');
  return <span className="fecha-bloque"><b>{dia}</b><span>{mes}</span><small>{anio}</small></span>;
}

const coloresClase = { Consulta: 'verde', Emergencia: 'rojo', Operación: 'morado', Hospitalización: 'azul' };
// todas dicen que son, en el mismo lugar
export const Clase = ({ clase }) => <span className={`pastilla ${coloresClase[clase]}`}>{clase}</span>;

// volver: si se abrio desde la ventana con todas
// corta: en la ficha, sin diagnostico ni recetas (salen al abrirla)
export function TarjetaConsulta({ v, volver = null, corta = false }) {
  return (
    <button type="button" className="consulta-tarjeta" data-accion="ver-visita" onClick={() => abrirClinico('ver-visita', { registro: v, volver })}>
      <Fecha iso={v.fecha} soloAnio={v.soloAnio} />
      <span>
        <span className="consulta-titulo"><b>{v.motivo}</b><span className="clases-de">{v.clases.map(c => <Clase key={c} clase={c} />)}{internado(v) && <span className="pastilla naranja">Sigue internado</span>}</span></span>
        <small>{[v.doctor, v.especialidad, v.acompanante && `Lo llevó ${v.acompanante}`].filter(Boolean).join(' · ')}</small>
        {!corta && v.diagnosticos.length > 0 && <small>{v.diagnosticos.join(', ')}</small>}
        {!corta && v.medicamentos.length > 0 && <small className="consulta-recetas">{v.medicamentos.map(m => m.nombre).join(', ')}</small>}
      </span>
    </button>
  );
}

export function FilaEpisodio({ e, volver = null }) {
  return (
    <button type="button" className="registro-fila" data-accion="editar-episodio" onClick={() => abrirClinico('episodio', { registro: e, volver })}>
      <span><b>{e.clase}{e.minutos > 0 && ` · ${textoDuracion(e.minutos)}`}</b><small>{[e.testigo && `Lo vio ${e.testigo}`, e.descripcion].filter(Boolean).join(' · ') || 'Sin descripción'}</small></span>
      <small>{fechaCorta(e.fecha)}{e.hora && <><br />{textoHora(e.hora)}</>}</small>
    </button>
  );
}

export function FilaMedicamento({ m, volver = null }) {
  return (
    <button type="button" className={`registro-fila ${m.hasta ? 'pasado' : ''}`} data-accion="ver-medicamento" onClick={() => abrirClinico('ver-medicamento', { registro: m, volver })}>
      <span><b>{m.nombre}</b><small>{textoReceta(m) || 'Sin dosis registrada'}</small></span>
      <small>{m.hasta ? `Hasta ${fechaCorta(m.hasta)}` : `Desde ${fechaCorta(m.desde)}`}{m.cambios?.length > 0 && <em>Cambió de dosis {fechaCorta(m.cambios.at(-1).fecha)}</em>}</small>
    </button>
  );
}

// ---------- hojas antiguas: fotos o PDF de lo que esta en papel ----------
// una hoja puede tener varias paginas: cada una es una foto o un PDF
// una pagina ya guardada: { url, fallo }
function useArchivo(tipo, id, pagina) {
  const [dato, setDato] = useState({ url: null, fallo: false });
  useEffect(() => {
    let sigue = true;
    let creada = null;
    getArchivoAPI(tipo, id, pagina).then(b => {
      if (sigue) setDato({ url: creada = URL.createObjectURL(b), fallo: false });
    }, () => sigue && setDato({ url: null, fallo: true }));
    return () => {
      sigue = false;
      // un momento despues: si se abrio en otra pestaña, que alcance a cargar
      if (creada) setTimeout(() => URL.revokeObjectURL(creada), 60 * 1000);
    };
  }, [tipo, id, pagina]);
  return dato;
}

// las flechas del teclado pasan de una pagina a otra. ir: null si no hay a donde
function useFlechas(n, cuantas, ir) {
  useEffect(() => {
    if (!ir) return;
    const pasar = e => {
      const otra = n + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0);
      if (otra !== n && otra >= 0 && otra < cuantas) ir(otra);
    };
    window.addEventListener('keydown', pasar);
    return () => window.removeEventListener('keydown', pasar);
  });
}

// una foto o un PDF en grande, encima de la ventana y sin salir de la pagina
function VisorGrande({ url, pdf, fallo, nombre, n, cuantas, ir, cerrar }) {
  const dialogo = useRef(null);
  useLayoutEffect(() => dialogo.current.showModal(), []);
  useFlechas(n, cuantas, ir);
  return (
    // Escape cierra solo esto, no la ventana de abajo
    <dialog ref={dialogo} className="visor" aria-label={nombre} onClose={cerrar} onKeyDown={e => e.key === 'Escape' && e.stopPropagation()} onClick={e => e.target === e.currentTarget && cerrar()}>
      <header><b>{nombre}</b>{cuantas > 1 && <span>{n + 1} de {cuantas}</span>}<button type="button" className="btn-cerrar" aria-label="Cerrar vista" onClick={cerrar}>×</button></header>
      <div className="visor-hoja">
        {!url ? <p className="hoja-espera">{fallo ? 'No se pudo abrir' : 'Abriendo…'}</p>
          : pdf ? <><iframe src={url} title={nombre} /><a className="btn btn-blanco solo-movil" href={url} target="_blank" rel="noreferrer">Abrir el PDF</a></>
            : <div className="visor-foto"><img src={url} alt={nombre} /></div>}
        {cuantas > 1 && (
          <>
            <button type="button" className="paginacion-flecha" aria-label="Anterior" disabled={n === 0} onClick={() => ir(n - 1)}>‹</button>
            <button type="button" className="paginacion-flecha" aria-label="Siguiente" disabled={n === cuantas - 1} onClick={() => ir(n + 1)}>›</button>
          </>
        )}
      </div>
    </dialog>
  );
}

// en pequeño; al tocarla se ve en grande
function Miniatura({ url, pdf, nombre, fallo, alQuitar, ocupado, n, cuantas, abierta, ir }) {
  return (
    <li>
      {url ? (
        <button type="button" className="hoja-mini" title={`Ver ${nombre}`} onClick={() => ir(n)}>
          {pdf ? <><b>PDF</b><iframe src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={nombre} tabIndex={-1} /></> : <img src={url} alt={nombre} />}
        </button>
      ) : <span className="hoja-mini">{fallo ? 'No se pudo abrir' : 'Abriendo…'}</span>}
      {abierta && <VisorGrande {...{ url, pdf, fallo, nombre, n, cuantas, ir }} cerrar={() => ir(null)} />}
      {alQuitar && <button type="button" className="btn-cerrar" aria-label={`Quitar ${nombre}`} disabled={ocupado} onClick={alQuitar}>×</button>}
    </li>
  );
}

const MiniaturaGuardada = ({ registro, pagina, ...resto }) => <Miniatura {...useArchivo(registro.tipo, registro.id, pagina.id)} pdf={esPdf(pagina)} {...resto} />;

// guardadas: las paginas de un registro; nuevas: las que se acaban de elegir. alQuitar(pagina, esNueva)
function Miniaturas({ registro, guardadas, nuevas = [], alQuitar, ocupado }) {
  const [abierta, setAbierta] = useState(null);
  const cuantas = guardadas.length + nuevas.length;
  const comun = (n, x, esNueva) => ({ n, cuantas, ir: setAbierta, abierta: abierta === n, ocupado, alQuitar: alQuitar && (() => alQuitar(x, esNueva)) });
  if (!cuantas) return null;
  return (
    <ul className="hojas-elegidas">
      {guardadas.map((p, i) => <MiniaturaGuardada key={p.id} registro={registro} pagina={p} nombre={`Página ${i + 1}`} {...comun(i, p, false)} />)}
      {nuevas.map((x, i) => <Miniatura key={x.url} url={x.url} pdf={x.pdf} nombre={x.archivo.name} {...comun(guardadas.length + i, x, true)} />)}
    </ul>
  );
}

// las paginas que tiene y las que se agregan. fotos: { nuevas: [{ archivo, url, pdf }], quitar: [ids] }
const sinFotos = { nuevas: [], quitar: [] };
// chico: en fila y del alto de un campo
function CampoFotos({ id = 'archivos', chico = false, registro, fotos, setFotos, ocupado, titulo = 'FOTOS O PDF', ayuda }) {
  const { nuevas, quitar } = fotos;
  const guardadas = (registro?.paginas ?? []).filter(p => !quitar.includes(p.id));
  const hay = guardadas.length + nuevas.length;
  const elegir = e => {
    const elegidas = [...e.target.files].map(archivo => ({ archivo, url: URL.createObjectURL(archivo), pdf: archivo.type === 'application/pdf' }));
    e.target.value = '';
    setFotos({ ...fotos, nuevas: [...nuevas, ...elegidas] });
  };
  return (
    <div className={`campo ${chico ? 'fotos-chico' : ''}`}>
      <label htmlFor={id}>{titulo}</label>
      <div className="fotos-fila">
        <Miniaturas registro={registro} guardadas={guardadas} nuevas={nuevas} ocupado={ocupado} alQuitar={(x, esNueva) => setFotos(esNueva ? { ...fotos, nuevas: nuevas.filter(y => y !== x) } : { ...fotos, quitar: [...quitar, x.id] })} />
        <label className="elegir-hojas" title={hay ? 'Agregar otra foto o PDF' : undefined}>
          <input id={id} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={ocupado} onChange={elegir} />
          <b>{!hay ? 'Elegir foto o PDF' : chico ? '+' : '+ Agregar otra página'}</b>
          {!hay && ayuda && <small>{ayuda}</small>}
        </label>
      </div>
    </div>
  );
}

// agregar o editar una hoja. modal.dni: la foto del DNI, que no lleva año ni que es
export function ModalHoja({ modal }) {
  const { registro: h } = modal;
  const [fotos, setFotos] = useState(sinFotos);
  const dni = modal.dni || h?.clase === 'DNI';
  const nacimiento = estado.fichas?.find(x => x.residenteId === (h?.residenteId ?? modal.residenteId))?.nacimiento;
  return (
    <VentanaRegistro modal={modal} tipo="hoja" titulo={dni ? 'Foto del DNI' : h ? 'Editar hoja' : 'Agregar análisis'} clase="modal-medio" que={dni ? 'foto' : 'hoja'} leer={v => leerHoja(v, h, fotos)}>
      {f => (
        <>
          <CampoFotos registro={h} fotos={fotos} setFotos={setFotos} ocupado={f.enviando} ayuda={dni ? 'Puedes poner los dos lados' : 'Si tiene varias páginas, elígelas juntas'} />
          {dni ? <input type="hidden" name="clase" value="DNI" /> : (
            <>
              <div className="dos-columnas">
                <Elegir id="clase" titulo="QUÉ ES" inicial={h?.clase ?? modal.clase ?? 'Consulta'} opciones={clasesHoja.map(c => [c, c])} />
                <Elegir id="anio" titulo="AÑO" inicial={h?.anio} opciones={[['', 'No se sabe'], ...aniosDesde(nacimiento, h?.anio)]} />
              </div>
              <Campo id="detalle" titulo="DETALLE (OPCIONAL)" maxLength={largos.motivo} defaultValue={h?.detalle} placeholder="Ej. Análisis de sangre" />
            </>
          )}
        </>
      )}
    </VentanaRegistro>
  );
}

function Pagina({ h, pagina, n, ir, grande, setGrande }) {
  const { url, fallo } = useArchivo(h.tipo, h.id, pagina.id);
  const visor = grande && <VisorGrande url={url} fallo={fallo} pdf={esPdf(pagina)} nombre={h.detalle || h.clase} n={n} cuantas={h.paginas.length} ir={ir} cerrar={() => setGrande(false)} />;
  if (!url) return <>{visor}<p className="hoja-espera">{fallo ? 'No se pudo abrir: cierra y vuelve a intentarlo.' : 'Abriendo…'}</p></>;
  return (
    <>
      {esPdf(pagina) ? <iframe className="hoja-pdf" src={url} title={h.clase} /> : <img className="hoja-foto" src={url} alt={`${h.clase} ${h.anio}`} />}
      <button type="button" className="link" data-accion="ver-en-grande" onClick={() => setGrande(true)}>Ver en grande</button>
      {visor}
    </>
  );
}

export function ModalVerHoja({ modal }) {
  const { registro: h } = modal;
  const [n, setN] = useState(0);
  const [grande, setGrande] = useState(false);
  const dni = h.clase === 'DNI';
  const cuantas = h.paginas.length;
  // en grande ya las escucha el visor
  useFlechas(n, cuantas, grande ? null : setN);
  return (
    <Fondo>
      <div className="modal modal-grande" role="dialog" aria-label={h.clase}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={dni ? 'Foto del DNI' : `${h.clase} · ${h.anio || 'Sin año'}`} subtitulo={h.detalle || `Guardada por ${h.creadoPor}`} />
        <div className="modal-cuerpo hoja-ver"><Pagina key={h.paginas[n].id} h={h} pagina={h.paginas[n]} n={n} ir={setN} grande={grande} setGrande={setGrande} /></div>
        <div className="modal-footer">
          <button type="button" className="btn btn-blanco" data-accion="editar-hoja" onClick={() => abrirClinico('hoja', { registro: h })}>{dni ? 'Cambiar o borrar' : 'Editar'}</button>
          {cuantas > 1 && (
            <div className="hoja-pasar">
              <button type="button" className="paginacion-flecha" aria-label="Página anterior" disabled={n === 0} onClick={() => setN(n - 1)}>‹</button>
              <span>{n + 1} de {cuantas}</span>
              <button type="button" className="paginacion-flecha" aria-label="Página siguiente" disabled={n === cuantas - 1} onClick={() => setN(n + 1)}>›</button>
            </div>
          )}
        </div>
      </div>
    </Fondo>
  );
}

// ---------- hojas de referencia ----------
export function FilaReferencia({ x, volver = null }) {
  return (
    <button type="button" className="registro-fila" data-accion="editar-referencia" onClick={() => abrirClinico('referencia', { registro: x, volver })}>
      <span><b>{x.especialidad}</b><small>{x.lugar}</small></span>
      <small>{fechaCorta(x.fecha)}<br />{haceCuanto(x.fecha)}</small>
    </button>
  );
}

export function ModalReferencia({ modal }) {
  const { registro: x } = modal;
  const [fotos, setFotos] = useState(sinFotos);
  return (
    <VentanaRegistro modal={modal} tipo="referencia" titulo="Hoja de referencia" clase="modal-medio" que="hoja de referencia" leer={v => leerReferencia(v, fotos)}>
      {f => (
        <>
          <div className="dos-columnas">
            <Especialidad inicial={x?.especialidad} />
            <Campo id="lugar" titulo="HOSPITAL" maxLength={60} defaultValue={x?.lugar} placeholder="Ej. Hospital del Niño" />
          </div>
          <Campo id="fecha" titulo="CUÁNDO LA DIERON"><CampoFecha id="fecha" max={hoy()} inicial={x?.fecha ?? ''} /></Campo>
          <CampoFotos chico registro={x} fotos={fotos} setFotos={setFotos} ocupado={f.enviando} titulo="FOTO O PDF (OPCIONAL)" />
        </>
      )}
    </VentanaRegistro>
  );
}

// los medicamentos no van por mes: primero los que toma ahora
const porUso = lista => [
  { mes: 'Toma ahora', registros: lista.filter(m => !m.hasta) }, { mes: 'Ya no toma', registros: lista.filter(m => m.hasta) },
].filter(x => x.registros.length);

const listas = {
  visitas: { titulo: 'Atenciones médicas', Fila: ({ x, volver }) => <TarjetaConsulta v={x} volver={volver} /> },
  episodios: { titulo: 'Convulsiones y espasmos', Fila: ({ x, volver }) => <FilaEpisodio e={x} volver={volver} /> },
  medicamentos: { titulo: 'Medicamentos', Fila: ({ x, volver }) => <FilaMedicamento m={x} volver={volver} />, agrupar: porUso },
  referencias: { titulo: 'Hojas de referencia', Fila: FilaReferencia },
};
const deCuantas = 20;
const plurales = { Consulta: 'Consultas', Emergencia: 'Emergencias', Operación: 'Operaciones', Hospitalización: 'Hospitalizaciones' };

// todas las atenciones, convulsiones o medicamentos de un niño. lista: 'visitas', 'episodios' o 'medicamentos'
export function ModalLista({ modal }) {
  const { lista, residenteId } = modal;
  const { titulo, Fila, agrupar = porMes } = listas[lista];
  const [texto, setTexto] = useState(modal.texto ?? '');
  const [cuantas, setCuantas] = useState(modal.cuantas ?? deCuantas);
  const r = ninoDe(residenteId);
  const todas = estado.clinica.registros?.[lista] ?? [];
  const [clase, setClase] = useState(modal.clase ?? 'Todas');
  const clases = ['Todas', ...clasesAtencion.map(([c]) => c).filter(c => todas.some(v => v.clases?.includes(c)))];
  const hay = lista === 'visitas' ? buscarVisitas(todas, texto).filter(v => clase === 'Todas' || v.clases.includes(clase)) : todas;
  const volver = () => abrirClinico('lista-clinica', { lista, residenteId, texto, cuantas, clase });
  return (
    <Fondo>
      <div className="modal modal-medio modal-fijo" role="dialog" aria-label={titulo}>
        <Cabecera codigo={<IconoClinica />} color="verde" titulo={`${titulo} (${todas.length})`} subtitulo={r && `${nombreCompleto(r)} · ${r.casa}`} />
        <div className="modal-cuerpo">
          {lista === 'visitas' && <div className="campo"><input type="search" id="buscar-consulta" autoComplete="off" aria-label="Buscar atención" placeholder="Buscar por motivo, doctor o diagnóstico" value={texto} onChange={e => { setTexto(e.target.value); setCuantas(deCuantas); }} /></div>}
          {lista === 'visitas' && clases.length > 2 && (
            <div className="clases-atencion" role="group" aria-label="Qué atenciones">
              {clases.map(c => <button key={c} type="button" className={c === clase ? 'activo' : ''} aria-pressed={c === clase} onClick={() => { setClase(c); setCuantas(deCuantas); }}>{plurales[c] ?? c}</button>)}
            </div>
          )}
          {agrupar(hay.slice(0, cuantas)).map(({ mes, registros }) => (
            <section key={mes} className="lista-mes"><h3>{mes}</h3>{registros.map(x => <Fila key={x.id} x={x} volver={volver} />)}</section>
          ))}
          {!hay.length && <p className="sin-dato">No se encontró ninguna</p>}
          {hay.length > cuantas && <button type="button" className="btn btn-blanco" data-accion="ver-mas" onClick={() => setCuantas(cuantas + deCuantas)}>Ver más ({hay.length - cuantas})</button>}
        </div>
      </div>
    </Fondo>
  );
}
