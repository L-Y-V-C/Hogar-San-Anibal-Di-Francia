// Inicio > Historial clínico: lo que hay que hacer con los niños y sus citas
import { useState } from 'react';
import { useEstado } from '../estado.js';
import { cambiar, cargarDatosDesdeDB, irA } from '../acciones.js';
import { abrirClinico, fichaDe, useAlDia, verFicha } from '../accionesClinica.js';
import { citasPendientes, diasSemana, fechaCorta, gruposNinos, isoDe, porHacer, textoHora } from '../logica/clinica.js';
import { nombreCorto } from '../logica/roperia.js';
import { paginar } from '../logica/paginas.js';
import { IconoAgenda, IconoAlerta, IconoClinica, IconoDonadores, IconoReloj } from '../assets/iconos.jsx';
import { Recuadro, TituloSeccion } from '../components/Comunes.jsx';

const porPagina = 5;
const nombre = r => nombreCorto(r.nombre, r.apellidos);
const diaMes = iso => fechaCorta(iso).slice(0, 6);
// '2026-12-25' -> 'Vie 25 dic'
function diaDe(iso) {
  const dia = diasSemana[(new Date(`${iso}T00:00:00`).getDay() + 6) % 7];
  return `${dia[0]}${dia.slice(1).toLowerCase()} ${diaMes(iso)}`;
}

function verNinos(grupo) {
  irA('Historial clínico');
  cambiar(e => Object.assign(e.clinica, { casa: 'Todas', grupo }));
}
function verAgenda() {
  irA('Agenda médica');
  cambiar(e => (e.clinica.dia = null));
}

// como se ve cada pendiente: [icono, color, titulo, detalle, boton, al tocarlo]
const verGrupo = (t, Icono, color, titulo) => [Icono, color, `${t.ninos.length} ${t.ninos.length === 1 ? 'niño' : 'niños'} ${titulo}`, t.ninos.map(r => r.nombre.split(' ')[0]).join(', '), 'Ver', () => verNinos(t.tipo)];
const pendiente = {
  cita: ({ cita, r }) => [IconoAgenda, 'azul', nombre(r), `Falta registrar su cita del ${[diaMes(cita.fecha), cita.motivo].join(' · ')}`, 'Registrar',
    () => abrirClinico('visita', { residenteId: r.id, cita, citaId: cita.id })],
  documento: ({ r, cual, vence, vencido }) => [IconoReloj, vencido ? 'rojo' : 'naranja', nombre(r),
    `${cual === 'conadis' ? 'Carnet CONADIS' : 'Certificado de discapacidad'} · ${vencido ? 'venció' : 'vence'} el ${fechaCorta(vence)}`, 'Actualizar', () => abrirClinico('ficha', { residenteId: r.id, parte: 'datos', ficha: fichaDe(r.id) })],
  preguntar: t => verGrupo(t, IconoAlerta, 'amarillo', 'sin preguntar alergias'),
  sinFicha: t => verGrupo(t, IconoClinica, 'morado', 'sin ficha'),
};

function PorHacer({ estado }) {
  const [cual, setCual] = useState(1);
  const lista = porHacer(estado.residentes, estado.fichas, estado.citas ?? []);
  const { visibles, pagina, paginas } = paginar(lista, cual, porPagina);
  return (
    <section className="panel">
      <TituloSeccion codigo="PH" color="naranja" titulo="Por hacer" detalle="">
        {paginas > 1 ? (
          <span className="paginacion-flechas">
            <button type="button" className="paginacion-flecha" aria-label="Anteriores" disabled={pagina === 1} onClick={() => setCual(pagina - 1)}>‹</button>
            <small>{pagina} de {paginas}</small>
            <button type="button" className="paginacion-flecha" aria-label="Siguientes" disabled={pagina === paginas} onClick={() => setCual(pagina + 1)}>›</button>
          </span>
        ) : lista.length > 0 && <small>{lista.length} {lista.length === 1 ? 'pendiente' : 'pendientes'}</small>}
      </TituloSeccion>
      {visibles.map(t => {
        const [Icono, color, titulo, detalle, boton, abrir] = pendiente[t.tipo](t);
        return (
          <div key={t.tipo + (t.cita?.id ?? (t.r ? t.r.id + t.cual : ''))} className="inicio-fila por-hacer" data-pendiente={t.tipo}>
            <span className={`aviso-icono ${color}`}><Icono /></span>
            <span><b>{titulo}</b><small>{detalle}</small></span>
            <button type="button" className={`btn ${t.tipo === 'cita' ? 'btn-verde' : 'btn-blanco'}`} onClick={abrir}>{boton}</button>
          </div>
        );
      })}
      {!lista.length && <div className="vacio">Todo al día, no hay nada pendiente</div>}
    </section>
  );
}

