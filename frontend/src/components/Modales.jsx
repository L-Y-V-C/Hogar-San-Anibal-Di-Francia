// ventanas con formulario: ingreso o salida, producto nuevo, ajuste, unir, baja, donador y usuario
import { useEffect, useRef, useState } from 'react';
import { usuario } from '../data/datos.js';
import { largos, decimalesDe, cantidadDe } from '../validacion.js';
import { IconoDonadores, IconoUsuarios, IconoIngreso, IconoSalida, IconoProveedores, IconoCompradores, IconoRoperia, IconoClinica } from '../assets/iconos.jsx';
import { agregarNino } from '../accionesClinica.js';
import { estado } from '../estado.js';
import {
  abrirModal, abrirProducto, abrirUsuario, esAdmin, opcionesActividad, productosParecidos,
  revisarMovimiento, confirmarMovimiento, guardarProducto, revisarAjuste, confirmarAjuste, guardarUnion, confirmarBaja,
  guardarDonador, guardarUsuario, cambiarMiClave, restablecerClave, roles, empezarLote, abrirLista, usarExistente, nombreDisponible, medidaEntera,
  categorias, abrirPersona, guardarMinimo, miUsuario, cambiarMiUsuario, opcionesArea, guardarArea, listaMezclada, tipoDeItem,
  presentacionesDe, llevaPara, llevaVence, opcionesPara, opcionesGrupo, opcionesLugar, guardarResidente, quitarResidente, seguirRegistro, productosAMedias, nombreAMedias, descartarAMedias,
} from '../acciones.js';
import { prendas, casasSugeridas, nombrePrenda, unidadPrenda, unidadesPrenda, vieneEnPares, tallaNormal, tiposDePrenda, tiposPolo, tiposPantalon, tiposCalzado, nombreCorto } from '../logica/roperia.js';
import { esMerch, soles, totalVenta, montoIgv, nombreMedio, nombreComprobante, textoTipo, puedeVence, precioSugerido, mayuscula } from '../logica/merch.js';
import { CamposIngresoMerch, CamposSalidaMerch, CamposProductoMerch, CampoVenceMerch } from './Merch.jsx';
import {
  nombreCategoria, colorCategoria, colorVencimiento, motivosAjuste, motivoCorreccion, stockAntes, textoPresentacion, envaseSingular, pluralizar, redondear, fechaActual, textoPara, textoDestino, formatoNombre,
  subcategoriasInventario, ejemplosSubcategoria,
} from '../logica/comunes.js';
import { cantidadVencida, disponible, lotesVencidos, fechaLote, fechaVence } from '../logica/lotes.js';
import { useFormulario, CampoNumero, CampoClave, CampoArea, Fondo, Cabecera, Botones, MensajeError, EnArea, sobreProducto, CampoVencimiento, CampoDonador, CampoPara, CampoDestino, CampoParaNino, AyudaCantidad, excede, CampoObservaciones, filtrarNumero } from './Formulario.jsx';
import { Desplegable } from './Desplegable.jsx';
import { MovimientosEntre } from './Comunes.jsx';
import { LotesSalida } from './Lotes.jsx';

// cuanto se puede sacar
function textoDisponible(item) {
  const vencida = cantidadVencida(item);
  if (item.tipoMerch && !puedeVence(item)) return `En stock: ${item.cantidad} ${item.unidad}`;
  if (!vencida) return `En stock: ${item.cantidad} ${item.unidad} · sale primero lo que vence antes`;
  return `Se pueden usar ${disponible(item)} ${item.unidad} · ${vencida} vencidos no cuentan`;
}

// AHORA -> QUEDARA en grande
function Cambio({ antes, despues, signo, cantidad, clase, unidad, etiquetas = ['AHORA', 'QUEDARÁ'] }) {
  return (
    <div className="mov-cambio">
      <div>
        <span>{etiquetas[0]}</span>
        <b>{antes}</b>
        <small>{unidad}</small>
      </div>
      <div className={`mov-flecha ${clase}`}>
        <span>→</span>
        <em>{signo}{cantidad}</em>
      </div>
      <div>
        <span>{etiquetas[1]}</span>
        <b>{despues}</b>
        <small>{unidad}</small>
      </div>
    </div>
  );
}

function Datos({ filas }) {
  return (
    <dl className="mov-datos">
      {filas.map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd>{valor}</dd></div>)}
    </dl>
  );
}

// ---------- ingreso o salida ----------
export function ModalMovimiento({ modal }) {
  const { item, categoria, movimiento: tipo } = modal;
  const esIngreso = tipo === 'Ingreso';
  const merch = esMerch(categoria);
  const decimales = decimalesDe(item.unidad);
  const f = useFormulario();
  // resumen del paso 2 (null mientras se llena el formulario)
  const [datos, setDatos] = useState(null);
  const [cantidad, setCantidad] = useState('');

  function revisar(e) {
    let resumen;
    if (f.enviar(e, v => (resumen = revisarMovimiento(modal, v)))) setDatos(resumen);
  }

  return (
    <Fondo>
      {/* al revisar, el formulario se esconde sin perder lo escrito */}
      <form className="modal" id="form-movimiento" ref={f.formulario} hidden={Boolean(datos)} noValidate onSubmit={revisar}>
        <Cabecera codigo={item.codigo} color={merch && !puedeVence(item) ? 'morado' : colorVencimiento(item)} titulo={item.nombre} subtitulo={sobreProducto(item)} />

        <div className="modal-cuerpo">
          <div className="campo">
            <label>TIPO DE MOVIMIENTO</label>
            <div className={`tipo-movimiento ${esIngreso ? 'tipo-ingreso' : ''}`}>
              {merch ? (esIngreso ? 'Ingreso / compra' : 'Salida / venta') : esIngreso ? 'Ingreso / donación' : 'Salida / consumo'}
            </div>
          </div>

          {merch ? (
            <>
              <div className={esIngreso && puedeVence(item) ? 'dos-columnas' : ''}>
                <div className="campo">
                  <label htmlFor="cantidad">CANTIDAD ({item.unidad.toUpperCase()})</label>
                  <CampoNumero id="cantidad" decimales={decimales} placeholder="Ej. 10" autoFocus onAviso={f.setError} onInput={e => setCantidad(e.target.value)} className={!esIngreso && excede(cantidad, disponible(item)) ? 'excede' : undefined} />
                  {esIngreso ? <small>En stock: {item.cantidad} {item.unidad}</small> : <AyudaCantidad cantidad={cantidad} hay={disponible(item)} unidad={item.unidad}>{textoDisponible(item)}</AyudaCantidad>}
                </div>
                {esIngreso && <CampoVenceMerch item={item} />}
              </div>
              {esIngreso
                ? <CamposIngresoMerch item={item} onAviso={f.setError} />
                : <CamposSalidaMerch item={item} cantidad={cantidad} onAviso={f.setError} />}
            </>
          ) : esIngreso ? (
            <div className="dos-columnas">
              <div className="campo">
                <label htmlFor="cantidad">CANTIDAD</label>
                <CampoNumero id="cantidad" decimales={decimales} placeholder="Ej. 10" autoFocus onAviso={f.setError} />
                <small>En stock: {item.cantidad} {item.unidad}</small>
              </div>
              {llevaVence(categoria) && <CampoVencimiento />}
            </div>
          ) : (
            <div className="campo">
              <label htmlFor="cantidad">{categoria === 'Ropería' ? `CANTIDAD EN TOTAL (${item.unidad.toUpperCase()})` : 'CANTIDAD'}</label>
              <CampoNumero id="cantidad" decimales={decimales} placeholder="Ej. 10" autoFocus onAviso={f.setError} onInput={e => setCantidad(e.target.value)} className={excede(cantidad, disponible(item)) ? 'excede' : undefined} />
              <AyudaCantidad cantidad={cantidad} hay={disponible(item)} unidad={item.unidad}>{categoria === 'Ropería' ? `En stock: ${item.cantidad} ${item.unidad}` : textoDisponible(item)}</AyudaCantidad>
            </div>
          )}

          {esIngreso && !merch && <CampoDonador donadores={estado.donadores} actividades={opcionesActividad()} />}
          {categoria === 'Ropería' && !esIngreso && <CampoDestino ninos={opcionesPara(categoria)} grupos={opcionesGrupo()} lugares={opcionesLugar()} item={item} cantidad={cantidad} hay={disponible(item)} />}
          {categoria === 'Ropería' && esIngreso && <CampoParaNino ninos={opcionesPara(categoria)} />}
          {llevaPara(categoria) && categoria !== 'Ropería' && !esIngreso && <CampoPara ninos={opcionesPara(categoria)} />}
          <CampoObservaciones ejemplo={merch ? (esIngreso ? 'Ej. llegaron 2 cajas golpeadas' : 'Ej. vendido en la kermés') : esIngreso ? 'Ej. llegó en cajas abolladas, falta la boleta' : 'Ej. se usó para la fiesta del sábado'} />

          <MensajeError f={f} />
        </div>

        <Botones textoGuardar={esIngreso ? 'Revisar ingreso' : 'Revisar salida'} enviando={f.enviando} />
      </form>

      {datos && <ConfirmarMovimiento modal={modal} datos={datos} onVolver={() => setDatos(null)} />}
    </Fondo>
  );
}

