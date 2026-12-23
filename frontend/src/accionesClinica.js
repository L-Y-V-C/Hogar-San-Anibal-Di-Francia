// acciones del historial clínico y de la agenda médica
import { useEffect, useState } from 'react';
import { getFichasAPI, getNinoClinicoAPI, guardarFichaAPI, guardarRegistroAPI, borrarRegistroAPI, getCitasAPI, getMedicamentosAPI } from './servicios/api.js';
import { estado, refrescar } from './estado.js';
import { abrirModal, esAdmin, falla, Invalido, leer, motivoDelServidor, mostrarToast, permitido } from './acciones.js';
import { numero, reglas } from './validacion.js';
import { clasesAtencion, clasesEpisodio, conInternado, estadosCita, estadosEnfermedad, fichaDesdeDoc, listasFicha, minutosDe, registroDesdeDoc, registrosDesdeDocs, sexos, signosVitales, tiposEnfermedad, tiposSangre } from './logica/clinica.js';
import { descargarFicha, descargarNinos } from './logica/exportarClinica.js';

// residenteId: null vuelve a la lista
export function verFicha(residenteId) {
  Object.assign(estado.clinica, { residenteId, registros: null, fallo: false });
  window.scrollTo(0, 0);
  refrescar();
  if (residenteId) cargarRegistros(residenteId);
}

export async function cargarRegistros(residenteId = estado.clinica.residenteId) {
  let registros = null;
  try {
    registros = registrosDesdeDocs(await getNinoClinicoAPI(residenteId));
  } catch (err) {
    console.error('No se pudo cargar el historial:', err);
  }
  // pudo abrirse otro niño mientras llegaba
  if (estado.clinica.residenteId !== residenteId) return;
  if (registros) estado.clinica.registros = registros;
  estado.clinica.fallo = !registros;
  refrescar();
}

async function descargar(crear) {
  try {
    await crear();
    mostrarToast('Excel descargado');
  } catch (err) {
    console.error('No se pudo crear el Excel:', err);
    mostrarToast('No se pudo descargar: vuelve a intentarlo');
  }
}

export const descargarExcelFicha = r => descargar(() => descargarFicha(r, fichaDe(r.id), estado.clinica.registros.medicamentos));

// ninos: los que se ven con los filtros
export const descargarExcelNinos = ninos => descargar(async () => {
  const todos = (await getMedicamentosAPI()).map(registroDesdeDoc);
  await descargarNinos(ninos.map(r => ({ r, ficha: fichaDe(r.id), medicamentos: todos.filter(m => m.residenteId === r.id) })));
});

// trae lo que cambiaron otras personas, sin avisos si falla
async function ponerAlDia() {
  if (estado.modal || document.visibilityState !== 'visible' || !esAdmin()) return;
  const { fichas, citas, clinica } = estado;
  const { residenteId, registros } = clinica;
  const [f, c, r] = await Promise.allSettled([getFichasAPI(), getCitasAPI(), residenteId && getNinoClinicoAPI(residenteId)]);
  // si mientras tanto se abrio una ventana o se guardo algo, esto ya es viejo
  if (estado.modal || !esAdmin() || estado.fichas !== fichas || estado.citas !== citas || estado.clinica !== clinica) return;
  if (f.value) estado.fichas = f.value.map(fichaDesdeDoc);
  if (c.value) estado.citas = c.value.map(registroDesdeDoc);
  if (r.value && clinica.residenteId === residenteId && clinica.registros === registros) Object.assign(clinica, { registros: registrosDesdeDocs(r.value), fallo: false });
  refrescar();
}

// mientras se ve el historial o la agenda: al entrar, al volver a la pestaña y cada 15 segundos
export function useAlDia() {
  useEffect(() => {
    ponerAlDia();
    const reloj = setInterval(ponerAlDia, 15 * 1000);
    document.addEventListener('visibilitychange', ponerAlDia);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', ponerAlDia);
    };
  }, []);
}

// lo que toma ahora un niño; null mientras carga (desde Inicio o la agenda su ficha no esta abierta)
export function useMedicamentosActivos(residenteId) {
  const { clinica } = estado;
  const abierto = clinica.residenteId === residenteId ? clinica.registros : null;
  const [traido, setTraido] = useState(null);
  const falta = !abierto;
  useEffect(() => {
    let sigue = true;
    if (falta) getNinoClinicoAPI(residenteId).then(d => sigue && setTraido(registrosDesdeDocs(d))).catch(err => console.error('No se pudieron cargar los medicamentos:', err));
    return () => { sigue = false; };
  }, [falta, residenteId]);
  return (abierto ?? traido)?.medicamentos.filter(m => !m.hasta) ?? null;
}

