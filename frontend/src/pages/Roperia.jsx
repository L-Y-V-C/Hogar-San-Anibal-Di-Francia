// Ropería: ¿Qué falta? (lo que hay que pedir en donaciones), Prendas (el inventario por talla)
// y Tallas (la talla de cada residente, con la que se calcula lo que falta)
import { useState } from 'react';
import { useEstado } from '../estado.js';
import { cambiar, abrirResidente, abrirModal, esAdmin, verProducto } from '../acciones.js';
import { necesidades, pedidoRoperia, casasSugeridas, nombreFila, notaFalta, resumenPedido, faltanPorResidente, textoMinimos, nombreCorto, nombreCompleto, tieneTallas } from '../logica/roperia.js';
import { Encabezado, TituloSeccion } from '../components/Comunes.jsx';
import { Inventario } from './Inventario.jsx';

const pestanas = [['falta', '¿Qué falta?'], ['prendas', 'Prendas'], ['tallas', 'Tallas']];

function Pestanas({ actual }) {
  return (
    <div className="filtros pestanas-roperia" role="tablist" aria-label="Ropería">
      {pestanas.map(([valor, texto]) => (
        <button key={valor} type="button" role="tab" aria-selected={valor === actual} className={valor === actual ? 'activo' : ''}
          data-accion="pestana-roperia" onClick={() => cambiar(e => (e.roperiaVista.pestana = valor))}>
          {texto}
        </button>
      ))}
    </div>
  );
}

// ---------- ¿Qué falta? ----------
const textoEstado = f => {
  if (f.estado === 'justo') return 'Justo';
  const n = Math.abs(f.diferencia);
  return `${f.estado === 'falta' ? 'Falta' : 'Sobra'}${n === 1 ? '' : 'n'} ${n}`;
};

// a quien le falta (y cuantas, si el minimo es mas de 1): "Para Mateo (2), Samuel (1) · overol"
function Quienes({ quienes, maximo = 3 }) {
  if (!quienes.length) return <small className="falta-quienes">Nadie la usa</small>;
  const necesitan = quienes.filter(q => q.necesita);
  if (!necesitan.length) return <small className="falta-quienes">Todos ya tienen las suyas</small>;
  const lista = necesitan.length <= maximo ? necesitan : necesitan.slice(0, maximo - 1);
  const mas = necesitan.length - lista.length;
  return (
    <small className="falta-quienes">
      Para {lista.map((q, i) => (
        <span key={q.id ?? q.nombre}>{i ? ', ' : ''}{q.nombre}{q.minimo > 1 && ` (${q.necesita})`}{q.tipo && <b className="falta-tipo"> · {q.tipo}</b>}</span>
      ))}{mas > 0 && ` y ${mas} más`}
    </small>
  );
}
const colorEstado = { falta: 'rojo', justo: 'verde', sobra: 'azul' };

// frazadas, toallas, medias...: no van por niño, se comparan con su stock minimo
// pueden ser muchas: salen pocas (primero las que faltan) y el resto al pedirlo
const otrosALaVista = 5;

function Otros({ otros, elegido }) {
  const [todos, setTodos] = useState(false);
  const lista = todos ? otros : otros.slice(0, otrosALaVista);
  return (
    <div className={`tabla cuadro ${elegido ? 'elegido' : ''}`}>
      <div className="tabla-header"><TituloSeccion codigo="OT" color="rosa" titulo="Otros" detalle="" /></div>
      <div className="falta-fila fila-titulos"><span>PRENDA</span><span>MÍNIMO</span><span>HAY</span><span>ESTADO</span></div>
      {lista.map(o => (
        <button key={o.id} type="button" className="falta-fila fila-boton" data-accion="ver-otro" onClick={() => verProducto('Ropería', o.id)}>
          <b>{o.nombre}</b>
          <span>{o.minimo}</span>
          <span>{o.hay}</span>
          <span><span className={`pastilla ${o.faltan ? 'rojo' : 'verde'}`}>{o.faltan ? `${o.faltan === 1 ? 'Falta' : 'Faltan'} ${o.faltan}` : 'Bien'}</span></span>
        </button>
      ))}
      {otros.length > otrosALaVista && (
        <button type="button" className="link ver-otros" data-accion="ver-todos-otros" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? 'Ver menos' : `Ver todos (${otros.length})`}
        </button>
      )}
    </div>
  );
}