function notaPrecio(precio, item, cantidad) {
  if (precio === Number(item.precio)) return '';
  if (precio === precioSugerido(item, cantidad)) return ' (con descuento por cantidad)';
  return ` (precio de venta ${soles(item.precio)})`;
}

function filasMerch(datos, esIngreso, item) {
  const m = datos.merch;
  const persona = p => (p?.nombre ? p.nombre + (p.nuevo ? ' (nuevo)' : '') : '');
  const comprobante = [nombreComprobante(m.comprobanteTipo), m.comprobanteNumero].filter(Boolean).join(' ');
  return (esIngreso ? [
    ['Vence', datos.vence ? fechaVence(datos.vence) : ''],
    ['Lote', m.loteCodigo],
    ['Proveedor', persona(m.proveedor)],
    ['Costo de compra c/u', m.costo != null ? soles(m.costo) : ''],
    ['Costo de compra total', m.costo != null ? soles(totalVenta(m.costo, datos.cantidad)) : ''],
    ['Elaborado por', m.taller],
    ['Costo de materiales', m.costoMateriales != null ? soles(m.costoMateriales) : ''],
  ] : [
    ['Precio de venta c/u', soles(m.precio) + notaPrecio(m.precio, item, datos.cantidad)],
    ['Subtotal', m.igv ? soles(totalVenta(m.precio, datos.cantidad)) : ''],
    ['IGV (18%)', m.igv ? soles(montoIgv(totalVenta(m.precio, datos.cantidad))) : ''],
    ['Total', soles(totalVenta(m.precio, datos.cantidad, m.igv))],
    ['Comprador', persona(m.comprador)],
    ['Medio de pago', nombreMedio(m.medioPago)],
  ]).concat([
    ['Comprobante', comprobante],
    ['Nota', datos.observaciones],
    ['Responsable', usuario.nombre],
    ['Fecha y hora', fechaActual()],
  ]).filter(([, valor]) => valor);
}

// paso 2 de un ingreso o salida
function ConfirmarMovimiento({ modal, datos, onVolver }) {
  // el servidor puede rechazarlo (otra persona saco antes): el aviso sale aqui y el AHORA se actualiza
  const f = useFormulario();
  const { item, movimiento: tipo } = modal;
  const esIngreso = tipo === 'Ingreso';
  const alRopero = esIngreso && datos.para.length > 0;
  const despues = alRopero ? item.cantidad : redondear(item.cantidad + (esIngreso ? datos.cantidad : -datos.cantidad));
  const quedaBajo = !esIngreso && despues < item.minimo;
  // otra persona saco mientras se revisaba: lo de abajo ya no vale, hay que volver a poner la cantidad
  const yaNoAlcanza = !esIngreso && datos.cantidad > disponible(item);

  const filas = datos.merch ? filasMerch(datos, esIngreso, item) : [
    ['Vence', esIngreso ? (datos.vence ? fechaVence(datos.vence) : 'No tiene fecha') : ''],
    ['Donado por', datos.donador.nombre ? datos.donador.nombre + (datos.donador.nuevo ? ' (nuevo donador)' : '') : (esIngreso ? 'Compra del hogar' : '')],
    ['Actividad', datos.actividad],
    ['A dónde va', datos.destino ? textoDestino(datos) : ''],
    ['Para', datos.destino ? '' : datos.para.length ? textoPara(datos) : (!esIngreso && datos.esSalud ? 'Uso general' : '')],
    ['Nota', datos.observaciones],
    ['Responsable', usuario.nombre],
    ['Fecha y hora', fechaActual()],
  ].filter(([, valor]) => valor);

  return (
    <form className="modal" id="form-movimiento-confirmar" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, () => confirmarMovimiento(modal, datos))}>
      <Cabecera codigo={item.codigo} color={colorVencimiento(item)} titulo={item.nombre} subtitulo={sobreProducto(item, esIngreso ? 'Revisa el ingreso' : 'Revisa la salida')} onVolver={onVolver} />

      <div className="modal-cuerpo">
        <Cambio antes={item.cantidad} despues={yaNoAlcanza ? '—' : despues} signo={alRopero ? '' : esIngreso ? '+' : '−'} cantidad={alRopero ? 'sin cambio' : datos.cantidad} clase={esIngreso ? 'ingreso' : 'salida'} unidad={item.unidad} />

        <p className={`ajuste-diferencia ${esIngreso ? 'sobra' : 'falta'}`}>
          {esIngreso ? 'Entran' : 'Salen'} {datos.cantidad} {item.unidad}{alRopero && ` y pasan al ropero de ${datos.para[0].replace(/ \(.*\)$/, '')}`}
        </p>

        {quedaBajo && !yaNoAlcanza && <p className="aviso-grande">Quedará bajo el stock mínimo ({item.minimo} {item.unidad}).</p>}

        {!esIngreso && !yaNoAlcanza && <LotesSalida plan={datos.plan} unidad={item.unidad} />}

        <Datos filas={filas} />
        <MensajeError f={f} />
      </div>

      {yaNoAlcanza ? (
        <div className="modal-footer">
          <button type="button" className="btn btn-verde" data-accion="corregir-cantidad" onClick={onVolver}>Volver y cambiar la cantidad</button>
        </div>
      ) : (
        <Botones textoGuardar={`Confirmar ${esIngreso ? 'ingreso' : 'salida'}`} enviando={f.enviando} conCancelar={false} />
      )}
    </form>
  );
}

// ---------- producto nuevo (dentro de un ingreso) ----------
// solo se define el producto; cuanto entra, vence y donador se ponen en su fila de la lista
export function ModalProducto({ modal }) {
  if (esMerch(modal.categoria)) return <ModalProductoMerch modal={modal} />;
  if (modal.categoria === 'Ropería') return <ModalProductoPrenda modal={modal} />;
  return <ModalProductoInventario modal={modal} />;
}

// ejemplo del nombre de cada inventario
const ejemplosNombre = { Salud: 'Ej. Ibuprofeno 400 mg', Higiene: 'Ej. Shampoo anticaspa', Limpieza: 'Ej. Lejía', Alimentos: 'Ej. Leche Evaporada Gloria' };

