// Excel del historial clínico: la ficha de un niño o la lista de todos
import { estadoAlergias, fechaCorta, isoDe, textoEdad, textoReceta } from './clinica.js';
import { nombreCompleto } from './roperia.js';
import { negrita, paraArchivo, texto } from './exportar.js';

const fecha = iso => (iso ? { value: new Date(iso + 'T00:00:00'), type: Date, format: 'dd/mm/yyyy', align: 'left' } : { value: null });
const hoja = 'Historial clínico';
const activos = medicamentos => medicamentos.filter(m => !m.hasta).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
// sin preguntar no es lo mismo que no tener
const alergiasDe = (ficha, lista) => {
  if (lista?.length) return lista.join(', ');
  return { tiene: 'Ninguna anotada', ninguna: 'No tiene', falta: 'Falta preguntar' }[estadoAlergias(ficha)];
};
const documento = d => [d?.numero, d?.vence && `vence ${fechaCorta(d.vence)}`].filter(Boolean).join(' · ');

export const nombreArchivoClinico = (r, hoy = new Date()) => `${r ? paraArchivo(nombreCompleto(r)) : 'historial-clinico'}_${isoDe(hoy)}.xlsx`;

// para imprimir: todo el ancho en una hoja, numero de pagina y los titulos se repiten en cada hoja
const alImprimir = repetir => ({
  files: {
    transform: {
      'xl/worksheets/sheet{id}.xml': {
        transform: xml => xml
          .replace(/<worksheet[^>]*>/, '$&<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>')
          .replace(/<pageMargins[^>]*\/>/, '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.3" footer="0.3"/>')
          .replace(/<pageSetup ([^>]*)\/>/, '<pageSetup $1 fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;CPágina &amp;P de &amp;N</oddFooter></headerFooter>'),
      },
      'xl/workbook.xml': {
        transform: xml => (repetir ? xml.replace('<definedNames/>', `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'${hoja}'!${repetir}</definedName></definedNames>`) : xml),
      },
    },
  },
});

// ---------- un niño ----------
const ancho = 4;
const verde = { fontWeight: 'bold', textColor: '#ffffff', backgroundColor: '#1f7f5f' };
const gris = '#6b7a75';
const enLinea = celda => ({ ...celda, wrap: true, alignVertical: 'top', bottomBorderStyle: 'thin', bottomBorderColor: '#d5ddd9' });
const completar = celdas => [...celdas, ...Array(ancho - celdas.length).fill(null)];
const deLado = (celda, desde = 0) => completar([...Array(desde).fill(null), { ...celda, columnSpan: ancho - desde }]);
const titulo = t => deLado({ value: t, ...verde });
const dato = (nombre, celda) => [enLinea(negrita(nombre)), ...deLado(enLinea({ align: 'left', ...celda }), 1).slice(1)];
const cabecera = nombres => nombres.map(n => ({ ...negrita(n), backgroundColor: '#e6f5ee', wrap: true, alignVertical: 'top' }));
const fila = celdas => celdas.map(c => enLinea(typeof c === 'string' ? texto(c) : c));

export function filasFicha(r, ficha, medicamentos, hoy = new Date()) {
  const toma = activos(medicamentos);
  const enfermedades = ficha?.enfermedades ?? [];
  const nada = t => deLado({ value: t, textColor: gris });
  return [
    deLado({ ...texto(nombreCompleto(r)), fontWeight: 'bold', fontSize: 16 }),
    deLado({ value: `Historial clínico al ${fechaCorta(isoDe(hoy))}`, textColor: gris }),
    [],
    titulo('Datos generales'),
    dato('Grupo', texto(r.casa)),
    dato('Nacimiento', fecha(ficha?.nacimiento)),
    dato('Edad', texto(textoEdad(ficha?.nacimiento, hoy) || '')),
    dato('Sexo', texto(ficha?.sexo || '')),
    dato('DNI', texto(ficha?.dni || '')),
    dato('Tipo de sangre', texto(ficha?.sangre || 'Sin registrar')),
    dato('Certificado de discapacidad', texto(documento(ficha?.certificado))),
    dato('Carnet CONADIS', texto(documento(ficha?.conadis))),
    [],
    titulo('Alergias'),
    dato('A medicamentos', texto(alergiasDe(ficha, ficha?.alergias))),
    dato('Otras alergias', texto(alergiasDe(ficha, ficha?.otrasAlergias))),
    [],
    titulo('Diagnósticos'),
    ...(enfermedades.length
      ? [cabecera(['Diagnóstico', 'Tipo', 'Cómo está', 'Doctor/a']), ...enfermedades.map(e => fila([e.nombre, e.tipo || 'Por confirmar', e.estado || '', [e.doctor, e.especialidad].filter(Boolean).join(' · ')]))]
      : [nada('Sin registrar')]),
    [],
    titulo('Medicación que recibe'),
    ...(toma.length
      ? [cabecera(['Medicamento', 'Dosis', 'Cada cuánto', 'Desde']), ...toma.map(m => fila([m.nombre, m.dosis || '', m.frecuencia || '', fecha(m.desde)]))]
      : [nada('No toma medicamentos')]),
  ];
}

