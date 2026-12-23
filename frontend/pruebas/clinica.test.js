import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cambiosDosis, edadDe, textoEdad, estadoAlergias, estadoVence, fechaCorta, fichaDesdeDoc, filtrarNinos, registrosDesdeDocs, historialSignos, citasPendientes, citaPasada, semanasDelMes, gruposNinos, listasFicha, textoFila, tiposEnfermedad, estadosEnfermedad, tipoDe, resumenEnfermedad, juntarFamiliares, fechaVisita, internado, marcarClase, textoClases, titulosAtencion, duracion, leerCantidad, minutosDe, textoCantidad, textoDuracion, conBarras, isoDeTexto, textoHora, partesHora, horaDe, partirCambio, textoDeIso, porMes, buscarVisitas, filtrarCambios, porHacer, yaLoToma, temaDeHoja, temaDeVisita, haceCuanto } from '../src/logica/clinica.js';
import { reglas } from '../src/validacion.js';
import { columnasNinos, filasFicha, filasNinos, nombreArchivoClinico } from '../src/logica/exportarClinica.js';

const hoy = new Date(2026, 11, 22);

test('edad: cuenta los años cumplidos', () => {
  assert.equal(edadDe('2012-12-22', hoy), 14);
  assert.equal(edadDe('2012-12-23', hoy), 13);
  assert.equal(edadDe('', hoy), null);
  assert.equal(textoEdad('2025-12-01', hoy), '1 año');
  assert.equal(textoEdad('2026-05-01', hoy), 'Menos de 1 año');
  assert.equal(fechaCorta('2012-05-10'), '10 may 2012');
});

test('alergias: no es lo mismo ninguna que no haber preguntado', () => {
  assert.equal(estadoAlergias(undefined), 'falta');
  assert.equal(estadoAlergias(fichaDesdeDoc({})), 'falta');
  assert.equal(estadoAlergias(fichaDesdeDoc({ sinAlergias: true })), 'ninguna');
  assert.equal(estadoAlergias(fichaDesdeDoc({ alergias: ['Maní'] })), 'tiene');
});

test('vencimiento de los documentos', () => {
  assert.equal(estadoVence('', hoy), null);
  assert.equal(estadoVence('2026-12-21', hoy).texto, 'Vencido');
  assert.equal(estadoVence('2026-12-22', hoy).texto, 'Por vencer');
  assert.equal(estadoVence('2027-02-20', hoy).texto, 'Por vencer');
  assert.equal(estadoVence('2027-02-21', hoy).texto, 'Vigente');
});

test('busca niños por grupo y nombre, sin tildes', () => {
  const ninos = [{ nombre: 'Andrés', apellidos: 'Rojas', casa: 'Franciscos' }, { nombre: 'Hugo', apellidos: 'Díaz', casa: 'Josefinos' }];
  assert.deepEqual(filtrarNinos(ninos, { texto: 'andres' }), [ninos[0]]);
  assert.deepEqual(filtrarNinos(ninos, { texto: 'DIAZ' }), [ninos[1]]);
  assert.deepEqual(filtrarNinos(ninos, { casa: 'Josefinos' }), [ninos[1]]);
  assert.equal(filtrarNinos(ninos).length, 2);
});

test('campos de la ficha', () => {
  assert.deepEqual(reglas.alergias(' Penicilina \n\npenicilina\nManí').valor, ['Penicilina', 'Maní']);
  assert.equal(reglas.alergias('x'.repeat(121)).ok, false);
  assert.equal(reglas.textoClinico('Operado en 2020\r\nDosis < 5 µg').valor, 'Operado en 2020\nDosis < 5 µg');
  assert.equal(reglas.textoClinico('x'.repeat(2001)).ok, false);
  assert.equal(reglas.nacimiento('2999-01-01').ok, false);
  assert.equal(reglas.nacimiento('').ok, true);
  assert.equal(reglas.venceDocumento('2020-01-01').ok, true);
});

test('signos: el último de cada uno, medidos en consultas o sueltos', () => {
  const r = registrosDesdeDocs({
    visita: [{ _id: 'v1', fecha: '2026-10-01', signos: { talla: 140, peso: 35, sistolica: 100, diastolica: 60 } }, { _id: 'v2', fecha: '2026-11-01', signos: { peso: 36 } }],
    signos: [{ _id: 's1', fecha: '2026-12-01', signos: { temperatura: 36.5 } }],
  });
  const h = Object.fromEntries(historialSignos(r).map(s => [s.clave, s.datos.map(d => d.valor)]));
  assert.deepEqual([h.peso, h.temperatura, h.presion, h.imc, h.cardiaca], [[36, 35], [36.5], ['100/60'], [17.9], []]);
  assert.equal(r.visitas[0].id, 'v2');
});