// Ropería: la prenda y su talla (el nombre sale de ahi: "Polo talla M")
function ModalProductoPrenda({ modal }) {
  const f = useFormulario();
  const b = modal.borrador ?? {};
  const [prenda, setPrenda] = useState(() => (prendas.some(([p]) => p === b.prenda) ? b.prenda : ''));
  const [talla, setTalla] = useState(b.talla ?? '');
  const [detalle, setDetalle] = useState(b.detalle ?? '');
  const esOtro = prenda === 'otro';
  // mientras no la elija: "pares" si escribe medias o guantes
  const [unidadElegida, setUnidadElegida] = useState(b.unidad ?? '');
  const unidad = unidadPrenda(prenda, unidadElegida || (vieneEnPares(detalle) ? 'pares' : 'unidades'));
  const previa = prenda && (esOtro ? detalle : talla).trim() ? nombrePrenda({ prenda, talla, detalle }) : '';
  // los mismos tipos que en Tallas: asi ¿Qué falta? los reconoce
  const sugeridos = tiposDePrenda[prenda] ?? [];
  // en "Otro" se escribe libre: se avisa si ya hay algo parecido ("frazada" y "Frazada 2 plazas")
  const parecidos = esOtro && detalle.trim().length > 2 ? productosParecidos(detalle).filter(p => p.categoria === 'Ropería') : [];
  const existe = previa && estado.roperia.find(p => p.nombre.toLowerCase() === previa.toLowerCase());

  return (
    <Fondo>
      <form className="modal" id="form-producto" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarProducto(modal, v))}>
        <Cabecera codigo={<IconoRoperia />} color="rosa" titulo="Nuevo en Ropería" subtitulo={modal.areaFija ? <EnArea categoria={modal.categoria}>Se guarda con el ingreso</EnArea> : 'Se guarda junto con el ingreso'} />
        <div className="modal-cuerpo">
          {!modal.areaFija && <SelectorCategoria modal={modal} />}

          <div className="campo">
            <label>¿QUÉ ES?</label>
            <div className="filtros selector-categoria" role="radiogroup" aria-label="Qué es">
              {prendas.map(([valor, texto]) => (
                <button key={valor} type="button" role="radio" aria-checked={valor === prenda} className={valor === prenda ? 'activo' : ''} id={valor === prendas[0][0] ? 'prenda' : undefined}
                  data-accion="prenda" onClick={() => {
                    if (valor === prenda) return;
                    setPrenda(valor);
                    setDetalle('');
                    setTalla('');
                  }}>{texto}</button>
              ))}
            </div>
            <input type="hidden" name="prenda" value={prenda} />
          </div>

          {esOtro ? (
            <>
              <div className="dos-columnas etiqueta-larga" key="otro">
                <div className="campo">
                  <label htmlFor="detalle">¿QUÉ COSA?</label>
                  <input id="detalle" name="detalle" type="text" autoComplete="off" autoFocus maxLength={largos.detallePrenda} placeholder="Ej. Frazada, toalla, medias" onInput={e => setDetalle(e.target.value)} />
                </div>
                <div className="campo">
                  <label htmlFor="talla">TALLA O TAMAÑO (OPCIONAL)</label>
                  <input id="talla" name="talla" type="text" autoComplete="off" maxLength={largos.tamano} placeholder="Ej. grande" onInput={e => setTalla(e.target.value)} />
                </div>
              </div>
              <Coincidencias parecidos={parecidos} onElegir={(cat, id) => usarExistente(modal, cat, id)} />
            </>
          ) : (
            <div className="dos-columnas" key={prenda}>
              <div className="campo">
                <label htmlFor="talla">TALLA</label>
                <input id="talla" name="talla" type="text" autoComplete="off" maxLength={largos.talla} placeholder={prenda === 'calzado' ? 'Ej. 40' : prenda === 'pantalon' ? 'Ej. 30' : 'Ej. M'} onInput={e => setTalla(e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="detalle">TIPO</label>
                <ElegirTipo id="detalle" tipos={sugeridos} inicial={detalle} vacio="Sin especificar" maximo={largos.detallePrenda} onCambiar={setDetalle} />
              </div>
            </div>
          )}
          {previa && <p className={existe ? 'aviso-nombre' : 'presentacion-previa'}>{existe ? `Ya existe "${existe.nombre}": elígelo en vez de crearlo.` : `Se guardará como "${previa}"`}</p>}

          <div className={esOtro ? 'dos-columnas' : ''}>
            {esOtro && (
              <div className="campo">
                <label htmlFor="unidad">SE CUENTA EN</label>
                <Desplegable id="unidad" name="unidad" valor={unidad} onChange={setUnidadElegida} opciones={unidadesPrenda.map(u => [u, mayuscula(u)])} />
              </div>
            )}
            <div className="campo">
              <label htmlFor="minimo">STOCK MÍNIMO{prenda ? ` (${unidad.toUpperCase()})` : ''}</label>
              <CampoNumero id="minimo" decimales={0} placeholder="Ej. 2" onAviso={f.setError} />
            </div>
          </div>

          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Crear y seguir" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// tipo de pantalon o calzado: de la lista u otro escrito a mano
function ElegirTipo({ id, tipos, inicial = '', vacio, maximo, onCambiar }) {
  // el que ya tenia tambien sale, aunque no este en la lista
  const [opciones] = useState(() => [...new Set([...tipos, ...(inicial ? [inicial] : [])])]);
  const [elegido, setElegido] = useState(inicial);
  const otro = useRef(null);
  useEffect(() => {
    if (elegido === 'otro') otro.current.focus();
  }, [elegido]);
  return (
    <>
      <Desplegable id={id} valor={elegido} opciones={[['', vacio], ...opciones.map(t => [t, mayuscula(t)]), ['otro', '+ Otro…']]} onChange={v => {
        setElegido(v);
        onCambiar?.(v === 'otro' ? '' : v);
      }} />
      {elegido === 'otro'
        ? <input ref={otro} name={id} type="text" autoComplete="off" maxLength={maximo} aria-label="Cuál" placeholder="¿Cuál?" onInput={e => onCambiar?.(e.target.value)} />
        : <input type="hidden" name={id} value={elegido} />}
    </>
  );
}

// talla, cuantas tiene y (si se puede) cual prefiere
function PrendaNino({ prenda, titulo, r, ejemplo, tipos, onAviso }) {
  const tenia = r?.tiene[prenda] ?? 0;
  const [tiene, setTiene] = useState(String(tenia));
  const [crecio, setCrecio] = useState(false);
  // al cambiar de talla, lo que tenia ya no le queda
  const cambiarTalla = texto => {
    const otra = Boolean(r?.[prenda]) && tallaNormal(texto) !== r[prenda];
    if (otra !== crecio) setTiene(otra ? '0' : String(tenia));
    setCrecio(otra);
  };
  return (
    <fieldset className="prenda-nino">
      <legend>{titulo}</legend>
      <div className={tipos ? 'prenda-nino-campos con-tipo' : 'prenda-nino-campos'}>
        <div className="campo">
          <label htmlFor={prenda}>TALLA</label>
          <input id={prenda} name={prenda} type="text" autoComplete="off" maxLength={largos.talla} defaultValue={r?.[prenda]} placeholder={ejemplo} onInput={e => cambiarTalla(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor={`tiene-${prenda}`}>CUÁNTOS TIENE</label>
          <CampoNumero id={`tiene-${prenda}`} decimales={0} value={tiene} onAviso={onAviso} onInput={e => setTiene(e.target.value)} />
        </div>
        {tipos && (
          <div className="campo">
            <label htmlFor={`${prenda}-tipo`}>PREFIERE</label>
            <ElegirTipo id={`${prenda}-tipo`} tipos={tipos} inicial={r?.[`${prenda}Tipo`]} vacio="Cualquiera" maximo={largos.tipoPrenda} />
          </div>
        )}
      </div>
      {crecio && tenia > 0 && <small>Cambió de talla: {tenia === 1 ? 'la que tenía ya no cuenta' : `las ${tenia} que tenía ya no cuentan`}. Pon cuántas tiene de la nueva.</small>}
    </fieldset>
  );
}

// Ropería > Tallas: agregar o cambiar la talla de alguien
export function ModalResidente({ modal }) {
  // desde el historial clinico no se piden las tallas
  const { clinico } = modal;
  const f = useFormulario();
  const r = estado.residentes.find(x => x.id === modal.residenteId);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [casa, setCasa] = useState(r?.casa ?? '');
  // las casas del hogar (y la que ya tenia, si fuera otra de antes)
  const casas = [...new Set([...casasSugeridas, ...(r?.casa ? [r.casa] : [])])];
  const quitar = async () => {
    try {
      await quitarResidente(modal);
    } catch (err) {
      f.setError(err.message || 'No se pudo quitar: vuelve a intentarlo.');
    }
  };

  return (
    <Fondo>
      <form className="modal" id="form-residente" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => (clinico ? agregarNino : guardarResidente)(modal, v))}>
        {clinico
          ? <Cabecera codigo={<IconoClinica />} color="verde" titulo="Agregar niño" subtitulo="Después se abre su ficha para llenarla" />
          : <Cabecera codigo={<IconoRoperia />} color="rosa" titulo={r ? nombreCorto(r.nombre, r.apellidos) : 'Agregar a Tallas'} subtitulo={r ? `${r.casa} · cambiar tallas` : 'Su grupo y sus tallas'} />}
        <div className="modal-cuerpo">
          {/* completos: en la app se ve el primer nombre y el primer apellido (Juan Quispe) */}
          <div className="dos-columnas">
            <div className="campo">
              <label htmlFor="nombre">NOMBRES</label>
              <input id="nombre" name="nombre" type="text" autoComplete="off" maxLength={largos.nombreResidente} defaultValue={r?.nombre} autoFocus={!r} placeholder="Ej. Juan Pablo" />
            </div>
            <div className="campo">
              <label htmlFor="apellidos">APELLIDOS</label>
              <input id="apellidos" name="apellidos" type="text" autoComplete="off" maxLength={largos.apellidosResidente} defaultValue={r?.apellidos} placeholder="Ej. Quispe Mamani" />
            </div>
          </div>
          <div className="campo">
            <label htmlFor="casa">GRUPO</label>
            <Desplegable id="casa" name="casa" valor={casa} onChange={setCasa} opciones={[['', 'Elige el grupo…'], ...casas.map(c => [c, c])]} />
          </div>
          {!clinico && <>
          <PrendaNino prenda="polo" titulo="POLO" r={r} ejemplo="Ej. M" tipos={tiposPolo} onAviso={f.setError} />
          <PrendaNino prenda="pantalon" titulo="PANTALÓN" r={r} ejemplo="Ej. 30" tipos={tiposPantalon} onAviso={f.setError} />
          <PrendaNino prenda="calzado" titulo="CALZADO" r={r} ejemplo="Ej. 40" tipos={tiposCalzado} onAviso={f.setError} />
          <div className="campo">
            <label htmlFor="nota">NOTA (OPCIONAL)</label>
            <input id="nota" name="nota" type="text" autoComplete="off" maxLength={largos.notaTalla} defaultValue={r?.nota} placeholder="Ej. es alérgico a la lana" />
          </div>
          </>}

          {r && esAdmin() && (confirmarQuitar
            ? (
              <div className="aviso-quitar">
                <span>¿Quitar a {r.nombre} de Tallas?</span>
                <button type="button" className="btn btn-blanco" onClick={() => setConfirmarQuitar(false)}>No</button>
                <button type="button" className="btn btn-rojo" data-accion="quitar-talla" onClick={quitar}>Sí, quitar</button>
              </div>
            )
            : <button type="button" className="link link-rojo" onClick={() => setConfirmarQuitar(true)}>Quitar de Tallas</button>)}

          <MensajeError f={f} />
        </div>
        <Botones textoGuardar={r ? 'Guardar tallas' : 'Agregar'} enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

function SelectorCategoria({ modal }) {
  // al cambiar de categoria se conserva de donde vino
  const desde = {
    itemId: modal.itemId, nombre: modal.nombre, codigoBarras: modal.codigoBarras, presentacion: modal.presentacion, volver: modal.volver, alCerrar: modal.alCerrar,
    borrador: modal.borrador, borradorFila: modal.borradorFila,
  };
  return (
    <div className="campo">
      <label>CATEGORÍA</label>
      <div className="filtros selector-categoria">
        {categorias.map(c => (
          <button key={c} type="button" className={c === modal.categoria ? 'activo' : ''} data-accion="categoria-producto" onClick={() => abrirProducto(c, desde)}>{nombreCategoria(c)}</button>
        ))}
      </div>
    </div>
  );
}

function ModalProductoMerch({ modal }) {
  const f = useFormulario();
  const nombreInicial = modal.borrador?.nombre ?? modal.nombre;
  const [parecidos, setParecidos] = useState(() => (nombreInicial ? productosParecidos(nombreInicial) : []));
  return (
    <Fondo>
      <form className="modal" id="form-producto" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarProducto(modal, v))}>
        <Cabecera codigo="+" color="morado" titulo="Producto nuevo" subtitulo={modal.areaFija ? <EnArea categoria={modal.categoria}>Se guarda con el ingreso</EnArea> : 'Se guarda junto con el ingreso'} />
        <div className="modal-cuerpo">
          {!modal.areaFija && <SelectorCategoria modal={modal} />}
          <CamposProductoMerch modal={modal} onAviso={f.setError} onNombre={texto => setParecidos(productosParecidos(texto))} />
          <div id="coincidencias"><Coincidencias parecidos={parecidos} onElegir={(cat, id) => usarExistente(modal, cat, id)} /></div>
          <div className="campo">
            <label htmlFor="codigo-barras">CÓDIGO DE BARRAS (OPCIONAL)</label>
            <input id="codigo-barras" name="codigo-barras" type="text" inputMode="numeric" autoComplete="off" maxLength={largos.codigoBarras} defaultValue={modal.codigoBarras} placeholder="Ej. 7751271010016" />
          </div>
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Crear y seguir" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

function ModalProductoInventario({ modal }) {
  const { categoria } = modal;
  const esSalud = categoria === 'Salud';
  const { envases, medidas, sueltos } = presentacionesDe(categoria);
  const subs = subcategoriasInventario(categoria);
  const f = useFormulario();
  const b = modal.borrador ?? {};
  const nombreInicial = b.nombre ?? modal.nombre ?? '';
  const [parecidos, setParecidos] = useState(() => (nombreInicial ? productosParecidos(nombreInicial) : []));
  // lo que hace falta para mostrar u ocultar campos y la vista previa
  // presentacion: la que se dijo por voz ("bolsas de 10 L"), para empezar ya rellenado
  const dicha = modal.presentacion;
  const envasesValidos = ['otro', ...envases, ...sueltos.map(m => `suelto:${m}`)];
  const [envase, setEnvase] = useState(() => {
    if (envasesValidos.includes(b.envase)) return b.envase;
    return envases.includes(dicha?.unidad) ? dicha.unidad : '';
  });
  const [medida, setMedida] = useState(() => {
    if (medidas.includes(b.medida)) return b.medida;
    return medidas.includes(dicha?.tamano?.medida) ? dicha.tamano.medida : medidas[0];
  });
  const [envaseOtro, setEnvaseOtro] = useState((b['envase-otro'] ?? '').trim());
  const [contenido, setContenido] = useState(b['contenido-envase'] ?? (dicha?.tamano ? String(dicha.tamano.valor) : ''));
  const [nombre, setNombre] = useState(nombreInicial);
  const [subcategoria, setSubcategoria] = useState(() => {
    const deLaPestana = estado.seccion === categoria ? estado.inventarioFiltros.subcategoria : null;
    return [b.subcategoria, deLaPestana].find(v => subs.some(([s]) => s === v)) ?? '';
  });

  const suelto = envase.startsWith('suelto:');
  // decimales segun lo elegido
  const decimalesCantidad = suelto ? decimalesDe(envase.slice(7)) : envase ? 0 : 2;
  const decimalesContenido = medidaEntera(medida) ? 0 : 2;

  // al cambiar los decimales, corrige lo que ya estaba escrito
  useEffect(() => {
    const campos = f.formulario.current.elements;
    filtrarNumero(campos.minimo, decimalesCantidad);
    filtrarNumero(campos['contenido-envase'], decimalesContenido);
    setContenido(campos['contenido-envase'].value);
  }, [decimalesCantidad, decimalesContenido, f.formulario]);

  useEffect(() => {
    if (envase === 'otro') f.formulario.current.elements['envase-otro'].focus();
  }, [envase, f.formulario]);

  // vista previa: "Lata x 400 g"
  const numero = texto => {
    const r = cantidadDe('kg')(texto);
    return r.ok ? r.valor : 0;
  };
  let previa = '';
  const nombreEnvase = envase === 'otro' ? envaseOtro : envase && envaseSingular(envase);
  if (suelto) previa = `Suelto, se cuenta en ${envase.slice(7)}`;
  else if (envase && nombreEnvase && numero(contenido)) previa = `${nombreEnvase} x ${numero(contenido)} ${medida}`;

  // como se guardara el nombre: con mayusculas parejas y, si hay otros tamaños, con su tamaño
  let avisoNombre = '';
  const escrito = nombre.trim();
  if (escrito && previa) {
    const presentacion = suelto
      ? { unidad: envase.slice(7), envase: null, contenido: null, medida: null }
      : { unidad: envase === 'otro' ? pluralizar(envaseOtro) : envase, envase: nombreEnvase, contenido: numero(contenido), medida };
    const libre = nombreDisponible(escrito, presentacion, modal.itemId);
    if (libre.repetido) avisoNombre = 'Ya existe con este mismo tamaño: elígelo arriba en vez de crearlo.';
    else if (libre.renombrar.length) {
      const todos = [...libre.renombrar.map(r => r.nombre), libre.nombre].map(n => `"${n}"`);
      avisoNombre = `Ya hay de otro tamaño. Para no confundirlos, se guardarán como ${todos.slice(0, -1).join(', ')} y ${todos.at(-1)}.`;
    } else if (libre.nombre !== escrito) avisoNombre = `Se guardará como "${libre.nombre}".`;
  } else if (escrito && formatoNombre(escrito) !== escrito) avisoNombre = `Se guardará como "${formatoNombre(escrito)}".`;

  return (
    <Fondo>
      <form className="modal" id="form-producto" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarProducto(modal, v))}>
        <Cabecera codigo="+" color={colorCategoria(categoria)} titulo="Producto nuevo" subtitulo={modal.areaFija ? <EnArea categoria={modal.categoria}>Se guarda con el ingreso</EnArea> : 'Se guarda junto con el ingreso'} />

        <div className="modal-cuerpo">
          {!modal.areaFija && <SelectorCategoria modal={modal} />}

          <div className="campo">
            <label htmlFor="nombre">NOMBRE</label>
            <input
              id="nombre"
              name="nombre"
              type="text"
              maxLength={largos.nombreProducto}
              autoComplete="off"
              autoFocus
              defaultValue={nombreInicial}
              placeholder={ejemplosNombre[categoria] ?? ejemplosNombre.Alimentos}
              onInput={e => {
                setNombre(e.target.value);
                setParecidos(productosParecidos(e.target.value));
              }}
            />
            <div id="coincidencias"><Coincidencias parecidos={parecidos} onElegir={(cat, id) => usarExistente(modal, cat, id)} /></div>
          </div>

          {subs.length > 0 && <SelectorSubcategoria categoria={categoria} valor={subcategoria} onCambiar={setSubcategoria} />}

          {/* "caja de 10 tabletas", "lata de 400 g" o "suelto en kg" */}
          <div className="campo">
            <label htmlFor="envase">EN QUÉ VIENE Y CUÁNTO TRAE CADA UNO</label>
            <div className={`fila-presentacion ${!envase || suelto ? 'sin-envase' : ''}`} id="fila-presentacion">
              <Desplegable
                id="envase"
                name="envase"
                aria-label="En qué viene"
                valor={envase}
                onChange={setEnvase}
                opciones={[
                  ['', 'en qué viene…'],
                  [null, 'Envase'],
                  ...envases.map(e => [e, e]),
                  ['otro', '+ otro envase…'],
                  [null, 'Suelto (a granel)'],
                  ...sueltos.map(m => [`suelto:${m}`, m]),
                ]}
              />
              <span className="fila-presentacion-de">de</span>
              <CampoNumero id="contenido-envase" decimales={decimalesContenido} placeholder={esSalud ? '10' : '400'} aria-label="Cuánto trae cada uno" defaultValue={dicha?.tamano?.valor ?? ''} onAviso={f.setError} onInput={e => setContenido(e.target.value)} />
              <Desplegable id="medida" name="medida" aria-label="Medida" valor={medida} onChange={setMedida} opciones={medidas.map(m => [m, m])} />
            </div>
            <input
              id="envase-otro"
              name="envase-otro"
              type="text"
              maxLength={largos.envaseOtro}
              placeholder="Ej. Bidón"
              hidden={envase !== 'otro'}
              onInput={e => setEnvaseOtro(e.target.value.trim())}
            />
            <small>Cada tamaño es un producto distinto: la lata de 400 g y la caja de 1 L se registran por separado.</small>
          </div>

          <p className="presentacion-previa" id="presentacion-previa" hidden={!previa}>{previa}</p>
          {avisoNombre && <p className="aviso-nombre" id="aviso-nombre">{avisoNombre}</p>}

          <div className="dos-columnas">
            <div className="campo">
              <label htmlFor="minimo">STOCK MÍNIMO</label>
              <CampoNumero id="minimo" decimales={decimalesCantidad} placeholder="Ej. 5" onAviso={f.setError} />
            </div>
            <div className="campo">
              <label htmlFor="codigo-barras">CÓDIGO DE BARRAS (OPCIONAL)</label>
              <input id="codigo-barras" name="codigo-barras" type="text" inputMode="numeric" autoComplete="off" maxLength={largos.codigoBarras} defaultValue={modal.codigoBarras} placeholder="Ej. 7751271010016" />
            </div>
          </div>

          <MensajeError f={f} />
        </div>

        <Botones textoGuardar="Crear y seguir" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

export function SelectorSubcategoria({ categoria, valor, onCambiar }) {
  const subs = subcategoriasInventario(categoria);
  return (
    <div className="campo">
      <label>SUBCATEGORÍA</label>
      <div className="filtros selector-categoria selector-subcategoria" role="radiogroup" aria-label="Subcategoría">
        {subs.map(([s, texto], i) => (
          <button key={s} type="button" role="radio" aria-checked={s === valor} className={s === valor ? 'activo' : ''} id={i === 0 ? 'subcategoria' : undefined}
            data-accion="subcategoria-producto" data-subcategoria={s} onClick={() => onCambiar(s)}>{texto}</button>
        ))}
      </div>
      <input type="hidden" name="subcategoria" value={valor} />
      <small>{valor ? ejemplosSubcategoria[valor] : 'Elige una'}</small>
    </div>
  );
}

// productos parecidos al que se crea: tocar uno lo usa en vez de crear uno repetido
function Coincidencias({ parecidos, onElegir }) {
  if (parecidos.length === 0) return null;
  return (
    <div className="coincidencias">
      <span>Ya existe algo parecido. ¿Es alguno de estos? Si es de otro tamaño, sigue y créalo.</span>
      {parecidos.map(({ item, categoria }) => (
        <button key={`${categoria}-${item.id}`} type="button" className="coincidencia" data-accion="usar-existente" onClick={() => onElegir(categoria, item.id)}>
          <span>
            <b>{item.nombre}</b>
            <small>{nombreCategoria(categoria)} · {esMerch(categoria) ? textoTipo(item) : textoPresentacion(item) || `suelto, en ${item.unidad}`} · {item.cantidad} {item.unidad}</small>
          </span>
          <em>Usar este →</em>
        </button>
      ))}
    </div>
  );
}

// ---------- ajuste de stock ----------
// datos del ajuste que se corrige
function BloqueCorreccion({ correccion, item }) {
  const { fila, entre } = correccion;
  return (
    <div className="correccion">
      <b>Estás corrigiendo el conteo del {fila.fecha}</b>
      <p>Ese día el sistema decía <b>{stockAntes(fila)} {item.unidad}</b> y {fila.responsable} contó <b>{fila.saldo} {item.unidad}</b>.</p>
      <span className="correccion-sub">Después de ese conteo hubo</span>
      <MovimientosEntre pasos={entre} unidad={item.unidad} />
      <p>Por eso hoy el sistema dice <b>{item.cantidad} {item.unidad}</b>.</p>
      <p className="correccion-nota">Vuelve a contar lo que hay hoy y escríbelo abajo.</p>
    </div>
  );
}

// muestra si sobra o falta mientras se escribe
function Diferencia({ item, contado }) {
  if (contado === '') return <p className="ajuste-diferencia" id="ajuste-diferencia">Escribe cuánto hay realmente en el almacén</p>;
  const resultado = cantidadDe(item.unidad, { que: 'la cantidad contada', puedeSerCero: true })(contado);
  if (!resultado.ok) return <p className="ajuste-diferencia" id="ajuste-diferencia">{resultado.error}</p>;

  const diferencia = redondear(resultado.valor - item.cantidad);
  if (diferencia === 0) return <p className="ajuste-diferencia" id="ajuste-diferencia">Coincide con el sistema: no hay nada que ajustar</p>;
  return (
    <p className={`ajuste-diferencia ${diferencia > 0 ? 'sobra' : 'falta'}`} id="ajuste-diferencia">
      {diferencia > 0 ? 'Sobran' : 'Faltan'} {Math.abs(diferencia)} {item.unidad} · el stock quedará en {resultado.valor} {item.unidad}
    </p>
  );
}

export function ModalAjuste({ modal }) {
  const { item, correccion } = modal;
  const f = useFormulario();
  const [contado, setContado] = useState('');
  const [motivo, setMotivo] = useState(motivosAjuste[0]);
  // resumen del paso 2
  const [ajuste, setAjuste] = useState(null);

  function revisar(e) {
    let resumen;
    if (f.enviar(e, v => (resumen = revisarAjuste(modal, v)))) setAjuste(resumen);
  }

  return (
    <Fondo>
      <form className="modal" id="form-ajuste" ref={f.formulario} hidden={Boolean(ajuste)} noValidate onSubmit={revisar}>
        <Cabecera codigo={item.codigo} color={colorVencimiento(item)} titulo={item.nombre} subtitulo={sobreProducto(item, 'Ajustar stock')} />

        <div className="modal-cuerpo">
          {correccion && <BloqueCorreccion correccion={correccion} item={item} />}

          <div className="dos-columnas">
            <div className="campo">
              <label>SEGÚN SISTEMA</label>
              <div className="input-fijo">{item.cantidad} {item.unidad}</div>
            </div>
            <div className="campo">
              <label htmlFor="contado">CANTIDAD CONTADA</label>
              <CampoNumero id="contado" decimales={decimalesDe(item.unidad)} placeholder="Ej. 12" autoFocus onAviso={f.setError} onInput={e => setContado(e.target.value.trim())} />
            </div>
          </div>

          <Diferencia item={item} contado={contado} />

          {correccion ? (
            <>
              <div className="campo">
                <label>MOTIVO</label>
                <div className="input-fijo">{motivoCorreccion}</div>
              </div>
              <div className="campo">
                <label htmlFor="nota">¿QUÉ PASÓ EN EL CONTEO ANTERIOR? (OPCIONAL)</label>
                <input id="nota" name="nota" type="text" maxLength={largos.nota} placeholder="Ej. se contó una caja dos veces" />
              </div>
            </>
          ) : (
            <>
              <div className="campo">
                <label htmlFor="motivo">¿POR QUÉ NO COINCIDÍA?</label>
                <Desplegable id="motivo" name="motivo" valor={motivo} onChange={setMotivo} opciones={motivosAjuste.map(m => [m, m])} />
                <small>Si no sabes la causa, deja "Sin identificar"</small>
              </div>
              <div className="campo">
                <label htmlFor="nota">DETALLE {motivo === 'Otro' ? '' : '(OPCIONAL)'}</label>
                <input id="nota" name="nota" type="text" maxLength={largos.nota} placeholder="Ej. 3 latas abolladas" />
              </div>
            </>
          )}

          <MensajeError f={f} />
        </div>

        <Botones textoGuardar="Revisar ajuste" enviando={f.enviando} />
      </form>

      {ajuste && <ConfirmarAjuste modal={modal} ajuste={ajuste} onVolver={() => setAjuste(null)} />}
    </Fondo>
  );
}

// paso 2: resumen para confirmar
// grande: diferencia de mas del 25%
function ConfirmarAjuste({ modal, ajuste, onVolver }) {
  const f = useFormulario();
  const { item, correccion } = modal;
  const grande = Math.abs(ajuste.diferencia) > item.cantidad * 0.25;

  return (
    <form className="modal" id="form-ajuste-confirmar" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, () => confirmarAjuste(modal, ajuste))}>
      <Cabecera codigo={item.codigo} color={colorVencimiento(item)} titulo={item.nombre} subtitulo={sobreProducto(item, 'Revisa el ajuste')} onVolver={onVolver} />

      <div className="modal-cuerpo">
        <Cambio
          antes={item.cantidad}
          despues={ajuste.contado}
          signo={ajuste.diferencia > 0 ? '+' : '−'}
          cantidad={Math.abs(ajuste.diferencia)}
          clase="ajuste"
          unidad={item.unidad}
          etiquetas={['SISTEMA', 'CONTADO']}
        />

        {correccion && <BloqueCorreccion correccion={correccion} item={item} />}

        <p className={`ajuste-diferencia ${ajuste.diferencia > 0 ? 'sobra' : 'falta'}`}>
          {ajuste.diferencia > 0 ? 'Sobran' : 'Faltan'} {Math.abs(ajuste.diferencia)} {item.unidad}
        </p>

        {grande && <p className="aviso-grande">Es una diferencia grande. Si puedes, vuelve a contar antes de confirmar.</p>}

        <Datos filas={[
          ['Motivo', ajuste.motivo],
          ...(ajuste.nota ? [['Detalle', ajuste.nota]] : []),
          ['Responsable', usuario.nombre],
          ['Fecha y hora', fechaActual()],
        ]} />

        <p className="ajuste-nota">
          Los ajustes no se borran ni se editan. Si te equivocas, abre este ajuste en el historial
          y usa "Corregir este ajuste".
        </p>
        <MensajeError f={f} />
      </div>

      <Botones textoGuardar="Confirmar ajuste" enviando={f.enviando} conCancelar={false} />
    </form>
  );
}

// ---------- unir un producto repetido (solo administrador) ----------
// opciones: productos con la misma unidad
export function ModalUnir({ modal }) {
  const { item, categoria, opciones } = modal;
  const f = useFormulario();
  const [elegido, setElegido] = useState('');
  const destino = opciones.find(o => String(o.id) === elegido);

  return (
    <Fondo>
      <form className="modal" id="form-unir" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarUnion(modal, v))}>
        <Cabecera codigo={item.codigo} color={colorVencimiento(item)} titulo={item.nombre} subtitulo={sobreProducto(item, 'Unir productos')} />

        <div className="modal-cuerpo">
          <p className="ajuste-nota">
            Úsalo cuando el mismo producto se registró dos veces. "{item.nombre}" dejará de aparecer
            y sus {item.cantidad} {item.unidad} se sumarán al producto que elijas. Su historial no se borra.
          </p>

          {opciones.length ? (
            <>
              <div className="campo">
                <label htmlFor="unir-con">SE UNE CON</label>
                <Desplegable
                  id="unir-con"
                  name="unir-con"
                  buscar="Buscar producto"
                  valor={elegido}
                  onChange={setElegido}
                  opciones={[['', 'Elige el producto que se queda'], ...opciones.map(o => [String(o.id), `${o.nombre} · ${o.cantidad} ${o.unidad}`])]}
                />
              </div>
              <p className={`ajuste-diferencia ${destino ? 'sobra' : ''}`} id="unir-resumen">
                {destino
                  ? `"${destino.nombre}" quedará con ${destino.cantidad} + ${item.cantidad} = ${redondear(destino.cantidad + item.cantidad)} ${item.unidad}`
                  : 'Elige el producto que se queda'}
              </p>
            </>
          ) : (
            <p className="ajuste-diferencia">No hay otro producto en {nombreCategoria(categoria)} con la misma {item.prenda ? 'prenda y talla' : 'presentación'} ({sobreProducto(item)}).</p>
          )}

          <MensajeError f={f} />
        </div>

        <Botones textoGuardar="Unir productos" enviando={f.enviando} conCancelar desactivado={!opciones.length} />
      </form>
    </Fondo>
  );
}

