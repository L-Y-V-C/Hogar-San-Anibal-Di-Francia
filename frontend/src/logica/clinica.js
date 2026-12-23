// Historial clínico: la ficha de cada niño. Sin pantalla
import { meses } from './comunes.js';
import { nombreCompleto } from './roperia.js';

// igual que en backend/api/clinica.py
export const tiposSangre = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

export const sexos = ['Masculino', 'Femenino'];
export const clasesHoja = ['Consulta', 'Análisis', 'Receta', 'Operación', 'Hospitalización', 'Otro'];
export const clasesEpisodio = ['Convulsión', 'Espasmo', 'Ausencia', 'Otro'];
export const estadosCita = [['pendiente', 'Pendiente'], ['atendida', 'Atendida'], ['cancelada', 'Cancelada']];
export const especialidades = ['Pediatría', 'Neurología', 'Psiquiatría', 'Psicología', 'Traumatología', 'Medicina física y rehabilitación', 'Odontología', 'Oftalmología', 'Medicina general'];

export const duracion = { unidades: [['segundo', 'segundos'], ['minuto', 'minutos'], ['hora', 'horas']], normal: 1 };

// (2, veces, 2) -> '2 veces al mes'; '' sin numero
export const textoCantidad = (n, { unidades }, cual) => (Number(n) > 0 ? `${Number(n)} ${unidades[cual][Number(n) === 1 ? 0 : 1]}` : '');

// '2 veces al mes' -> { n: '2', cual: 2 }; null si se escribio de otra forma
export function leerCantidad(texto, { unidades, normal }) {
  if (!texto) return { n: '', cual: normal };
  const [, n, unidad] = texto.match(/^(\d+) (.+)$/) ?? [];
  const cual = unidades.findIndex(u => u.includes(unidad));
  return n && cual >= 0 ? { n, cual } : null;
}

// la duracion se guarda en minutos: 0.5 -> '30 segundos'
export function textoDuracion(minutos) {
  if (minutos == null) return '';
  return Number.isInteger(minutos) ? textoCantidad(minutos, duracion, 1) : textoCantidad(Math.round(minutos * 60), duracion, 0);
}
export function minutosDe(texto) {
  const { n, cual } = leerCantidad(texto, duracion) ?? {};
  return n ? Math.round(Number(n) * [1 / 60, 1, 60][cual] * 100) / 100 : null;
}

export const familia = ['Madre', 'Padre', 'Hermano o hermana', 'Abuela materna', 'Abuelo materno', 'Abuela paterna', 'Abuelo paterno', 'Tío o tía', 'Primo o prima', 'Otro familiar'];
// las del esquema de vacunas del Perú; se puede escribir otra
const vacunas = ['BCG', 'Hepatitis B', 'Pentavalente', 'Polio', 'Neumococo', 'Rotavirus', 'Influenza', 'SPR', 'Varicela', 'Fiebre amarilla', 'Hepatitis A', 'DPT', 'Tétanos y difteria (dT)', 'VPH', 'COVID-19'];