export async function descargarFicha(r, ficha, medicamentos) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(filasFicha(r, ficha, medicamentos), { columns: [30, 24, 24, 28].map(width => ({ width })), sheet: hoja, orientation: 'portrait' }, { features: [alImprimir()] }).toFile(nombreArchivoClinico(r));
}

// ---------- todos: una fila por niño ----------
// 'grupo' es la franja verde donde empieza
export const columnasNinos = [
  { grupo: 'Niño', titulo: 'Nombre', width: 30, cell: x => texto(nombreCompleto(x.r)) },
  { grupo: 'Datos generales', titulo: 'Grupo', width: 11, cell: x => texto(x.r.casa) },
  { titulo: 'Nacimiento', width: 11, cell: x => fecha(x.ficha?.nacimiento) },
  { titulo: 'Edad', width: 9, cell: x => texto(textoEdad(x.ficha?.nacimiento) || '') },
  { titulo: 'Sexo', width: 10, cell: x => texto(x.ficha?.sexo || '') },
  { titulo: 'DNI', width: 10, cell: x => texto(x.ficha?.dni || '') },
  { titulo: 'Tipo de sangre', width: 9, cell: x => texto(x.ficha?.sangre || '') },
  { grupo: 'Alergias', titulo: 'A medicamentos', width: 19, cell: x => texto(alergiasDe(x.ficha, x.ficha?.alergias)) },
  { titulo: 'Otras alergias', width: 17, cell: x => texto(alergiasDe(x.ficha, x.ficha?.otrasAlergias)) },
  // lo que ya se curo no va aqui; sale en el Excel de cada niño
  { grupo: 'Diagnósticos', titulo: 'Los que tiene', width: 32, cell: x => texto((x.ficha?.enfermedades ?? []).filter(e => e.estado !== 'Ya se curó').map(e => e.nombre).join(', ')) },
  { grupo: 'Medicación que recibe', titulo: 'Medicamento, dosis y cada cuánto', width: 46, cell: x => texto(activos(x.medicamentos).map(m => [m.nombre, textoReceta(m)].filter(Boolean).join(': ')).join('\n')) },
  { grupo: 'Documentos', titulo: 'Certificado de discapacidad', width: 17, cell: x => texto(documento(x.ficha?.certificado)) },
  { titulo: 'Carnet CONADIS', width: 17, cell: x => texto(documento(x.ficha?.conadis)) },
].map(c => ({ ...c, cell: x => enLinea(c.cell(x)) }));

// la franja verde de cada grupo llega hasta donde empieza el siguiente
function franja() {
  const inicios = columnasNinos.flatMap((c, i) => (c.grupo ? [i] : []));
  return inicios.flatMap((desde, n) => {
    const largo = (inicios[n + 1] ?? columnasNinos.length) - desde;
    return [{ value: columnasNinos[desde].grupo, ...verde, columnSpan: largo }, ...Array(largo - 1).fill(null)];
  });
}

export function filasNinos(filas, hoy = new Date()) {
  return [
    [{ value: 'Historial clínico', fontWeight: 'bold', fontSize: 16 }],
    [{ value: `${filas.length} ${filas.length === 1 ? 'niño' : 'niños'} al ${fechaCorta(isoDe(hoy))}`, textColor: gris }],
    [],
    franja(),
    cabecera(columnasNinos.map(c => c.titulo)),
    ...filas.map(x => columnasNinos.map(c => c.cell(x))),
  ];
}

export async function descargarNinos(filas) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(filasNinos(filas), { columns: columnasNinos.map(({ width }) => ({ width })), sheet: hoja, stickyRowsCount: 5, stickyColumnsCount: 1, orientation: 'landscape' }, { features: [alImprimir('$4:$5')] }).toFile(nombreArchivoClinico());
}