// ---------- dar de baja lo vencido ----------
// Alimentos y Salud: solo se edita el stock minimo (el nombre y la presentacion quedan fijos por el historial)
export function ModalEditarMinimo({ modal }) {
  const { item, categoria } = modal;
  const f = useFormulario();
  const conSubcategoria = subcategoriasInventario(categoria).length > 0;
  const [subcategoria, setSubcategoria] = useState(item.subcategoria ?? '');
  return (
    <Fondo>
      <form className="modal" id="form-editar-minimo" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarMinimo(modal, v))}>
        <Cabecera codigo={item.codigo} color={colorVencimiento(item)} titulo={item.nombre} subtitulo={`${nombreCategoria(categoria)} · ${conSubcategoria ? 'Editar datos' : 'Editar stock mínimo'}`} />
        <div className="modal-cuerpo">
          {conSubcategoria && <SelectorSubcategoria categoria={categoria} valor={subcategoria} onCambiar={setSubcategoria} />}
          <div className="campo">
            <label htmlFor="minimo">STOCK MÍNIMO ({item.unidad.toUpperCase()})</label>
            <CampoNumero id="minimo" decimales={decimalesDe(item.unidad)} placeholder="Ej. 5" defaultValue={item.minimo ?? ''} autoFocus onAviso={f.setError} />
            <small>Hay {item.cantidad} {item.unidad}. Si baja de este número, aparece en "Stock bajo" y en las alertas.</small>
          </div>
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