// abre una ventana del historial; registro: el que se va a cambiar
export function abrirClinico(tipo, datos = {}) {
  if (esAdmin()) abrirModal({ tipo, clinico: true, volver: null, ...datos });
}

export const fichaDe = residenteId => estado.fichas?.find(f => f.residenteId === residenteId) ?? null;

async function enviar(pedido) {
  try {
    return await pedido();
  } catch (err) {
    if (motivoDelServidor(err)) throw new Invalido(motivoDelServidor(err));
    throw err;
  }
}

// ---------- ficha ----------
// cada parte de la ficha se edita por separado
const leerParte = {
  datos: v => {
    if (!permitido(v.sangre ?? '', ['', ...tiposSangre])) falla('Elige el tipo de sangre de la lista.', 'sangre');
    if (!permitido(v.sexo ?? '', ['', ...sexos])) falla('Elige el sexo de la lista.', 'sexo');
    const documento = d => ({ numero: leer(v, `${d}-numero`, reglas.numeroDocumento), vence: leer(v, `${d}-vence`, reglas.venceDocumento) });
    return {
      nacimiento: leer(v, 'nacimiento', reglas.nacimiento), sexo: v.sexo ?? '', dni: leer(v, 'dni', reglas.dni), sangre: v.sangre ?? '',
      certificado: documento('certificado'), conadis: documento('conadis'),
    };
  },
  alergias: v => {
    const tiene = v['alergias-estado'] === 'tiene';
    const datos = {
      alergias: tiene ? leer(v, 'alergias', reglas.alergias) : [],
      otrasAlergias: tiene ? leer(v, 'otras-alergias', reglas.alergias) : [],
      sinAlergias: v['alergias-estado'] === 'ninguna',
    };
    if (tiene && !datos.alergias.length && !datos.otrasAlergias.length) falla('Escribe a qué es alérgico.', 'alergias');
    return datos;
  },
  ...Object.fromEntries(Object.keys(listasFicha).map(clave => [clave, v => ({ [clave]: leerFilas(v, clave) })])),
  familiares: v => ({ familiares: leerFamiliares(v) }),
  notas: v => ({ notas: leer(v, 'notas', reglas.textoClinico) }),
};

// filas: los numeros de las que se ven, '0,2'. Las que se dejaron en blanco no cuentan
function leerFilas(v, clave) {
  const { columnas } = listasFicha[clave];
  return v.filas.split(',').filter(n => columnas.some(([c]) => v[`${n}-${c}`]?.trim())).map(n => {
    const fila = Object.fromEntries(columnas.map(([c, , , tipo]) => [c, leer(v, `${n}-${c}`, tipo === 'fecha' ? reglas.fechaVacuna : reglas.detalle)]));
    if (!fila.nombre) falla('Falta escribir esto.', `${n}-nombre`);
    return fila;
  });
}

// solo cuentan los problemas en los que se puso algo
function leerFamiliares(v) {
  const filas = [];
  for (const n of v.filas.split(',')) {
    const fila = { nombre: leer(v, `${n}-nombre`, reglas.detalle), quien: v[`${n}-quien`] ?? '', detalle: leer(v, `${n}-detalle`, reglas.detalle) };
    if (!fila.quien && !fila.detalle && (!fila.nombre || v[`${n}-fija`])) continue;
    if (!fila.nombre) falla('Escribe qué tiene.', `${n}-nombre`);
    if (!fila.quien) falla('Elige quién lo tiene.', `${n}-quien`);
    filas.push(fila);
  }
  return filas;
}

export async function guardarFicha(modal, v) {
  await enviarFicha(modal, leerParte[modal.parte](v), 'Ficha guardada');
}

function leerEnfermedad(v) {
  if (!permitido(v.tipo, ['', ...tiposEnfermedad.map(([t]) => t)])) falla('Elige el tipo de la lista.', 'tipo');
  if (!permitido(v.estado, ['', ...estadosEnfermedad])) falla('Elige cómo está.', 'estado');
  return {
    nombre: leer(v, 'nombre', reglas.enfermedad), tipo: v.tipo, estado: v.estado, desde: leer(v, 'desde', reglas.desde),
    doctor: leer(v, 'doctor', reglas.doctorOpcional), especialidad: leer(v, 'especialidad', reglas.especialidad),
    lugar: leer(v, 'lugar', reglas.lugarAtencion), control: leer(v, 'control', reglas.frecuencia),
    cuidados: leer(v, 'cuidados', reglas.textoClinico), queHacer: leer(v, 'queHacer', reglas.textoClinico), detalle: leer(v, 'detalle', reglas.textoClinico),
  };
}