test('citas: pendientes en orden y las que pasaron sin registrar', () => {
  const citas = [{ fecha: '2027-01-02', estado: 'pendiente' }, { fecha: '2026-12-22', hora: '10:00', estado: 'pendiente' }, { fecha: '2026-12-22', hora: '09:00', estado: 'pendiente' },
    { fecha: '2026-12-01', estado: 'pendiente' }, { fecha: '2027-01-01', estado: 'cancelada' }];
  assert.deepEqual(citasPendientes(citas, hoy).map(c => c.hora ?? c.fecha), ['09:00', '10:00', '2027-01-02']);
  assert.deepEqual(citas.map(c => citaPasada(c, hoy)), [false, false, false, true, false]);
});

test('calendario: semanas de lunes a domingo', () => {
  const semanas = semanasDelMes(2026, 11);
  assert.equal(semanas[0][0].iso, '2026-11-30');
  assert.equal(semanas.at(-1)[6].iso, '2027-01-03');
  assert.ok(semanas.every(s => s.length === 7));
  assert.equal(semanasDelMes(2027, 1).length, 4);
});

test('las otras alergias también cuentan', () => {
  assert.equal(estadoAlergias(fichaDesdeDoc({ otrasAlergias: ['Polen'] })), 'tiene');
  assert.equal(reglas.dni('1234').ok, false);
  assert.equal(reglas.hora('25:00').ok, false);
  assert.equal(reglas.fechaPasada('').ok, false);
});

test('el resumen dice que niños hay en cada grupo', () => {
  const hoy = new Date(2026, 11, 22);
  const fichas = new Map([
    ['1', fichaDesdeDoc({ alergias: ['Penicilina'], conadis: { numero: '1', vence: '2027-01-10' } })],
    ['2', fichaDesdeDoc({ sinAlergias: true, conadis: { numero: '2', vence: '2029-01-10' } })],
  ]);
  const cita = (residenteId, fecha, estado = 'pendiente') => ({ residenteId, fecha, estado });
  const citas = [cita('1', '2026-12-25', 'atendida'), cita('2', '2026-12-29'), cita('3', '2026-12-30')];
  const g = gruposNinos([{ id: '1' }, { id: '2' }, { id: '3' }], fichas, citas, hoy);
  const ids = clave => g[clave].map(x => x.r.id);
  assert.deepEqual([ids('sinFicha'), ids('alergias'), ids('documentos'), ids('citas')], [['3'], ['1'], ['1'], ['2']]);
  assert.equal(g.documentos[0].detalle, 'CONADIS');
  assert.equal(g.citas[0].detalle, '29 dic');
});

test('las listas de la ficha son las mismas que acepta el servidor', () => {
  const python = readFileSync(new URL('../../backend/api/clinica.py', import.meta.url), 'utf8');
  for (const [clave, { columnas }] of Object.entries(listasFicha)) {
    const linea = python.match(new RegExp(`\\n    '${clave}': \\(([^)]*)\\)`))[1];
    assert.deepEqual([...linea.matchAll(/'(\w+)'/g)].map(m => m[1]), columnas.map(([c]) => c), clave);
  }
});