export function ModalBaja({ modal }) {
  const { item } = modal;
  const f = useFormulario();
  const vencida = cantidadVencida(item);

  return (
    <Fondo>
      <form className="modal" id="form-baja" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => confirmarBaja(modal, v))}>
        <Cabecera codigo={item.codigo} color="rojo" titulo={item.nombre} subtitulo={sobreProducto(item, 'Dar de baja lo vencido')} />

        <div className="modal-cuerpo">
          <Cambio antes={item.cantidad} despues={redondear(item.cantidad - vencida)} signo="−" cantidad={vencida} clase="salida" unidad={item.unidad} />

          <Datos filas={[
            ...lotesVencidos(item).map(l => [`Lote del ${fechaLote(l.ingreso)}`, `${l.quedan} ${item.unidad} · venció ${fechaVence(l.vence)}`]),
            ['Motivo', 'Baja por vencimiento'],
            ['Responsable', usuario.nombre],
            ['Fecha y hora', fechaActual()],
          ]} />

          <div className="campo">
            <label htmlFor="nota">DETALLE (OPCIONAL)</label>
            <input id="nota" name="nota" type="text" maxLength={largos.nota} placeholder="Ej. se botó, olía mal" />
          </div>

          <MensajeError f={f} />

          <p className="ajuste-nota">Confirma solo cuando ya lo hayas sacado del almacén.</p>
        </div>

        <Botones textoGuardar={`Dar de baja ${vencida} ${item.unidad}`} enviando={f.enviando} clase="btn-rojo" conCancelar />
      </form>
    </Fondo>
  );
}