function ProximasCitas({ estado }) {
  const hoy = isoDe(new Date());
  const ninos = new Map(estado.residentes.map(r => [r.id, r]));
  const citas = citasPendientes(estado.citas ?? []).filter(c => ninos.has(c.residenteId)).slice(0, porPagina);
  return (
    <section className="panel">
      <TituloSeccion codigo="CI" color="azul" titulo="Próximas citas" detalle=""><button type="button" className="link" data-accion="ver-agenda" onClick={verAgenda}>Ver agenda →</button></TituloSeccion>
      {citas.map(c => (
        <button key={c.id} type="button" className="inicio-fila inicio-cita" data-accion="ver-expediente" onClick={() => { irA('Historial clínico'); verFicha(c.residenteId); }}>
          <span className={c.fecha === hoy ? 'es-hoy' : ''}><b>{c.fecha === hoy ? 'Hoy' : diaDe(c.fecha)}</b><small>{textoHora(c.hora) || 'Sin hora'}</small></span>
          <span><b>{nombre(ninos.get(c.residenteId))}</b><small>{[c.motivo, c.especialidad].filter(Boolean).join(' · ')}</small></span>
        </button>
      ))}
      {!citas.length && <div className="vacio">{estado.citas ? 'No hay citas pendientes' : 'Las citas todavía no cargaron'}</div>}
    </section>
  );
}

// los mismos grupos que en la lista de niños: al tocar uno se abre con ese filtro
function Recuadros({ estado }) {
  const { residentes, citas } = estado;
  const grupos = gruposNinos(residentes, new Map(estado.fichas.map(f => [f.residenteId, f])), citas ?? []);
  const vencidos = porHacer(residentes, estado.fichas, []).filter(t => t.vencido).length;
  const abrir = grupo => () => verNinos(grupos[grupo].length ? grupo : null);
  const comun = { seccion: 'Historial clínico', unidad: ['niño', 'niños'] };
  return (
    <div className="panel-recuadros inicio-recuadros">
      <Recuadro {...comun} color="verde" Icono={IconoDonadores} numero={residentes.length} titulo="Niños" detalle="en el hogar" alTocar={() => verNinos(null)} />
      <Recuadro {...comun} color="azul" Icono={IconoAgenda} numero={citas ? grupos.citas.length : '—'} titulo="Con cita" detalle="en 7 días" alTocar={abrir('citas')} />
      <Recuadro {...comun} color="naranja" Icono={IconoReloj} numero={grupos.documentos.length} titulo={<>Documentos<span className="texto-largo"> por renovar</span></>} detalle={vencidos ? `${vencidos} ${vencidos === 1 ? 'vencido' : 'vencidos'}` : 'ninguno vencido'} alTocar={abrir('documentos')} />
      <Recuadro {...comun} color="morado" Icono={IconoClinica} numero={grupos.sinFicha.length} titulo="Fichas por llenar" detalle={`de ${residentes.length}`} alTocar={abrir('sinFicha')} />
    </div>
  );
}

export function InicioClinico() {
  const estado = useEstado();
  useAlDia();
  if (!estado.fichas) return <div className="vacio">Las fichas todavía no cargaron. <button type="button" className="link" onClick={() => cargarDatosDesdeDB()}>Volver a cargar</button></div>;
  return (
    <>
      <Recuadros estado={estado} />
      <div className="inicio-ninos"><PorHacer estado={estado} /><ProximasCitas estado={estado} /></div>
    </>
  );
}