// [tipo, que es, color, las mas comunes]; con las comunes se sabe el tipo al escribir
export const tiposEnfermedad = [
  ['Neurológica', 'cerebro y nervios', 'morado', ['Epilepsia', 'Parálisis cerebral', 'Hidrocefalia', 'Microcefalia', 'Migraña', 'Síndrome de West']],
  ['Respiratoria', 'pulmones y bronquios', 'azul', ['Asma', 'Bronquitis', 'Neumonía', 'Rinitis alérgica']],
  ['Cardíaca', 'corazón', 'rojo', ['Soplo en el corazón', 'Cardiopatía congénita', 'Arritmia', 'Presión alta']],
  ['Digestiva', 'estómago e intestinos', 'naranja', ['Reflujo', 'Gastritis', 'Estreñimiento']],
  ['Infecciosa', 'por virus, bacterias o parásitos', 'amarillo', ['Varicela', 'Tuberculosis', 'Hepatitis', 'Dengue', 'COVID-19', 'Parasitosis']],
  ['Desarrollo y conducta', 'aprendizaje, ánimo, conducta', 'celeste', ['Autismo', 'TDAH', 'Discapacidad intelectual', 'Ansiedad', 'Depresión']],
  ['Genética', 'de nacimiento', 'verde', ['Síndrome de Down']],
  ['Huesos y músculos', 'columna, cadera, piernas', 'azul', ['Escoliosis', 'Displasia de cadera', 'Distrofia muscular']],
  ['Sangre y hormonas', 'azúcar, tiroides, anemia', 'rojo', ['Anemia', 'Diabetes', 'Hipotiroidismo', 'Obesidad']],
  ['Piel', 'manchas, heridas, picazón', 'naranja', ['Dermatitis', 'Dermatitis atópica', 'Psoriasis']],
  ['Vista y oído', 'ojos y oídos', 'celeste', ['Miopía', 'Astigmatismo', 'Estrabismo', 'Hipoacusia', 'Otitis']],
  ['Otra', 'ninguna de estas', 'gris', []],
];
export const estadosEnfermedad = ['La tiene ahora', 'Controlada', 'En estudio', 'Ya se curó'];

// 'asma bronquial' -> 'Respiratoria'; '' si no se conoce
export function tipoDe(nombre) {
  const buscado = ` ${sinTildes(nombre.trim())} `;
  return tiposEnfermedad.find(([, , , comunes]) => comunes.some(c => buscado.includes(` ${sinTildes(c)} `)))?.[0] ?? '';
}
export const colorTipo = tipo => tiposEnfermedad.find(([t]) => t === tipo)?.[2] ?? 'gris';

// 'La tiene ahora · Desde: los 3 años'; si ya se curo, solo cuando fue
export const resumenEnfermedad = x => {
  const desde = x.desde && (x.estado === 'Ya se curó' ? x.desde : `Desde: ${x.desde[0].toLowerCase()}${x.desde.slice(1)}`);
  return [x.estado, desde].filter(Boolean).join(' · ');
};

// lo que se pregunta de la familia; se puede agregar otra
export const problemasFamilia = ['Epilepsia o convulsiones', 'Discapacidad', 'Salud mental', 'Alcohol', 'Drogas', 'Cáncer', 'Diabetes', 'Presión alta', 'Problemas del corazón', 'Asma', 'Tuberculosis', 'Alergia a medicinas'];

// una linea por problema, con todos los que lo tienen: 'Madre, Padre'
export function juntarFamiliares(lista) {
  const juntos = new Map();
  for (const { nombre, quien, detalle = '' } of lista) {
    const clave = sinTildes(nombre);
    const antes = juntos.get(clave) ?? { nombre, quien: '', detalle: '' };
    const unir = (a, b, con) => [...new Set([...a.split(con), ...b.split(con)])].filter(Boolean).join(con);
    juntos.set(clave, { nombre: antes.nombre, quien: unir(antes.quien, quien, ', '), detalle: unir(antes.detalle, detalle, '. ') });
  }
  return [...juntos.values()];
}

// listas de la ficha, una fila por cosa; columna: [clave, titulo, ejemplo, sugeridas o 'fecha']
export const listasFicha = {
  terapias: { titulo: 'Terapias', otra: 'Agregar otra terapia', columnas: [['nombre', 'TERAPIA', 'Física, de lenguaje'], ['frecuencia', 'CADA CUÁNTO (OPCIONAL)', '2 veces a la semana']] },
  vacunas: { titulo: 'Vacunas', otra: 'Agregar otra vacuna', columnas: [['nombre', 'VACUNA', 'Influenza', { sugeridas: vacunas }], ['dosis', 'DOSIS', '1.ª dosis'], ['fecha', 'FECHA', '', 'fecha']] },
};

// lo que se muestra de cada fila: [lo principal, lo demas]
export const textoFila = {
  terapias: x => [x.nombre, x.frecuencia],
  vacunas: x => [x.nombre, [x.dosis, fechaCorta(x.fecha)].filter(Boolean).join(' · ')],
};