// ---------- "+": registrar varios productos o agregar algo nuevo ----------
function OpcionAgregar({ o }) {
  if (o.descartar) {
    return (
      <div className="opcion-con-descartar">
        <OpcionAgregar o={{ ...o, descartar: null }} />
        <button type="button" className="btn-cerrar" data-accion="descartar-a-medias" aria-label={`Descartar: ${o.titulo}`} title="Descartar" onClick={o.descartar}>×</button>
      </div>
    );
  }
  return (
    <button type="button" className="opcion-agregar" data-accion={o.accion} data-categoria={o.categoria} onClick={o.abrir}>
      <span className={`tarjeta-codigo ${o.color}`}><o.Icono /></span>
      <span>
        <b>{o.titulo}</b>
        <small>{o.detalle}</small>
      </span>
      <span className="opcion-flecha">›</span>
    </button>
  );
}

export function ModalElegir() {
  const lote = estado.lote;
  const registrar = [
    { accion: 'registrar-ingreso', color: 'verde', Icono: IconoIngreso, titulo: 'Registrar ingreso', detalle: 'Lo que entra: donaciones o compras. Si un producto es nuevo, lo creas ahí', abrir: () => empezarLote('Ingreso') },
    { accion: 'registrar-salida', color: 'naranja', Icono: IconoSalida, titulo: 'Registrar salida', detalle: 'Lo que se usa, se entrega o se vende', abrir: () => empezarLote('Salida') },
  ];
  // cada producto nuevo que se cerro a medias
  productosAMedias(lote).forEach((p, i) => {
    const nombre = nombreAMedias(p);
    registrar.splice(i, 0, {
      accion: `seguir-registro${i ? `-${i + 1}` : ''}`, color: 'azul', Icono: IconoIngreso, titulo: nombre ? `Seguir con "${nombre}"` : 'Seguir con lo que dejaste',
      detalle: `Producto nuevo en ${nombreCategoria(p.categoria)}, sin terminar`, abrir: () => seguirRegistro(i), descartar: () => descartarAMedias(i),
    });
  });
  // una lista que se cerro sin guardar
  if (lote?.items.length) {
    const n = lote.items.length;
    // con ingresos y salidas: "Continuar la lista de ingresos y salidas"
    const tipoLista = listaMezclada(lote) ? null : tipoDeItem(lote.items[0]);
    const deQue = tipoLista ? tipoLista.toLowerCase() : 'ingresos y salidas';
    registrar.unshift({ accion: 'continuar-lista', color: 'azul', Icono: tipoLista === 'Salida' ? IconoSalida : IconoIngreso, titulo: `Continuar la lista de ${deQue}`, detalle: `${n} ${n === 1 ? 'producto' : 'productos'} sin guardar`, abrir: abrirLista });
  }
  // los productos nuevos se crean al registrar su ingreso
  const opciones = [
    { accion: 'agregar-donador', color: 'naranja', Icono: IconoDonadores, titulo: 'Donador', detalle: 'Persona o institución', abrir: () => abrirModal({ tipo: 'donador' }) },
    { accion: 'agregar-proveedor', color: 'azul', Icono: IconoProveedores, titulo: 'Proveedor', detalle: 'A quién se le compra merchandising', abrir: () => abrirPersona('proveedor') },
    { accion: 'agregar-comprador', color: 'morado', Icono: IconoCompradores, titulo: 'Comprador', detalle: 'A quién se le vende merchandising', abrir: () => abrirPersona('comprador') },
  ];
  if (esAdmin()) {
    opciones.push({ accion: 'agregar-usuario', color: 'gris', Icono: IconoUsuarios, titulo: 'Usuario', detalle: 'Cuenta para entrar al inventario', abrir: abrirUsuario });
  }

  return (
    <Fondo>
      <div className="modal">
        <Cabecera codigo="+" color="verde" titulo="¿Qué quieres hacer?" subtitulo="Elige una opción" />
        <div className="modal-cuerpo">
          <span className="opciones-grupo">REGISTRAR</span>
          {registrar.map(o => <OpcionAgregar key={o.accion} o={o} />)}
          <span className="opciones-grupo">OTROS</span>
          {opciones.map(o => <OpcionAgregar key={o.titulo} o={o} />)}
        </div>
      </div>
    </Fondo>
  );
}