// modal.indice: cual se cambia; sin indice es nueva
export async function guardarEnfermedad(modal, v) {
  const datos = leerEnfermedad(v);
  const lista = modal.ficha?.enfermedades ?? [];
  if (lista.some((e, i) => i !== modal.indice && e.nombre.toLowerCase() === datos.nombre.toLowerCase())) falla('Ya está en su lista: tócala para cambiarla.', 'nombre');
  const enfermedades = modal.indice === undefined ? [...lista, datos] : lista.map((e, i) => (i === modal.indice ? datos : e));
  await enviarFicha(modal, { enfermedades }, 'Enfermedad guardada');
}

export const quitarEnfermedad = modal => enviarFicha(modal, { enfermedades: modal.ficha.enfermedades.filter((e, i) => i !== modal.indice) }, 'Enfermedad quitada');

async function enviarFicha(modal, cambios, aviso) {
  // con la ficha que se abrio: si otra persona la cambio, el servidor avisa
  const res = await enviar(() => guardarFichaAPI(modal.residenteId, { ...modal.ficha, ...cambios, _rev: modal.ficha?._rev }));
  const guardada = fichaDesdeDoc(res);
  estado.fichas = [...(estado.fichas ?? []).filter(f => f.residenteId !== guardada.residenteId), guardada];
  estado.modal = null;
  mostrarToast(aviso);
  refrescar();
}

// ---------- registros ----------
function leerSignos(v) {
  const signos = {};
  for (const [clave, nombre, , decimales, min, max] of signosVitales) {
    const valor = leer(v, `signo-${clave}`, numero({ min, max, decimales, que: nombre.toLowerCase(), opcional: true }));
    if (valor !== null) signos[clave] = valor;
  }
  if (('sistolica' in signos) !== ('diastolica' in signos)) falla('La presión lleva los dos números.', 'sistolica' in signos ? 'signo-diastolica' : 'signo-sistolica');
  if (signos.diastolica >= signos.sistolica) falla('Tiene que ser menor que la sistólica.', 'signo-diastolica');
  return signos;
}

const leerCuando = v => ({ fecha: leer(v, 'fecha', reglas.fechaPasada), hora: leer(v, 'hora', reglas.hora) });

// filas: las claves de los medicamentos que se ven en la consulta
function leerRecetas(v, filas) {
  return filas
    .filter(n => ['nombre', 'dosis', 'frecuencia'].some(c => String(v[`med-${n}-${c}`] ?? '').trim()))
    .map(n => ({
      nombre: leer(v, `med-${n}-nombre`, reglas.medicamento),
      dosis: leer(v, `med-${n}-dosis`, reglas.dosis),
      frecuencia: leer(v, `med-${n}-frecuencia`, reglas.frecuencia),
    }));
}

function leerClase(v) {
  if (!permitido(v.clase, clasesAtencion.map(([c]) => c))) falla('Elige qué fue.', 'clase');
  return v.clase;
}

export function leerVisita(v, filas) {
  const clases = v.clases.split(',').filter(Boolean);
  if (!clases.length) falla('Marca qué fue.', 'motivo');
  const esConsulta = clases[0] === 'Consulta';
  const soloAnio = v['solo-anio'] === 'on';
  const datos = {
    clases,
    soloAnio,
    ...(soloAnio ? { fecha: `${leer(v, 'anio', reglas.anio)}-01-01`, hora: '' } : leerCuando(v)),
    salida: conInternado(clases) && v.salida ? leer(v, 'salida', reglas.fechaPasada) : '',
    lugar: leer(v, 'lugar', reglas.lugarAtencion),
    acompanante: leer(v, 'acompanante', reglas.acompanante),
    doctor: leer(v, 'doctor', esConsulta ? reglas.doctor : reglas.doctorOpcional),
    especialidad: leer(v, 'especialidad', reglas.especialidad),
    motivo: leer(v, 'motivo', reglas.motivo),
    signos: leerSignos(v),
    examen: leer(v, 'examen', reglas.textoClinico),
    diagnosticos: leer(v, 'diagnosticos', reglas.diagnosticos),
    medicamentos: leerRecetas(v, filas),
    estudios: leer(v, 'estudios', reglas.textoClinico),
    indicaciones: leer(v, 'indicaciones', reglas.textoClinico),
    activar: v.activar === 'on',
  };
  if (datos.salida && datos.salida < datos.fecha) falla('No puede ser antes de que entró.', 'salida');
  if (v['proxima-fecha'] || v['proxima-hora']) {
    datos.proxima = {
      fecha: leer(v, 'proxima-fecha', reglas.fechaCita), hora: leer(v, 'proxima-hora', reglas.hora),
      doctor: datos.doctor, especialidad: datos.especialidad,
      motivo: esConsulta ? datos.motivo : `Control: ${datos.motivo}`.slice(0, 120),
    };
  }
  return datos;
}