function QueFalta({ estado }) {
  const { grupos, otros, pedido, total } = pedidoRoperia(estado);
  // celular: se ve un cuadro a la vez; al entrar, el primero al que le falta algo
  const cuadros = [...grupos.map(g => [g.prenda, g.titulo]), ...(otros.length ? [['otro', 'Otros']] : [])];
  const faltanDe = prenda => pedido.find(g => g.prenda === prenda)?.total ?? 0;
  const [tocado, setTocado] = useState(null);
  const elegido = cuadros.some(([p]) => p === tocado) ? tocado : (cuadros.find(([p]) => faltanDe(p)) ?? cuadros[0])[0];

  // los agregados desde el historial clinico pueden no tener tallas todavia
  const conTallas = estado.residentes.filter(tieneTallas).length;
  if (!conTallas) {
    return (
      <div className="panel roperia-vacio">
        <TituloSeccion codigo="?" color="rosa" titulo="¿Qué es esto?" detalle="" />
        <p>
          Aquí verás <b>qué ropa pedir en donaciones</b>. La app compara la ropa que le falta a cada niño (pestaña <b>Tallas</b>)
          con las prendas que hay (pestaña <b>Prendas</b>).
        </p>
        <p className="roperia-ejemplo-titulo">Por ejemplo, si entre todos necesitan 4 polos talla S y solo hay 1:</p>
        <div className="roperia-ejemplo" aria-hidden="true">
          <div className="falta-fila fila-titulos"><span>TALLA</span><span>NECESITAN</span><span>HAY</span><span>ESTADO</span></div>
          <div className="falta-fila"><b>S</b><span>4</span><span>1</span><span><span className="pastilla rojo">Faltan 3</span></span></div>
          <div className="falta-fila"><b>M</b><span>6</span><span>6</span><span><span className="pastilla verde">Justo</span></span></div>
          <div className="falta-fila"><b>L</b><span>2</span><span>8</span><span><span className="pastilla azul">Sobran 6</span></span></div>
        </div>
        <p>Y arriba te arma la lista para pedir: <i>"3 polos talla S"</i>. Para empezar, registra las tallas.</p>
        <button type="button" className="btn btn-verde" onClick={() => cambiar(e => (e.roperiaVista.pestana = 'tallas'))}>Ir a Tallas</button>
      </div>
    );
  }

  return (
    <>
      {total > 0 ? (
        <div className="panel roperia-resumen">
          <span className="titulo-seccion-icono rojo">!</span>
          <b>{total === 1 ? 'Falta' : 'Faltan'} {total} {total === 1 ? 'prenda' : 'prendas'}</b>
          <span className="roperia-resumen-detalle">{resumenPedido(pedido)}</span>
          <button type="button" className="btn btn-blanco" data-accion="ver-pedido" onClick={() => abrirModal({ tipo: 'pedido-roperia', volver: null })}>Ver <span className="solo-desktop">la </span>lista<span className="solo-desktop"> para pedir</span></button>
        </div>
      ) : (
        <div className="panel roperia-pedido completo">
          <TituloSeccion codigo="!" color="verde" titulo="No falta nada" detalle={`${conTallas} residentes`} />
          <p>Todos tienen su mínimo, o hay ropa guardada para completarlo.</p>
        </div>
      )}

      <p className="roperia-minimos">
        Cada niño debe tener al menos: <b>{textoMinimos(estado.minimosRoperia)}</b>
        {esAdmin() && <button type="button" className="link" data-accion="cambiar-minimos" onClick={() => abrirModal({ tipo: 'minimos-roperia', volver: null })}>Cambiar</button>}
      </p>

      <div className="cuadros-roperia" role="group" aria-label="Prenda">
        {cuadros.map(([prenda, titulo]) => {
          const n = faltanDe(prenda);
          return (
            <button key={prenda} type="button" className={prenda === elegido ? 'activo' : ''} aria-pressed={prenda === elegido} data-accion="cuadro-roperia" data-prenda={prenda} onClick={() => setTocado(prenda)}>
              {titulo}
              <small className={n ? 'falta' : 'bien'}>{n ? `${n === 1 ? 'Falta' : 'Faltan'} ${n}` : 'Bien'}</small>
            </button>
          );
        })}
      </div>

      <div className={`roperia-grupos ${otros.length ? 'con-otros' : ''}`}>
        {grupos.map(g => (
          <div key={g.prenda} className={`tabla cuadro ${g.prenda === elegido ? 'elegido' : ''}`}>
            <div className="tabla-header"><TituloSeccion codigo={g.titulo.slice(0, 2).toUpperCase()} color="rosa" titulo={g.titulo} detalle="" /></div>
            <div className="falta-fila fila-titulos"><span>PRENDA</span><span>NECESITAN</span><span>HAY</span><span>ESTADO</span></div>
            {g.filas.map(f => {
              const nota = notaFalta(f);
              return (
                <button key={f.talla} type="button" className="falta-fila fila-boton" data-accion="ver-talla"
                  onClick={() => abrirModal({ tipo: 'talla-roperia', prenda: g.prenda, talla: f.talla, volver: null })}>
                  <b>{nombreFila(g.prenda, f)}</b>
                  <span>{f.necesitan}</span>
                  <span>{f.hay}</span>
                  <span className="falta-estado">
                    <span className={`pastilla ${colorEstado[f.estado]}`}>{textoEstado(f)}</span>
                    {nota && <small>{nota}</small>}
                  </span>
                  <Quienes quienes={f.quienes} />
                </button>
              );
            })}
            {g.filas.length === 0 && <div className="vacio">Sin tallas registradas</div>}
          </div>
        ))}
        {otros.length > 0 && <Otros otros={otros} elegido={elegido === 'otro'} />}
      </div>
    </>
  );
}