// ---------- donador nuevo ----------
export function ModalDonador() {
  const f = useFormulario();
  return (
    <Fondo>
      <form className="modal" id="form-donador" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, guardarDonador)}>
        <Cabecera codigo="+" color="naranja" titulo="Agregar donador" subtitulo="Persona o institución que dona al hogar" />
        <div className="modal-cuerpo">
          <div className="campo">
            <label>NOMBRE</label>
            <input id="nuevo-nombre" name="nuevo-nombre" type="text" maxLength={largos.nombreDonador} placeholder="Ej. Parroquia San José" autoFocus />
          </div>
          <div className="campo">
            <label>NÚMERO DE CONTACTO</label>
            <input id="nuevo-telefono" name="nuevo-telefono" type="tel" maxLength={largos.telefono} inputMode="tel" placeholder="Ej. 987 654 321" />
          </div>
          <div className="campo">
            <label htmlFor="nuevo-observaciones">OBSERVACIONES (OPCIONAL)</label>
            <textarea id="nuevo-observaciones" name="nuevo-observaciones" rows={2} maxLength={largos.observaciones} placeholder="Ej. dona cada Navidad" />
            <small>Dirección, persona de contacto, cómo suele ayudar…</small>
          </div>
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Agregar donador" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

const IconoLlave = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="8" cy="15" r="4" stroke="currentColor" strokeWidth="1.8" /><path d="M11 12l8-8m-3 3 2 2m-4 0 1.5 1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);