export function leerToma(v) {
  const signos = leerSignos(v);
  if (!Object.keys(signos).length) falla('Escribe al menos un signo vital.');
  return { ...leerCuando(v), signos };
}

export function leerMedicamento(v) {
  const datos = {
    nombre: leer(v, 'nombre', reglas.medicamento), dosis: leer(v, 'dosis', reglas.dosis), frecuencia: leer(v, 'frecuencia', reglas.frecuencia),
    desde: leer(v, 'desde', reglas.fechaPasada), hasta: v.hasta ? leer(v, 'hasta', reglas.fechaPasada) : '', nota: leer(v, 'nota', reglas.detalle),
  };
  if (datos.hasta && datos.hasta < datos.desde) falla('No puede ser antes del inicio.', 'hasta');
  return datos;
}

// m: el medicamento como estaba
export function leerCambioDosis(v, m) {
  const dosis = leer(v, 'dosis', reglas.dosis);
  const frecuencia = leer(v, 'frecuencia', reglas.frecuencia);
  if (!dosis) falla('Escribe la dosis nueva.', 'dosis');
  if (dosis === m.dosis && frecuencia === m.frecuencia) falla('Es la misma que ya toma.', 'dosis');
  const fecha = leer(v, 'fecha', reglas.fechaPasada);
  if (fecha < [m.desde, ...(m.cambios ?? []).map(c => c.fecha)].sort().at(-1)) falla('No puede ser antes del cambio anterior.', 'fecha');
  return {
    nombre: m.nombre, dosis, frecuencia, desde: m.desde, hasta: '', nota: m.nota,
    cambio: { fecha, doctor: leer(v, 'doctor', reglas.doctorOpcional), motivo: leer(v, 'motivo', reglas.detalle) },
  };
}

export function leerEpisodio(v) {
  if (!permitido(v.clase, clasesEpisodio)) falla('Elige qué fue.', 'clase');
  const minutos = minutosDe(v.minutos);
  if (minutos > 1440) falla('Puede durar hasta 24 horas.', 'minutos');
  return {
    ...leerCuando(v), clase: v.clase,
    minutos,
    descripcion: leer(v, 'descripcion', reglas.textoClinico), accion: leer(v, 'accion', reglas.textoClinico),
  };
}

export function leerCita(v) {
  if (!v.residente) falla('Elige el niño.', 'residente');
  const estadoCita = v.estado || 'pendiente';
  if (!permitido(estadoCita, estadosCita.map(([e]) => e))) falla('Elige el estado.', 'estado');
  return {
    residenteId: v.residente, fecha: leer(v, 'fecha', reglas.fechaCita), hora: leer(v, 'hora', reglas.hora), estado: estadoCita, clase: leerClase(v),
    doctor: leer(v, 'doctor', reglas.doctorOpcional), especialidad: leer(v, 'especialidad', reglas.especialidad), motivo: leer(v, 'motivo', reglas.motivo),
  };
}

const avisos = { visita: 'Atención guardada', signos: 'Signos vitales guardados', medicamento: 'Medicamento guardado', episodio: 'Episodio guardado', cita: 'Cita guardada' };

// modal.registro: el que se cambia (o nada si es nuevo)
export async function guardarRegistro(tipo, modal, datos) {
  const { registro } = modal;
  const { residenteId = modal.residenteId, ...campos } = datos;
  const res = await enviar(() => guardarRegistroAPI(tipo, { ...campos, residente_id: residenteId, _rev: registro?._rev, cita_id: modal.citaId }, registro?.id));
  estado.modal = null;
  mostrarToast(res.faltan?.length ? `Atención guardada, pero no se pudo guardar: ${res.faltan.join(', ')}` : avisos[tipo]);
  await actualizar(tipo, res);
}

export async function borrarRegistro(tipo, registro) {
  await enviar(() => borrarRegistroAPI(tipo, registro.id, registro._rev));
  estado.modal = null;
  mostrarToast('Registro borrado');
  if (tipo === 'cita') estado.citas = estado.citas.filter(c => c.id !== registro.id);
  await actualizar(null);
}

// vuelve a leer lo que pudo cambiar; ya se guardo: si falla, no es un error del formulario
async function actualizar(tipo, res) {
  if (tipo === 'cita') estado.citas = [...(estado.citas ?? []).filter(c => c.id !== res._id), registroDesdeDoc(res)];
  if (tipo === 'visita') {
    try {
      estado.citas = (await getCitasAPI()).map(registroDesdeDoc);
    } catch (err) {
      console.error('No se pudieron cargar las citas:', err);
    }
  }
  refrescar();
  if (estado.clinica.residenteId) await cargarRegistros();
}