test('los tipos y estados de enfermedad son los que acepta el servidor', () => {
  const python = readFileSync(new URL('../../backend/api/clinica.py', import.meta.url), 'utf8');
  const lista = nombre => [...python.match(new RegExp(`\\n${nombre} = \\(([^)]*)\\)`))[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(lista('TIPOS_ENFERMEDAD'), tiposEnfermedad.map(([t]) => t));
  assert.deepEqual(lista('ESTADOS_ENFERMEDAD'), estadosEnfermedad);
});

test('el tipo se sabe por el nombre, y si no queda por confirmar', () => {
  assert.deepEqual(['asma bronquial', 'EPILEPSIA', 'Paralisis cerebral', 'Plasma raro', ''].map(tipoDe), ['Respiratoria', 'Neurológica', 'Neurológica', '', '']);
  // las guardadas antes no tenian tipo; si se dejo por confirmar, se respeta
  assert.deepEqual(fichaDesdeDoc({ enfermedades: [{ nombre: 'Asma' }, { nombre: 'Asma', tipo: '' }] }).enfermedades.map(e => e.tipo), ['Respiratoria', '']);
  assert.equal(resumenEnfermedad({ estado: 'La tiene ahora', desde: 'Los 3 años' }), 'La tiene ahora · Desde: los 3 años');
  assert.equal(resumenEnfermedad({ estado: 'Ya se curó', desde: '2021' }), 'Ya se curó · 2021');
  assert.equal(resumenEnfermedad({}), '');
});

test('familia: una linea por problema con todos los que lo tienen', () => {
  const lista = [{ nombre: 'Diabetes', quien: 'Madre' }, { nombre: 'Asma', quien: 'Padre', detalle: 'Leve' }, { nombre: 'diabetes', quien: 'Padre, Madre', detalle: '' }];
  assert.deepEqual(juntarFamiliares(lista), [{ nombre: 'Diabetes', quien: 'Madre, Padre', detalle: '' }, { nombre: 'Asma', quien: 'Padre', detalle: 'Leve' }]);
});

test('vacunas: la mas nueva primero y sin fecha al final', () => {
  const { vacunas } = fichaDesdeDoc({ vacunas: [{ nombre: 'BCG', dosis: '', fecha: '' }, { nombre: 'SPR', dosis: '1.ª', fecha: '2015-01-02' }, { nombre: 'VPH', dosis: '', fecha: '2025-01-02' }] });
  assert.deepEqual(vacunas.map(v => textoFila.vacunas(v)), [['VPH', '02 ene 2025'], ['SPR', '1.ª · 02 ene 2015'], ['BCG', '']]);
});

test('de algo de hace años puede saberse solo el año', () => {
  const v = { fecha: '2021-01-01', soloAnio: true, clases: ['Hospitalización'] };
  assert.equal(fechaVisita(v), '2021');
  assert.equal(internado(v), false);
  assert.equal(porMes([v])[0].mes, '2021');
  assert.equal(reglas.anio('2021').valor, '2021');
  for (const mal of ['', '21', '2999', '1800']) assert.equal(reglas.anio(mal).ok, false);
});

test('la duracion lleva numero y unidad', () => {
  assert.deepEqual(['30 segundos', '1 minuto', '90 segundos', '2 horas', ''].map(minutosDe), [0.5, 1, 1.5, 120, null]);
  for (let n = 1; n < 60; n++) assert.equal(textoDuracion(minutosDe(textoCantidad(n, duracion, 0))), n === 1 ? '1 segundo' : `${n} segundos`);
  assert.equal(textoDuracion(2), '2 minutos');
  assert.equal(leerCantidad('un rato', duracion), null);
});

test('las fechas y horas se pueden escribir', () => {
  const escribir = (como, teclas) => [...teclas].reduce((t, n) => como(t + n, t), '');
  assert.equal(escribir(conBarras, '10052012'), '10/05/2012');
  assert.equal(conBarras('10', '10/'), '10');
  assert.deepEqual(['00:05', '09:30', '12:00', '15:30', ''].map(textoHora), ['12:05 a. m.', '9:30 a. m.', '12:00 p. m.', '3:30 p. m.', '']);
  for (const h of ['00:00', '00:05', '09:30', '12:00', '15:30', '23:59', '']) assert.equal(horaDe(partesHora(h)), h);
  assert.equal(horaDe({ h: '15', m: '5', mitad: '' }), '15:05');
  assert.equal(horaDe({ h: '8', m: '', mitad: 'p. m.' }), '20:00');
  // falta a. m. o p. m.: no se guarda, pero no se pierde lo escrito
  assert.equal(reglas.hora(horaDe({ h: '3', m: '30', mitad: '' })).ok, false);
  assert.deepEqual(partesHora(horaDe({ h: '3', m: '30', mitad: '' })), { h: '3', m: '30', mitad: '' });
  assert.equal(isoDeTexto('10/05/2012'), '2012-05-10');
  assert.deepEqual(['31/02/2026', '10/05', ''].map(isoDeTexto), ['', '', '']);
  assert.equal(textoDeIso('2012-05-10'), '10/05/2012');
});

test('listas largas: consultas por mes y cambios con filtros', () => {
  const visita = (fecha, motivo) => ({ fecha, motivo, clases: ['Consulta'], doctor: 'Dra. Salas', diagnosticos: ['Epilepsia'], medicamentos: [] });
  const visitas = [visita('2026-12-16', 'Control'), visita('2026-12-01', 'Fiebre'), visita('2026-11-18', 'Visión')];
  assert.deepEqual(porMes(visitas).map(m => [m.mes, m.registros.length]), [['Diciembre 2026', 2], ['Noviembre 2026', 1]]);
  assert.equal(buscarVisitas(visitas, 'vision').length, 1);
  assert.equal(buscarVisitas(visitas, 'salas').length, 3);
  const cambios = [{ quien: 'Neymi', accion: 'borró', que: 'Cita', residente_id: '1' }, { quien: 'Luigi', accion: 'agregó', que: 'Cita', residente_id: '2' }];
  const nombres = new Map([['1', 'Mateo Quispe']]);
  assert.deepEqual(partirCambio('Vacunas: BCG, Influenza, Influenza'), { titulo: 'Vacunas (3)', nombres: ['BCG', 'Influenza (2)'], ocultos: 0 });
  assert.equal(partirCambio('Vacunas: BCG, Polio, Rotavirus, Influenza, Influenza').ocultos, 2);
  assert.deepEqual(partirCambio('Cita: Control, tarde'), { titulo: 'Cita: Control, tarde', nombres: [], ocultos: 0 });
  assert.equal(filtrarCambios(cambios, { texto: 'mateo' }, nombres)[0].quien, 'Neymi');
  assert.equal(filtrarCambios(cambios, { accion: 'agregó' }, nombres)[0].quien, 'Luigi');
});

test('cambios de dosis: del ultimo al primero, con el antes y el despues', () => {
  const m = { dosis: '3 ml', frecuencia: 'Noche', cambios: [{ dosis: '1 ml', frecuencia: '' }, { dosis: '2 ml', frecuencia: '' }] };
  assert.deepEqual(cambiosDosis(m).map(c => [c.antes, c.despues]), [['2 ml', '3 ml · Noche'], ['1 ml', '2 ml']]);
  assert.deepEqual(cambiosDosis({ dosis: '1 ml' }), []);
});

test('una misma ida puede ser emergencia, operacion y hospitalizacion', () => {
  let clases = marcarClase(['Consulta'], 'Emergencia');
  assert.deepEqual(clases, ['Emergencia']);
  clases = marcarClase(clases, 'Hospitalización');
  assert.equal(textoClases(clases), 'Emergencia y hospitalización');
  assert.equal(titulosAtencion(marcarClase(clases, 'Operación'))[1], 'DE QUÉ LO OPERARON');
  assert.deepEqual(marcarClase(clases, 'Emergencia'), ['Hospitalización']);
  assert.deepEqual(marcarClase(clases, 'Consulta'), ['Consulta']);
  assert.equal(internado({ clases }), true);
  assert.equal(internado({ clases, salida: '2026-12-22' }), false);
});

test('excel: datos generales, sangre, diagnosticos y la medicacion que toma ahora', () => {
  const r = { nombre: 'Mateo', apellidos: 'Quispe', casa: 'Angelitos' };
  const ficha = { sangre: 'O+', alergias: ['Penicilina'], otrasAlergias: [], enfermedades: [{ nombre: 'Epilepsia', estado: 'La tiene ahora' }, { nombre: 'Varicela', estado: 'Ya se curó' }] };
  const medicamentos = [{ nombre: 'Clonazepam', dosis: '1/4', frecuencia: 'Noche', desde: '2026-12-16' }, { nombre: 'Fenobarbital', desde: '2025-01-01', hasta: '2026-01-01' }];
  const filas = filasFicha(r, ficha, medicamentos, hoy);
  const escrito = JSON.stringify(filas);
  for (const t of ['Quispe', 'O+', 'Penicilina', 'Epilepsia', 'Varicela', 'Clonazepam']) assert.ok(escrito.includes(t), t);
  assert.ok(!escrito.includes('Fenobarbital'));
  assert.ok(filas.every(f => f.length === 0 || f.length === 4));
  const deLista = nombre => columnasNinos.find(c => c.titulo === nombre).cell({ r, ficha, medicamentos }).value;
  assert.equal(deLista('Los que tiene'), 'Epilepsia');
  assert.equal(deLista('Medicamento, dosis y cada cuánto'), 'Clonazepam: 1/4 · Noche');
  assert.equal(columnasNinos[7].cell({ r, ficha: undefined, medicamentos: [] }).value, 'Falta preguntar');
  const lista = filasNinos([{ r, ficha, medicamentos }], hoy);
  assert.equal(lista[1][0].value, '1 niño al 22 dic 2026');
  assert.ok(lista.slice(3).every(f => f.length === columnasNinos.length));
  assert.equal(nombreArchivoClinico(r, hoy), 'mateo-quispe_2026-12-22.xlsx');
});

test('inicio: lo que falta hacer, lo mas urgente primero', () => {
  const ninos = ['1', '2', '3'].map(id => ({ id, nombre: id }));
  const fichas = [
    fichaDesdeDoc({ residente_id: '1', sinAlergias: true, certificado: { vence: '2027-01-16' }, conadis: { vence: '2026-12-12' } }),
    fichaDesdeDoc({ residente_id: '2', conadis: { vence: '2030-01-01' } }),
  ];
  const cita = (id, residenteId, fecha, estado = 'pendiente') => ({ id, residenteId, fecha, estado });
  const citas = [cita('a', '2', '2026-12-21'), cita('b', '2', '2026-12-22'), cita('c', '1', '2026-12-01', 'atendida'), cita('d', 'x', '2026-12-01')];
  const lista = porHacer(ninos, fichas, citas, hoy);
  assert.deepEqual(lista.map(t => [t.tipo, t.cita?.id ?? t.cual ?? t.ninos.map(r => r.id).join()]), [['cita', 'a'], ['documento', 'conadis'], ['documento', 'certificado'], ['preguntar', '2'], ['sinFicha', '3']]);
  assert.deepEqual(lista.filter(t => t.vencido).map(t => t.cual), ['conadis']);
  assert.deepEqual(porHacer([], [], [], hoy), []);
});

test('al recetar avisa si ya lo toma o si toma uno parecido', () => {
  const activos = [{ nombre: 'Clonazepam 2 mg' }, { nombre: 'Ácido valproico' }];
  assert.equal(yaLoToma(activos, ' clonazepam 2 MG ').igual, activos[0]);
  assert.deepEqual(yaLoToma(activos, 'Clonazepam'), { parecido: activos[0] });
  assert.deepEqual(yaLoToma(activos, 'acido valproico'), { parecido: activos[1] });
  assert.deepEqual(yaLoToma(activos, 'Paracetamol'), { parecido: undefined });
  assert.deepEqual(yaLoToma(activos, ''), {});
});

test('las hojas antiguas van por año y las que no tienen año al final', () => {
  const hoja = (id, anio, creado) => ({ _id: id, tipo: 'hoja', residente_id: 'n', clase: 'Consulta', anio, creado });
  const { hojas } = registrosDesdeDocs({ hoja: [hoja('a', '', '1'), hoja('b', '2019', '3'), hoja('c', '2022', '2'), hoja('d', '2019', '1')] });
  assert.deepEqual(hojas.map(h => h.id), ['c', 'd', 'b', 'a']);
  assert.deepEqual(['Consulta', 'Operación', 'Hospitalización', 'Análisis', 'Otro'].map(clase => temaDeHoja({ clase })), ['consultas', 'operaciones', 'operaciones', 'hojas', 'hojas']);
  assert.deepEqual([temaDeVisita({ clases: ['Emergencia'] }), temaDeVisita({ clases: ['Emergencia', 'Hospitalización'] })], ['consultas', 'operaciones']);
});

test('hace cuanto dieron la hoja de referencia', () => {
  const hoy = new Date(2026, 11, 23);
  assert.deepEqual(['2026-12-23', '2026-12-22', '2026-12-12', '2026-09-20', '2023-12-01'].map(f => haceCuanto(f, hoy)), ['hoy', 'hace 1 día', 'hace 11 días', 'hace 3 meses', 'hace 3 años']);
});

test('la foto del DNI no sale entre las hojas antiguas', () => {
  const r = registrosDesdeDocs({ hoja: [{ _id: 'a', clase: 'DNI', anio: '', creado: '1' }, { _id: 'b', clase: 'Consulta', anio: '', creado: '2' }] });
  assert.deepEqual([r.hojas.map(h => h.id), r.fotosDni.map(h => h.id)], [['b'], ['a']]);
});