// contraseña nueva y repetirla (al crear una cuenta y al cambiarla)
// nueva: al cambiar una que ya existe
function CamposClaveNueva({ nueva = false }) {
  return (
    <div className="dos-columnas">
      <CampoClave id="clave-nueva" etiqueta={nueva ? 'CONTRASEÑA NUEVA' : 'CONTRASEÑA'} ayuda="Mínimo 8 caracteres, con letras y números" />
      <CampoClave id="clave-repetida" etiqueta="REPETIR CONTRASEÑA" />
    </div>
  );
}

// ---------- contraseña ----------
// propia: la cambia quien la usa (pide la actual)
// de otra cuenta: el admin le pone una nueva (para cuando la olvido)
export function ModalClave({ modal }) {
  const f = useFormulario();
  const propia = !modal.cuentaId;
  const cuenta = propia ? null : estado.cuentas.find(c => String(c.id) === String(modal.cuentaId));
  if (!propia && !cuenta) return null;

  return (
    <Fondo>
      <form className="modal" id="form-clave" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => (propia ? cambiarMiClave(v) : restablecerClave(modal, v)))}>
        <Cabecera
          codigo={<IconoLlave />}
          color="azul"
          titulo={propia ? 'Cambiar mi contraseña' : 'Restablecer contraseña'}
          subtitulo={propia ? usuario.nombre : `${cuenta.nombre} · @${cuenta.usuario}`}
        />
        <div className="modal-cuerpo">
          {propia
            ? <CampoClave id="clave-actual" etiqueta="CONTRASEÑA ACTUAL" autoComplete="current-password" autoFocus />
            : <p className="ajuste-nota">Úsalo si {cuenta.nombre} olvidó su contraseña. Dile la nueva para que pueda entrar; después la puede cambiar desde su menú.</p>}
          <CamposClaveNueva nueva />
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar={propia ? 'Cambiar contraseña' : 'Guardar contraseña nueva'} enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// ---------- area de una cuenta (o la propia) ----------
export function ModalArea({ modal }) {
  const f = useFormulario();
  const cuenta = estado.cuentas.find(c => String(c.id) === String(modal.cuentaId));
  if (!cuenta) return null;
  const propia = String(cuenta.id) === String(usuario.id);
  return (
    <Fondo>
      <form className="modal" id="form-area" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, v => guardarArea(modal, v))}>
        <Cabecera codigo={<IconoUsuarios />} color="azul" titulo={propia ? 'Cambiar mi área' : 'Cambiar área'} subtitulo={`${cuenta.nombre} · @${cuenta.usuario}`} />
        <div className="modal-cuerpo">
          <CampoArea areas={opcionesArea(cuenta.area)} inicial={cuenta.area} autoFocus />
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Guardar área" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// ---------- mi usuario (con el que entro), desde el menu de arriba ----------
// el nombre no se cambia: es el que sale como responsable en el historial
export function ModalMiUsuario() {
  const f = useFormulario();
  const actual = miUsuario();
  return (
    <Fondo>
      <form className="modal" id="form-mi-usuario" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, cambiarMiUsuario)}>
        <Cabecera codigo={<IconoUsuarios />} color="azul" titulo="Cambiar mi usuario" subtitulo={usuario.nombre} />
        <div className="modal-cuerpo">
          <p className="ajuste-nota">
            {actual ? <>Ahora entras como <b>{actual}</b>. </> : null}
            Tu nombre, <b>{usuario.nombre}</b>, no cambia: es el que sale como responsable en el historial.
          </p>
          <div className="campo">
            <label htmlFor="mi-usuario">USUARIO NUEVO</label>
            <input id="mi-usuario" name="mi-usuario" type="text" maxLength={largos.nombreUsuario} autoCapitalize="none" autoComplete="username" spellCheck={false} placeholder={`Ej. ${actual || 'cocina'}2`} autoFocus />
            <small>Con este entrarás a la app: de 3 a 20 caracteres, sin espacios ni tildes (letras, números y . _ -)</small>
          </div>
          <CampoClave id="mi-usuario-clave" etiqueta="TU CONTRASEÑA" ayuda="Para confirmar que eres tú" autoComplete="current-password" />
          <MensajeError f={f} />
        </div>
        <Botones textoGuardar="Cambiar usuario" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

// ---------- usuario nuevo (solo administrador) ----------
export function ModalUsuario() {
  const f = useFormulario();
  return (
    <Fondo>
      <form className="modal" id="form-usuario" ref={f.formulario} noValidate onSubmit={e => f.enviar(e, guardarUsuario)}>
        <Cabecera codigo="+" color="azul" titulo="Agregar usuario" subtitulo="Cuenta para entrar al inventario" />

        <div className="modal-cuerpo">
          <div className="campo">
            <label>NOMBRE</label>
            <input id="cuenta-nombre" name="cuenta-nombre" type="text" maxLength={largos.nombreCuenta} placeholder="Ej. Cocina, María López" autoFocus />
            <small>Así aparecerá como responsable en el historial</small>
          </div>

          <div className="campo">
            <label htmlFor="cuenta-usuario">USUARIO</label>
            <input id="cuenta-usuario" name="cuenta-usuario" type="text" maxLength={largos.nombreUsuario} autoCapitalize="none" autoComplete="off" placeholder="Ej. cocina" />
            <small>Con este nombre entra a la app: sin espacios ni tildes</small>
          </div>

          <CampoArea areas={opcionesArea()} />

          <CamposClaveNueva />

          <div className="campo">
            <label htmlFor="cuenta-rol">ROL</label>
            <Desplegable id="cuenta-rol" name="cuenta-rol" opciones={[[roles[0], 'Usuario · registra ingresos y salidas'], [roles[1], 'Administrador · además gestiona usuarios']]} />
          </div>

          <MensajeError f={f} />
        </div>

        <Botones textoGuardar="Agregar usuario" enviando={f.enviando} />
      </form>
    </Fondo>
  );
}