// ---------- Tallas ----------
// en celular van en columnas, con lo que falta en rojo (la palabra "Falta" queda para quien usa lector de pantalla)
function Talla({ prenda, talla, tipo, falta = false, vacia = '—' }) {
  return (
    <span className={`talla ${talla ? '' : 'talla-vacia'} ${falta ? 'talla-falta' : ''}`} title={falta ? `${prenda}: le falta` : undefined}>
      {talla ? <b>{talla}</b> : <><span className="solo-desktop">{vacia}</span><span className="solo-movil">—</span></>}
      {talla && tipo && <span className="talla-tipo"> {tipo}</span>}
      {falta && <span className="pastilla rojo pastilla-falta">Falta</span>}
    </span>
  );
}

function Tallas({ estado }) {
  const { casa } = estado.roperiaVista;
  const texto = estado.busqueda.trim().toLowerCase();
  const faltan = faltanPorResidente(necesidades(estado.residentes, estado.roperia, estado.minimosRoperia));
  const conFalta = estado.residentes.filter(r => faltan.has(r.id)).length;
  const soloFalta = estado.roperiaVista.soloFalta && conFalta > 0;
  const casas = [...new Set([...casasSugeridas, ...estado.residentes.map(r => r.casa)])].filter(c => estado.residentes.some(r => r.casa === c));
  const lista = estado.residentes
    .filter(r => casa === 'Todas' || r.casa === casa)
    .filter(r => !texto || nombreCompleto(r).toLowerCase().includes(texto))
    .filter(r => !soloFalta || faltan.has(r.id));

  return (
    <div className="tabla">
      <div className="tabla-header barra-tabla tallas-barra">
        <span className="barra-tabla-resumen"><b>{lista.length}</b> de {estado.residentes.length}</span>
        {casas.length > 1 && (
          <div className="filtros tallas-grupos" role="group" aria-label="Grupo">
            {['Todas', ...casas].map(c => (
              <button key={c} type="button" className={c === casa ? 'activo' : ''} onClick={() => cambiar(e => (e.roperiaVista.casa = c))}>{c}</button>
            ))}
          </div>
        )}
        {conFalta > 0 && (
          <button type="button" className={`btn-solo-falta ${soloFalta ? 'activo' : ''}`} aria-pressed={soloFalta} data-accion="solo-falta" title="Ver solo a quienes les falta algo"
            onClick={() => cambiar(e => (e.roperiaVista.soloFalta = !e.roperiaVista.soloFalta))}>
            Les falta <b>{conFalta}</b>
          </button>
        )}
        <button type="button" className="btn btn-verde" data-accion="agregar-talla" onClick={() => abrirResidente()}>+ Agregar</button>
      </div>

      {conFalta > 0 && <p className="tallas-leyenda solo-movil"><i /> En rojo, lo que le falta</p>}
      <div className="tallas-fila fila-titulos"><span>NOMBRE</span><span className="titulo-casa">GRUPO</span><span>POLO</span><span>PANTALÓN</span><span>CALZADO</span><span className="titulo-nota">NOTA</span></div>
      {lista.map(r => (
        <button key={r.id} type="button" className="tallas-fila fila-boton" data-accion="editar-talla" onClick={() => abrirResidente(r.id)}>
          <b className="tallas-nombre" title={nombreCompleto(r)}>{nombreCorto(r.nombre, r.apellidos)}</b>
          <span className="tallas-casa">{r.casa}</span>
          <span className="tallas-prendas">
            <Talla prenda="Polo" talla={r.polo} tipo={r.poloTipo} falta={faltan.get(r.id)?.has('polo')} />
            <Talla prenda="Pantalón" talla={r.pantalon} tipo={r.pantalonTipo} falta={faltan.get(r.id)?.has('pantalon')} />
            <Talla prenda="Calzado" talla={r.calzado} tipo={r.calzadoTipo} falta={faltan.get(r.id)?.has('calzado')} vacia={tieneTallas(r) ? 'No requiere' : undefined} />
          </span>
          <span className="tallas-nota">{r.nota || (!tieneTallas(r) && 'Faltan sus tallas')}</span>
        </button>
      ))}
      {lista.length === 0 && <div className="vacio">{estado.residentes.length ? (soloFalta ? 'A nadie de aquí le falta nada' : 'Nadie con ese nombre') : 'Todavía no hay tallas: agrega la primera con "+ Agregar"'}</div>}
    </div>
  );
}

export function Roperia() {
  const estado = useEstado();
  const { pestana } = estado.roperiaVista;
  const arriba = <Pestanas actual={pestana} />;

  // Prendas es el inventario de siempre (con sus filtros), con las pestañas bajo el titulo
  if (pestana === 'prendas') return <Inventario categoria="Ropería" pestanas={arriba} />;
  return (
    <>
      <Encabezado titulo="Ropería" contador={estado.roperia.length} debajo={arriba} />
      {pestana === 'falta' ? <QueFalta estado={estado} /> : <Tallas estado={estado} />}
    </>
  );
}