// [clave, nombre, unidad, decimales, minimo, maximo]
export const signosVitales = [
  ['talla', 'Talla', 'cm', 1, 30, 230], ['peso', 'Peso', 'kg', 1, 1, 300], ['temperatura', 'Temperatura', '°C', 1, 30, 45],
  ['respiratoria', 'Frec. respiratoria', 'por min', 0, 5, 100], ['sistolica', 'Presión sistólica', 'mmHg', 0, 40, 260],
  ['diastolica', 'Presión diastólica', 'mmHg', 0, 20, 180], ['cardiaca', 'Frec. cardiaca', 'por min', 0, 20, 250], ['saturacion', 'Saturación de oxígeno', '%', 0, 50, 100],
];

// casa: grupo de la lista; registros: los del niño abierto; dia: el elegido en la agenda
// grupo: el del resumen por el que se filtra la lista
export const clinicaVacia = () => ({ residenteId: null, casa: 'Todas', grupo: null, registros: null, fallo: false, dia: null });

// con cuantos dias antes se avisa que un documento vence
export const diasAviso = 60;

const documento = d => ({ numero: d?.numero || '', vence: d?.vence || '' });

export function fichaDesdeDoc(doc) {
  return {
    id: doc._id,
    _rev: doc._rev,
    residenteId: doc.residente_id,
    nacimiento: doc.nacimiento || '',
    sangre: doc.sangre || '',
    alergias: doc.alergias ?? [],
    otrasAlergias: doc.otrasAlergias ?? [],
    sexo: doc.sexo || '',
    dni: doc.dni || '',
    notas: doc.notas || '',
    // las de antes no tenian tipo
    enfermedades: (doc.enfermedades ?? []).map(e => ({ ...e, tipo: e.tipo ?? tipoDe(e.nombre) })),
    terapias: doc.terapias ?? [],
    // la mas nueva primero
    vacunas: [...(doc.vacunas ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    familiares: juntarFamiliares(doc.familiares ?? []),
    sinAlergias: doc.sinAlergias === true,
    certificado: documento(doc.certificado),
    conadis: documento(doc.conadis),
    actualizado: doc.actualizado || '',
    actualizadoPor: doc.actualizadoPor || '',
  };
}

const dos = n => String(n).padStart(2, '0');
export const isoDe = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

// '2012-05-10' -> '10 may 2012'
export function fechaCorta(iso) {
  if (!iso) return '';
  const [anio, mes, dia] = iso.split('-');
  return `${dia} ${meses[Number(mes) - 1]} ${anio}`;
}

export const nombresMes = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const diasSemana = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

// como se escribe una fecha en los campos: '2012-05-10' <-> '10/05/2012'
export const textoDeIso = iso => (iso ? iso.split('-').reverse().join('/') : '');
export function isoDeTexto(texto) {
  const [, dia, mes, anio] = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) ?? [];
  if (!anio) return '';
  const fecha = new Date(Number(anio), Number(mes) - 1, Number(dia));
  const iso = `${anio}-${mes}-${dia}`;
  // 31/02 pasaria a marzo: no es una fecha
  return isoDe(fecha) === iso ? iso : '';
}

// las barras y los dos puntos se ponen solos al escribir; antes: lo que habia (para poder borrarlos)
const conSeparador = (cortes, signo) => (texto, antes = '') => {
  const numeros = texto.replace(/\D/g, '').slice(0, cortes.at(-1));
  let listo = '';
  for (const [i, n] of [...numeros].entries()) listo += n + (cortes.slice(0, -1).includes(i + 1) ? signo : '');
  return texto.length < antes.length && listo.endsWith(signo) ? listo.slice(0, -1) : listo;
};
export const conBarras = conSeparador([2, 4, 8], '/');

// '15:30' -> '3:30 p. m.'
export const textoHora = hora => {
  if (!hora) return '';
  const [h, m] = hora.split(':');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'a. m.' : 'p. m.'}`;
};
// '15:30' -> { h: '3', m: '30', mitad: 'p. m.' }; lo que quedo a medias, '3:30 ', se deja igual
export function partesHora(hora = '') {
  const [, h, m, mitad] = (/^\d\d:\d\d$/.test(hora) ? textoHora(hora) : hora).match(/^(\d*):(\d*) ?(.*)$/) ?? ['', '', '', ''];
  return { h, m, mitad };
}
// al reves, para guardar; si falta algo no queda como hora y el formulario avisa
export function horaDe({ h, m, mitad }) {
  if (!h && !m) return '';
  const n = Number(h);
  // 15 ya dice que es en la tarde
  const veinticuatro = h && (n === 0 || n > 12);
  if (!h || n > 23 || (!veinticuatro && !mitad)) return `${h}:${m} ${mitad}`;
  return `${dos(veinticuatro ? n : (n % 12) + (mitad === 'p. m.' ? 12 : 0))}:${m.padStart(2, '0')}`;
}

// '2026-12-22T15:55:55+00:00' -> '22 dic 2026, 10:55' (hora de esta computadora)
export const fechaHora = momento => {
  const d = new Date(momento);
  return `${fechaCorta(isoDe(d))}, ${textoHora(`${dos(d.getHours())}:${dos(d.getMinutes())}`)}`;
};

// años cumplidos; null sin fecha
export function edadDe(nacimiento, hoy = new Date()) {
  if (!nacimiento) return null;
  const [anio, mes, dia] = nacimiento.split('-').map(Number);
  const cumplio = hoy.getMonth() + 1 > mes || (hoy.getMonth() + 1 === mes && hoy.getDate() >= dia);
  return hoy.getFullYear() - anio - (cumplio ? 0 : 1);
}

export function textoEdad(nacimiento, hoy) {
  const edad = edadDe(nacimiento, hoy);
  if (edad === null) return '';
  return edad === 0 ? 'Menos de 1 año' : `${edad} ${edad === 1 ? 'año' : 'años'}`;
}

export const todasLasAlergias = ficha => [...(ficha?.alergias ?? []), ...(ficha?.otrasAlergias ?? [])];

// 'tiene', 'ninguna' o 'falta' (todavia no se pregunto)
export function estadoAlergias(ficha) {
  if (todasLasAlergias(ficha).length) return 'tiene';
  return ficha?.sinAlergias ? 'ninguna' : 'falta';
}

// { texto, color } de un documento que vence; null sin fecha
export function estadoVence(vence, hoy = new Date()) {
  if (!vence) return null;
  if (vence < isoDe(hoy)) return { texto: 'Vencido', color: 'rojo' };
  const limite = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + diasAviso);
  return vence <= isoDe(limite) ? { texto: 'Por vencer', color: 'naranja' } : { texto: 'Vigente', color: 'verde' };
}

export const sinTildes = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// por grupo y nombre, con o sin tildes
export function filtrarNinos(residentes, { casa = 'Todas', texto = '' } = {}) {
  const buscado = sinTildes(texto.trim());
  return residentes
    .filter(r => casa === 'Todas' || r.casa === casa)
    .filter(r => sinTildes(nombreCompleto(r)).includes(buscado));
}

export const registroDesdeDoc = doc => ({
  ...doc, id: doc._id, residenteId: doc.residente_id,
  ...(doc.tipo === 'visita' && { clases: doc.clases ?? ['Consulta'] }),
  // las citas de antes no decian que eran
  // las primeras hojas tenian un solo archivo
  ...(['hoja', 'referencia', 'visita'].includes(doc.tipo) && { paginas: doc.paginas ?? (doc.archivo ? [{ id: 'archivo', tipo: doc.archivo }] : []) }),
  ...(doc.tipo === 'cita' && { clase: doc.clase || 'Consulta' }),
});

// que fue cada atencion: [clase, titulo del motivo, ejemplo, titulo de lo que paso]
// una ida al hospital puede ser varias a la vez; los titulos son los de la ultima de esta lista que se marco
export const clasesAtencion = [
  ['Consulta', 'MOTIVO', 'Control mensual', 'LO QUE ENCONTRÓ EL DOCTOR'],
  ['Emergencia', 'QUÉ TUVO', 'Fiebre muy alta', 'QUÉ LE HICIERON'],
  ['Hospitalización', 'POR QUÉ SE QUEDÓ INTERNADO', 'Neumonía', 'QUÉ LE HICIERON'],
  ['Operación', 'DE QUÉ LO OPERARON', 'Apendicitis', 'CÓMO SALIÓ LA OPERACIÓN'],
];
export const titulosAtencion = clases => clasesAtencion.findLast(([c]) => clases.includes(c)) ?? clasesAtencion[0];

// la consulta va sola; las demas se pueden juntar
export function marcarClase(clases, clase) {
  if (clase === 'Consulta') return ['Consulta'];
  const otras = clases.filter(c => c !== 'Consulta' && c !== clase);
  return clases.includes(clase) ? otras : [...otras, clase];
}

// ['Emergencia', 'Hospitalización'] -> 'Emergencia y hospitalización'
export function textoClases(clases) {
  const texto = clases.map((c, i) => (i ? c.toLowerCase() : c));
  return texto.length > 1 ? `${texto.slice(0, -1).join(', ')} y ${texto.at(-1)}` : texto[0];
}

export const conInternado = clases => clases.includes('Hospitalización');
export const internado = v => conInternado(v.clases) && !v.salida && !v.soloAnio;
export const fechaVisita = v => (v.soloAnio ? v.fecha.slice(0, 4) : fechaCorta(v.fecha));

const cuando = r => `${r.fecha} ${r.hora || '00:00'} ${r.creado ?? ''}`;
export const masReciente = (a, b) => cuando(b).localeCompare(cuando(a));
export const masProxima = (a, b) => cuando(a).localeCompare(cuando(b));

// hojas antiguas: el año mas nuevo primero, las que no tienen año al final; en cada año, como se subieron
const hojasEnOrden = hojas => hojas.sort((a, b) => b.anio.localeCompare(a.anio) || a.creado.localeCompare(b.creado));
// en que pestaña de sus antecedentes sale cada hoja
export const temaDeHoja = ({ clase }) => ({ Consulta: 'consultas', Operación: 'operaciones', Hospitalización: 'operaciones' })[clase] ?? 'hojas';
export const temaDeVisita = ({ clases }) => (clases.some(c => ['Operación', 'Hospitalización'].includes(c)) ? 'operaciones' : 'consultas');
// en una atencion, las fotos de la receta van aparte de las de la hoja
export const deReceta = pagina => pagina.id.startsWith('receta-');
export const esPdf = pagina => pagina.tipo === 'application/pdf';
export const textoPaginas = ({ paginas }) => (paginas.length > 1 ? `${paginas.length} archivos` : paginas[0] && esPdf(paginas[0]) ? 'PDF' : 'Foto');

// '2026-12-12' -> 'hace 11 días'
export function haceCuanto(iso, hoy = new Date()) {
  const [a, m, d] = iso.split('-').map(Number);
  const dias = Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(a, m - 1, d)) / (24 * 60 * 60 * 1000));
  if (dias < 1) return 'hoy';
  if (dias < 60) return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
  return dias < 730 ? `hace ${Math.floor(dias / 30.4)} meses` : `hace ${Math.floor(dias / 365.25)} años`;
}

// lo que manda el servidor -> listas con lo mas nuevo primero
export function registrosDesdeDocs(datos) {
  const lista = tipo => (datos[tipo] ?? []).map(registroDesdeDoc).sort(masReciente);
  const medicamentos = (datos.medicamento ?? []).map(registroDesdeDoc).sort((a, b) => a.nombre.localeCompare(b.nombre));
  // la foto del DNI se guarda igual que las hojas, pero va en sus datos
  const hojas = hojasEnOrden((datos.hoja ?? []).map(registroDesdeDoc));
  return { visitas: lista('visita'), signos: lista('signos'), episodios: lista('episodio'), referencias: lista('referencia'), hojas: hojas.filter(h => h.clase !== 'DNI'), fotosDni: hojas.filter(h => h.clase === 'DNI'), medicamentos };
}

const redondo = n => Math.round(n * 10) / 10;
export const imcDe = (talla, peso) => (talla && peso ? redondo(peso / (talla / 100) ** 2) : null);

// cada signo con su historial, lo mas nuevo primero: los medidos en consultas y los sueltos
export function historialSignos({ visitas, signos }) {
  const tomas = [...visitas, ...signos].filter(r => Object.keys(r.signos ?? {}).length).sort(masReciente);
  const de = leer => tomas.map(t => ({ fecha: t.fecha, valor: leer(t.signos) })).filter(x => x.valor != null);
  const uno = clave => de(s => s[clave]);
  return [
    { clave: 'talla', nombre: 'Talla', unidad: 'cm', datos: uno('talla') },
    { clave: 'peso', nombre: 'Peso', unidad: 'kg', datos: uno('peso') },
    { clave: 'imc', nombre: 'Masa corporal', unidad: 'kg/m²', datos: de(s => imcDe(s.talla, s.peso)) },
    { clave: 'temperatura', nombre: 'Temperatura', unidad: '°C', datos: uno('temperatura') },
    { clave: 'presion', nombre: 'Presión arterial', unidad: 'mmHg', datos: de(s => (s.sistolica ? `${s.sistolica}/${s.diastolica}` : null)) },
    { clave: 'cardiaca', nombre: 'Frec. cardiaca', unidad: 'por min', datos: uno('cardiaca') },
    { clave: 'respiratoria', nombre: 'Frec. respiratoria', unidad: 'por min', datos: uno('respiratoria') },
    { clave: 'saturacion', nombre: 'Saturación', unidad: '%', datos: uno('saturacion') },
  ];
}

export const textoReceta = m => [m.dosis, m.frecuencia].filter(Boolean).join(' · ');

// al recetar: el que ya toma con ese nombre, o uno parecido ('Clonazepam' y 'Clonazepam 2 mg')
export function yaLoToma(activos, nombre) {
  const buscado = nombre.trim().toLowerCase();
  const primera = t => sinTildes(t.trim()).split(' ')[0];
  if (buscado.length < 3) return {};
  const igual = activos.find(m => m.nombre.toLowerCase() === buscado);
  return igual ? { igual } : { parecido: activos.find(m => primera(m.nombre) === primera(nombre)) };
}

// los cambios de dosis, del ultimo al primero, con lo que tomaba antes y despues
export function cambiosDosis(m) {
  const cambios = m.cambios ?? [];
  return cambios.map((c, i) => ({ ...c, antes: textoReceta(c), despues: textoReceta(cambios[i + 1] ?? m) })).reverse();
}

// pendiente de un dia que ya paso: falta decir si se atendio
export const citaPasada = (c, hoy = new Date()) => c.estado === 'pendiente' && c.fecha < isoDe(hoy);
export const citasPendientes = (citas, hoy = new Date()) => citas.filter(c => c.estado === 'pendiente' && c.fecha >= isoDe(hoy)).sort(masProxima);

// para el resumen de la lista: que niños hay en cada grupo y por que ([{ r, detalle }])
export function gruposNinos(residentes, fichas, citas, hoy = new Date()) {
  const enSemana = isoDe(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 7));
  const proximas = citasPendientes(citas, hoy).filter(c => c.fecha <= enSemana);
  const porRenovar = d => ['Vencido', 'Por vencer'].includes(estadoVence(d?.vence, hoy)?.texto);
  const grupo = detalleDe => residentes.map(r => ({ r, detalle: detalleDe(r, fichas.get(r.id)) })).filter(x => x.detalle != null);
  return {
    sinFicha: grupo((r, f) => (f ? null : '')),
    preguntar: grupo((r, f) => (f && estadoAlergias(f) === 'falta' ? '' : null)),
    alergias: grupo((r, f) => todasLasAlergias(f).join(', ') || null),
    documentos: grupo((r, f) => [porRenovar(f?.certificado) && 'certificado', porRenovar(f?.conadis) && 'CONADIS'].filter(Boolean).join(' y ') || null),
    citas: grupo(r => {
      const cita = proximas.find(c => c.residenteId === r.id);
      return cita ? fechaCorta(cita.fecha).slice(0, 6) : null;
    }),
  };
}

// Inicio: lo que falta hacer, lo mas urgente primero
export function porHacer(residentes, fichas, citas, hoy = new Date()) {
  const deNino = new Map(fichas.map(f => [f.residenteId, f]));
  const ninos = new Map(residentes.map(r => [r.id, r]));
  const grupos = gruposNinos(residentes, deNino, citas, hoy);
  const atrasadas = citas.filter(c => citaPasada(c, hoy) && ninos.has(c.residenteId)).sort(masProxima);
  const documentos = residentes.flatMap(r => ['certificado', 'conadis'].map(cual => ({ tipo: 'documento', r, cual, vence: deNino.get(r.id)?.[cual]?.vence })))
    .map(d => ({ ...d, vencido: estadoVence(d.vence, hoy)?.texto === 'Vencido', urge: ['Vencido', 'Por vencer'].includes(estadoVence(d.vence, hoy)?.texto) }))
    .filter(d => d.urge).sort((a, b) => a.vence.localeCompare(b.vence));
  return [
    ...atrasadas.map(cita => ({ tipo: 'cita', cita, r: ninos.get(cita.residenteId) })),
    ...documentos,
    ...['preguntar', 'sinFicha'].filter(g => grupos[g].length).map(g => ({ tipo: g, ninos: grupos[g].map(x => x.r) })),
  ];
}

// 'Vacunas: BCG, Influenza, Influenza' -> { titulo: 'Vacunas (3)', nombres: ['BCG', 'Influenza (2)'], ocultos: 0 }
// ocultos: cuantos quedan si solo se ven tres nombres
export function partirCambio(que) {
  const [, titulo, resto] = que.match(/^(Enfermedades|Terapias|Vacunas|Antecedentes familiares): (.+)$/) ?? [];
  if (!titulo) return { titulo: que, nombres: [], ocultos: 0 };
  const todos = resto.split(', ');
  const veces = n => todos.filter(x => x === n).length;
  const unicos = [...new Set(todos)];
  return {
    titulo: `${titulo} (${todos.length})`,
    nombres: unicos.map(n => (veces(n) > 1 ? `${n} (${veces(n)})` : n)),
    ocultos: unicos.slice(3).reduce((suma, n) => suma + veces(n), 0),
  };
}

// semanas del mes (de lunes a domingo) con sus fechas
export function semanasDelMes(anio, mes) {
  const primero = new Date(anio, mes, 1);
  const dia = new Date(anio, mes, 1 - ((primero.getDay() + 6) % 7));
  const semanas = [];
  do {
    semanas.push(Array.from({ length: 7 }, () => {
      const celda = { iso: isoDe(dia), numero: dia.getDate(), delMes: dia.getMonth() === mes };
      dia.setDate(dia.getDate() + 1);
      return celda;
    }));
  } while (dia.getMonth() === mes);
  return semanas;
}

// registros ya ordenados -> [{ mes: 'Diciembre 2026', registros }]
export const porMes = registros => [...Map.groupBy(registros, r => (r.soloAnio ? r.fecha.slice(0, 4) : `${nombresMes[Number(r.fecha.slice(5, 7)) - 1]} ${r.fecha.slice(0, 4)}`))]
  .map(([mes, lista]) => ({ mes, registros: lista }));

export const buscarVisitas = (visitas, texto) => {
  const buscado = sinTildes(texto.trim());
  return visitas.filter(v => sinTildes([...v.clases, v.motivo, v.doctor, v.especialidad, v.lugar, v.acompanante, ...v.diagnosticos, ...v.medicamentos.map(m => m.nombre)].join(' ')).includes(buscado));
};

// accion: 'Todos', 'agregó', 'cambió' o 'borró'; nombres: id del niño -> nombre
export const filtrarCambios = (cambios, { accion = 'Todos', texto = '' }, nombres) => {
  const buscado = sinTildes(texto.trim());
  return cambios.filter(c => (accion === 'Todos' || c.accion === accion) && sinTildes(`${c.quien} ${c.que} ${nombres.get(c.residente_id) ?? ''}`).includes(buscado));
};
