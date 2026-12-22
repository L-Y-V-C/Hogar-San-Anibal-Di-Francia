// piezas de los formularios de las ventanas
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { largos, limitesVencimiento, revisarCampo } from '../validacion.js';
import { estado } from '../estado.js';
import { cerrarModal, intentar, Invalido, anotarBorrador } from '../acciones.js';
import { textoPresentacion, nombreCategoria, colorCategoria, motivosBajaRopa } from '../logica/comunes.js';
import { textoMerch, textoTipo } from '../logica/merch.js';
import { opcionesPorCasa, ninosDelGrupo, reparto, prendasConTalla } from '../logica/roperia.js';
import { Desplegable } from './Desplegable.jsx';
import { CampoFecha } from './Fecha.jsx';
import { IconoOjo } from '../assets/iconos.jsx';

// error del formulario: sale debajo de su campo, lo marca y lo enfoca; si no es de un campo, al final
export function useFormulario() {
  // caja: el .campo donde se muestra
  const [aviso, setAviso] = useState({ texto: '', caja: null });
  // mientras espera al servidor: el boton se desactiva y un segundo clic no guarda dos veces
  const [enviando, setEnviando] = useState(false);
  const ocupado = useRef(false);
  const formulario = useRef(null);
  const ventana = useRef(estado.modal);

  useLayoutEffect(() => {
    const borrador = ventana.current?.borrador;
    if (borrador) devolverTextos(formulario.current, borrador);
  }, []);

  useEffect(() => {
    const form = formulario.current;
    const destino = ventana.current;
    if (!form || !destino) return;
    let pendiente = null;
    const anotar = () => {
      clearTimeout(pendiente);
      pendiente = setTimeout(() => {
        if (!form.isConnected) return;
        destino.borrador = valoresDe(form, { sinClaves: true });
        anotarBorrador();
      }, 0);
    };
    const eventos = ['input', 'change', 'click'];
    eventos.forEach(e => form.addEventListener(e, anotar));
    return () => {
      clearTimeout(pendiente);
      eventos.forEach(e => form.removeEventListener(e, anotar));
    };
  }, []);

  function ponerError(texto, id) {
    const form = formulario.current;
    form?.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
    // por id: en los desplegables el name esta en inputs ocultos
    const campo = (texto && id && form?.querySelector(`[id="${id}"]`)) || null;
    campo?.setAttribute('aria-invalid', 'true');
    const caja = campo?.closest('.campo');
    const aLaVista = caja?.getClientRects().length > 0;
    // el campo ya lo esta diciendo ("Solo hay 8 pares"): no se repite
    const yaLoDice = aLaVista && caja.querySelector('.campo-error:not(.del-formulario)');
    setAviso({ texto: yaLoDice ? '' : texto || '', caja: aLaVista ? caja : null });
    return campo;
  }

  // avisos sin enfocar: para los que salen mientras se escribe
  const setError = (texto, id) => {
    ponerError(texto, id);
  };

  function mostrar(resultado) {
    ponerError(resultado?.error, resultado?.campo)?.focus();
  }

  // al corregir el campo se va su error; al salir de el, se revisa lo escrito
  const alEscribir = useRef(null);
  useEffect(() => {
    alEscribir.current = objetivo => {
      if (aviso.caja?.contains(objetivo)) ponerError('');
    };
  });
  useEffect(() => {
    const form = formulario.current;
    if (!form) return;
    let espera = null;
    const escribio = e => {
      clearTimeout(espera);
      // despues de que el campo guarde lo escrito: si se redibuja antes, se pierde la primera tecla
      const { target } = e;
      setTimeout(() => form.isConnected && alEscribir.current(target), 0);
    };
    const salio = e => {
      const { id, type } = e.target;
      // las fechas se ven como 10/05/2026 pero se guardan como 2026-05-10
      const escrito = campo => campo?.dataset.valor ?? campo?.value;
      const value = escrito(e.target);
      if (type === 'hidden' || !value) return;
      const distinta = id === 'clave-repetida' && value !== form.querySelector('#clave-nueva')?.value;
      const error = distinta ? 'Las contraseñas no coinciden.' : revisarCampo(id, value);
      clearTimeout(espera);
      // un momento despues: si salio por tocar "Guardar", el boton no se mueve bajo el dedo
      if (error) espera = setTimeout(() => form.isConnected && !ocupado.current && escrito(form.querySelector(`[id="${id}"]`)) === value && ponerError(error, id), 250);
    };
    const enviado = () => clearTimeout(espera);
    form.addEventListener('input', escribio);
    form.addEventListener('focusout', salio);
    form.addEventListener('submit', enviado);
    return () => {
      clearTimeout(espera);
      form.removeEventListener('input', escribio);
      form.removeEventListener('focusout', salio);
      form.removeEventListener('submit', enviado);
    };
  }, []);

  // corre la accion con los valores del formulario; devuelve true si salio bien
  function enviar(e, accion) {
    e.preventDefault();
    if (ocupado.current) return false;
    const valores = valoresDe(e.currentTarget);
    let salida;
    const resultado = intentar(() => (salida = accion(valores)));

    // si la accion espera al servidor, el error se muestra al terminar
    if (!resultado && salida instanceof Promise) {
      ocupado.current = true;
      setEnviando(true);
      setError('');
      salida.then(
        () => mostrar(null),
        err => mostrar(err instanceof Invalido ? { error: err.message, campo: err.campo } : { error: 'No se pudo guardar: revisa la conexión y vuelve a intentarlo.' }),
      ).finally(() => {
        ocupado.current = false;
        setEnviando(false);
      });
      return true;
    }
    mostrar(resultado);
    return !resultado;
  }

  return { aviso, setError, formulario, mostrar, enviar, enviando };
}

// valores del formulario como { name: valor }
// si un name se repite (desplegable de varios), queda una lista
export function valoresDe(formulario, { sinClaves = false } = {}) {
  const valores = {};
  for (const [campo, valor] of new FormData(formulario)) {
    if (sinClaves && formulario.elements[campo]?.type === 'password') continue;
    if (!(campo in valores)) valores[campo] = valor;
    else valores[campo] = [].concat(valores[campo], valor);
  }
  return valores;
}

const camposDeTexto = ['text', 'date', 'tel', 'email', 'number', 'search', 'textarea'];
function devolverTextos(formulario, borrador) {
  if (!formulario) return;
  for (const campo of formulario.elements) {
    if (!campo.name || !camposDeTexto.includes(campo.type) || !(campo.name in borrador)) continue;
    const valor = borrador[campo.name];
    if (typeof valor !== 'string' || campo.value === valor) continue;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

// borra lo que no es numero y corta los decimales de mas
// devuelve un aviso si tuvo que borrar algo
export function filtrarNumero(input, decimales) {
  let limpio = input.value.replace(/[^\d.,]/g, '');
  const coma = limpio.search(/[.,]/);
  if (coma >= 0) {
    const entero = limpio.slice(0, coma);
    const resto = limpio.slice(coma + 1).split(/[.,]/)[0];
    limpio = decimales === 0 ? entero : `${entero}${limpio[coma]}${resto.slice(0, decimales)}`;
  }
  if (limpio === input.value) return null;
  input.value = limpio;
  return decimales ? `Aquí solo van números, con hasta ${decimales} decimales.` : 'Aquí solo van números enteros.';
}

// campo de numero: no deja escribir letras
// onAviso(texto): avisa cuando se borro algo
export function CampoNumero({ id, decimales, onAviso, onInput, ...resto }) {
  return (
    <input
      {...resto}
      id={id}
      name={id}
      type="text"
      inputMode={decimales ? 'decimal' : 'numeric'}
      data-numero={decimales}
      maxLength={largos.numero}
      autoComplete="off"
      onInput={e => {
        const aviso = filtrarNumero(e.target, decimales);
        if (aviso) onAviso?.(aviso, id);
        onInput?.(e);
      }}
    />
  );
}

// contraseña con el ojo para verla
// ayuda: texto debajo (las reglas van aqui y no en el placeholder, que en un campo angosto se corta)
export function CampoClave({ id, etiqueta, ayuda, autoComplete = 'new-password', ...resto }) {
  const [ver, setVer] = useState(false);
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="campo-clave">
        <input {...resto} id={id} name={id} type={ver ? 'text' : 'password'} maxLength={largos.clave} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} />
        <button type="button" className={`ver-clave ${ver ? 'activo' : ''}`} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)}>
          <IconoOjo />
        </button>
      </div>
      {ayuda && <small>{ayuda}</small>}
    </div>
  );
}

// fondo oscuro de las ventanas; un clic afuera la cierra
export function Fondo({ panel = false, children }) {
  return (
    <div className={`fondo-modal ${panel ? 'fondo-panel' : ''}`} onClick={e => e.target === e.currentTarget && cerrarModal()}>
      {children}
    </div>
  );
}

// flecha arriba a la izquierda: vuelve a la ventana anterior
// onVolver: para volver dentro de la misma ventana (del paso 2 al paso 1)
export function BotonVolver({ onVolver }) {
  const volver = onVolver ?? estado.modal?.volver;
  if (!volver) return null;
  return (
    <button type="button" className="btn-volver" data-accion="volver" aria-label="Volver" onClick={() => volver()}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

export function Cabecera({ codigo, color, titulo, subtitulo, onVolver }) {
  return (
    <div className="modal-header">
      <BotonVolver onVolver={onVolver} />
      <div className={`tarjeta-codigo ${color}`}>{codigo}</div>
      <div>
        <div className="modal-titulo">{titulo}</div>
        <div className="modal-sub">{subtitulo}</div>
      </div>
      <button type="button" className="btn-cerrar" data-accion="cerrar-modal" onClick={cerrarModal}>×</button>
    </div>
  );
}

// "Ropería · Elige el producto": en que area se esta, con su color
export function EnArea({ categoria, children }) {
  return <><b className={`texto-${colorCategoria(categoria)}`}>{nombreCategoria(categoria)}</b> · {children}</>;
}

// abajo va solo la accion principal; "Cancelar" solo si arriba no hay flecha para volver
// enviando: esperando al servidor
export function Botones({ textoGuardar, enviando = false, clase = 'btn-verde', conCancelar = !estado.modal?.volver, desactivado = false }) {
  return (
    <div className="modal-footer">
      {conCancelar && <button type="button" className="btn btn-blanco" data-accion="cerrar-modal" onClick={cerrarModal}>Cancelar</button>}
      <button type="submit" className={`btn ${clase}`} disabled={enviando || desactivado}>{enviando ? 'Guardando…' : textoGuardar}</button>
    </div>
  );
}

// f: lo que devuelve useFormulario
export function MensajeError({ f }) {
  const { texto, caja } = f.aviso;
  const final = useRef(null);
  // el aviso del final puede quedar fuera de la vista
  useEffect(() => {
    if (texto && !caja) final.current?.scrollIntoView({ block: 'nearest' });
  }, [texto, caja]);
  return (
    <>
      {caja && texto && createPortal(<small className="campo-error del-formulario" role="alert">{texto}</small>, caja)}
      <p className="error" id="error" ref={final}>{caja ? '' : texto}</p>
    </>
  );
}

// subtitulo con la presentacion del producto
export function sobreProducto(item, antes = '') {
  const texto = item.tipoMerch ? textoMerch(item) || textoTipo(item) : textoPresentacion(item) || `suelto, en ${item.unidad}`;
  return [antes, texto].filter(Boolean).join(' · ');
}

// fecha de vencimiento o "No tiene fecha"
// inicial: fecha ya elegida, null si no tiene fecha (al editar)
export function CampoVencimiento({ inicial }) {
  const [sinFecha, setSinFecha] = useState(inicial === null);

  return (
    <div className="campo">
      <label htmlFor="vencimiento">VENCE</label>
      <CampoFecha id="vencimiento" inicial={inicial} desactivado={sinFecha} {...limitesVencimiento()} />
      <label className="check-campo">
        <input
          type="checkbox"
          id="sin-vencimiento"
          name="sin-vencimiento"
          checked={sinFecha}
          onChange={e => setSinFecha(e.target.checked)}
        />
        No tiene fecha
      </label>
    </div>
  );
}

// donador de la lista o uno nuevo; si hay donador, se pide la actividad
// inicial: lo que ya se habia escrito ({ donador, actividad, ... })
export function CampoDonador({ donadores, actividades = [], inicial = {} }) {
  const [donador, setDonador] = useState(inicial.donador ?? '');
  const [actividad, setActividad] = useState(inicial.actividad ?? '');
  const otra = useRef(null);
  useEffect(() => {
    if (actividad === 'otra') otra.current.focus();
  }, [actividad]);

  const opcionesDonador = [['', 'Sin donador (compra del hogar)'], ...donadores.map(d => [String(d.id), d.nombre]), ['nuevo', '+ Nuevo donador']];
  const opcionesActividad = [['', 'Elige una actividad'], ...actividades.map(a => [a, a]), ['otra', '+ Otra actividad…']];

  return (
    <>
      <div className="campo">
        <label htmlFor="donador">DONADOR</label>
        <Desplegable id="donador" name="donador" buscar="Buscar donador" opciones={opcionesDonador} valor={donador} onChange={setDonador} />
      </div>

      <div className="dos-columnas" id="nuevo-donador" hidden={donador !== 'nuevo'}>
        <div className="campo">
          <label>NOMBRE DEL DONADOR</label>
          <input id="donador-nombre" name="donador-nombre" type="text" maxLength={largos.nombreDonador} placeholder="Ej. ADRA Perú" defaultValue={inicial['donador-nombre']} />
        </div>
        <div className="campo">
          <label>NÚMERO DE CONTACTO</label>
          <input id="donador-telefono" name="donador-telefono" type="tel" maxLength={largos.telefono} inputMode="tel" placeholder="Ej. 987 654 321" defaultValue={inicial['donador-telefono']} />
        </div>
      </div>

      {/* solo si hay donador */}
      <div className="campo" id="campo-actividad" hidden={donador === ''}>
        <label htmlFor="actividad">ACTIVIDAD O MOTIVO</label>
        <Desplegable id="actividad" name="actividad" buscar="Buscar actividad" opciones={opcionesActividad} valor={actividad} onChange={setActividad} />
        <input
          id="actividad-otra"
          name="actividad-otra"
          type="text"
          maxLength={largos.actividadOtra}
          placeholder="Ej. Kermés navideña"
          defaultValue={inicial['actividad-otra']}
          hidden={actividad !== 'otra'}
          ref={otra}
        />
      </div>
    </>
  );
}

// area donde trabaja la cuenta (Cocina, Secretaría...) o una nueva con "+ Otra área"
export function CampoArea({ areas, inicial = '', autoFocus = false }) {
  const [area, setArea] = useState(inicial);
  const otra = useRef(null);
  useEffect(() => {
    if (area === 'otra') otra.current.focus();
  }, [area]);
  const opciones = [['', 'Elige el área'], ...areas.map(a => [a, a]), ['otra', '+ Otra área…']];
  return (
    <div className="campo">
      <label htmlFor="cuenta-area">ÁREA</label>
      <Desplegable id="cuenta-area" name="cuenta-area" opciones={opciones} valor={area} onChange={setArea} autoFocus={autoFocus} />
      <input id="cuenta-area-otra" name="cuenta-area-otra" type="text" maxLength={largos.area} placeholder="Ej. Lavandería" hidden={area !== 'otra'} ref={otra} />
      <small>Dónde trabaja: cocina, secretaría, repostería…</small>
    </div>
  );
}

// solo en salidas de Salud: a quien o a quienes se les dio
// sin nadie elegido es uso general
// inicial: nombres ya elegidos (al editar); uno que no esta en la lista va como "otro"
// textos: los de Salud (niños) o los de Ropería (las personas de Tallas, opcional)
const textosPara = {
  salud: { titulo: 'PARA QUIÉN', general: 'Uso general (no es para un niño en particular)', otro: '+ Otro niño/a…', otroCorto: 'otro niño/a', ayuda: 'Puedes elegir a varios niños.' },
  roperia: { titulo: 'PARA QUIÉN (OPCIONAL)', general: 'Sin indicar', otro: '+ Otra persona…', otroCorto: 'otra persona', ayuda: 'Puedes elegir a varias personas.' },
  ninos: { titulo: 'PARA QUIÉN', general: 'Elige a quién', otro: '+ Otra persona…', otroCorto: 'otra persona', ayuda: 'Puedes elegir a varios niños.' },
};

export function CampoPara({ ninos = [], inicial = [], textos = 'salud', alElegir }) {
  const t = textosPara[textos];
  const deFuera = inicial.find(n => !ninos.includes(n));
  const [elegidos, setElegidos] = useState(() => [...inicial.filter(n => ninos.includes(n)), ...(deFuera ? ['otro'] : [])]);
  const [nombreOtro, setNombreOtro] = useState(deFuera ?? '');
  const otro = useRef(null);
  const conOtro = elegidos.includes('otro');
  useEffect(() => {
    if (conOtro) otro.current.focus();
  }, [conOtro]);

  // los niños de Tallas, por grupo (en Salud tambien las otras personas que ya se escribieron, en "Otros")
  const conCasa = textos !== 'salud' || estado.residentes.length > 0;
  const opciones = [['', t.general], ...(conCasa ? opcionesPorCasa(ninos, estado.residentes) : ninos.map(n => [n, n])), ['otro', t.otro]];
  const mostrado = elegidos.length ? elegidos : [''];

  // elegir "uso general" quita a los niños, y elegir un niño quita "uso general"
  function cambiar(nuevo) {
    const agregado = nuevo.find(v => !mostrado.includes(v));
    const quedan = agregado === '' ? [] : nuevo.filter(v => v !== '');
    setElegidos(quedan);
    alElegir?.(quedan.length);
  }

  return (
    <div className="campo">
      <label htmlFor="para">{t.titulo}</label>
      <Desplegable
        id="para"
        name="para"
        multiple
        buscar={conCasa ? 'Buscar niño' : 'Buscar nombre'}
        opciones={opciones}
        valor={mostrado}
        onChange={cambiar}
        // en vez de "+ Otro niño/a…" muestra el nombre que se escribio
        textoBoton={() => (elegidos.length
          ? elegidos.map(n => (n === 'otro' ? nombreOtro.trim() || t.otroCorto : n)).join(', ')
          : opciones[0][1])}
      />
      <input
        id="para-otro"
        name="para-otro"
        type="text"
        maxLength={largos.nino}
        placeholder="Ej. Mateo"
        hidden={!conOtro}
        ref={otro}
        defaultValue={deFuera}
        onInput={e => setNombreOtro(e.target.value)}
      />
      <small>{t.ayuda}</small>
    </div>
  );
}

const destinos = [['hogar', 'Niños del hogar'], ['grupo', 'Un grupo'], ['ninos', 'Niños específicos'], ['lugar', 'Otro lugar'], ['baja', 'Ya no sirve (rota, vieja…)']];

const aNumero = texto => Number(String(texto ?? '').replace(',', '.')) || 0;
// se escribio mas de lo que se puede sacar
export const excede = (cantidad, hay) => aNumero(cantidad) > hay;

// debajo de la cantidad de una salida: lo que hay, o el aviso si se pasa
export function AyudaCantidad({ cantidad, hay, unidad, children }) {
  return excede(cantidad, hay)
    ? <small className="campo-error" role="alert">{hay > 0 ? `Solo hay ${hay} ${unidad}` : 'No hay stock para sacar'}</small>
    : <small>{children}</small>;
}

// la cantidad es el total: dice para cuantos niños es y cuanto le toca a cada uno
function Reparto({ titulo, ninos, cantidad, hay, unidad }) {
  const { alcanza, texto } = reparto(aNumero(cantidad), ninos, hay);
  // se escribe en el campo de arriba, como si lo hiciera la persona
  const poner = () => {
    const campo = document.getElementById('cantidad');
    if (!campo) return;
    campo.value = String(ninos);
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  };
  return (
    <div className={`reparto ${alcanza ? '' : 'no-alcanza'}`} role="status">
      <span>{titulo}{texto && <b>{texto}</b>}</span>
      {ninos > 0 && aNumero(cantidad) !== ninos && (hay >= ninos
        ? <button type="button" className="link" data-accion="uno-para-cada-uno" onClick={poner}>Poner {ninos}</button>
        : !excede(cantidad, hay) && <span>Solo hay {hay} {unidad}</span>)}
    </div>
  );
}

// item: lo que sale; cantidad: lo escrito; hay: lo que se puede sacar
export function CampoDestino({ ninos = [], grupos = [], lugares = [], inicial = {}, item, cantidad = '', hay = 0 }) {
  const [elegidos, setElegidos] = useState(inicial.para?.length ?? 0);
  const [destino, setDestino] = useState(inicial.destino || (inicial.para?.length ? 'ninos' : 'hogar'));
  const [grupo, setGrupo] = useState(inicial.destino === 'grupo' ? inicial.lugar ?? '' : '');
  const delGrupo = ninosDelGrupo(estado.residentes, grupo, item);
  const cuantos = `${delGrupo.cuantos} ${delGrupo.cuantos === 1 ? 'niño' : 'niños'}`;
  let tituloGrupo = delGrupo.cuantos ? `${grupo} tiene ${cuantos}.` : `${grupo} no tiene niños en Tallas.`;
  if (delGrupo.porTalla) tituloGrupo = delGrupo.cuantos ? `En ${grupo}, ${cuantos} ${delGrupo.cuantos === 1 ? 'usa' : 'usan'} esta talla.` : `En ${grupo} nadie usa esta talla.`;
  const lugarDeFuera = inicial.destino === 'lugar' && inicial.lugar && !lugares.includes(inicial.lugar) ? inicial.lugar : '';
  const [lugar, setLugar] = useState(lugarDeFuera ? 'otro' : inicial.destino === 'lugar' ? inicial.lugar ?? '' : '');
  const motivoEscrito = inicial.motivo && !motivosBajaRopa.includes(inicial.motivo) ? inicial.motivo : '';
  const [motivo, setMotivo] = useState(motivoEscrito ? 'otro' : inicial.motivo || '');
  const otro = useRef(null);
  const otroMotivo = useRef(null);
  useEffect(() => {
    if (lugar === 'otro') otro.current?.focus();
  }, [lugar]);
  useEffect(() => {
    if (motivo === 'otro') otroMotivo.current?.focus();
  }, [motivo]);

  return (
    <>
      <div className="campo">
        <label id="destino-titulo">¿A DÓNDE VA?</label>
        <div className="destinos" role="radiogroup" aria-labelledby="destino-titulo" id="destino">
          {destinos.map(([valor, texto]) => (
            <label key={valor} className={`destino ${destino === valor ? 'activo' : ''}`}>
              <input type="radio" name="destino" value={valor} checked={destino === valor} onChange={() => setDestino(valor)} />
              {texto}
            </label>
          ))}
        </div>
        {destino === 'hogar' && <small>Sale para los niños del hogar en general, sin nombres.</small>}
        {destino === 'ninos' && prendasConTalla.some(([p]) => p === item?.prenda) && <small>Se le suma a cada niño lo que recibe, en la pestaña Tallas.</small>}
        {destino === 'baja' && <small>Se quita de Ropería porque ya nadie la puede usar.</small>}
      </div>
      {destino === 'grupo' && (
        <div className="campo">
          <label htmlFor="grupo">GRUPO</label>
          <Desplegable id="grupo" name="grupo" opciones={[['', 'Elige el grupo'], ...grupos.map(g => [g, g])]} valor={grupo} onChange={setGrupo} />
          {grupo && <Reparto titulo={tituloGrupo} ninos={delGrupo.cuantos} cantidad={cantidad} hay={hay} unidad={item.unidad} />}
        </div>
      )}
      {destino === 'ninos' && <CampoPara ninos={ninos} inicial={inicial.para ?? []} textos="ninos" alElegir={setElegidos} />}
      {destino === 'ninos' && elegidos > 1 && <Reparto titulo={`Son ${elegidos} niños.`} ninos={elegidos} cantidad={cantidad} hay={hay} unidad={item.unidad} />}
      {destino === 'baja' && (
        <div className="campo">
          <label htmlFor="motivo-baja">¿POR QUÉ YA NO SIRVE?</label>
          <Desplegable id="motivo-baja" name="motivo-baja" opciones={[['', 'Elige el motivo'], ...motivosBajaRopa.map(m => [m, m]), ['otro', '+ Otro motivo…']]} valor={motivo} onChange={setMotivo} />
          <input id="motivo-baja-otro" name="motivo-baja-otro" type="text" maxLength={largos.motivoBaja} placeholder="Ej. se encogió al lavarla" hidden={motivo !== 'otro'} ref={otroMotivo} defaultValue={motivoEscrito} />
        </div>
      )}
      {destino === 'lugar' && (
        <div className="campo">
          <label htmlFor="lugar">LUGAR</label>
          <Desplegable id="lugar" name="lugar" opciones={[['', 'Elige el lugar'], ...lugares.map(l => [l, l]), ['otro', '+ Otro lugar…']]} valor={lugar} onChange={setLugar} />
          <input id="lugar-otro" name="lugar-otro" type="text" maxLength={largos.lugar} placeholder="Ej. Parroquia San José" hidden={lugar !== 'otro'} ref={otro} defaultValue={lugarDeFuera} />
          <small>Si no está en la lista, elige “+ Otro lugar…” y escribe el nombre.</small>
        </div>
      )}
    </>
  );
}

export function CampoParaNino({ ninos = [], inicial = '' }) {
  const [nino, setNino] = useState(ninos.includes(inicial) ? inicial : '');
  const corto = nino.replace(/ \(.*\)$/, '');
  return (
    <div className="campo">
      <label htmlFor="para">¿ES PARA UN NIÑO EN ESPECIAL? (OPCIONAL)</label>
      <Desplegable id="para" name="para" buscar="Buscar niño" opciones={[['', 'No, va a Ropería'], ...opcionesPorCasa(ninos, estado.residentes)]} valor={nino} onChange={setNino} textoBoton={() => nino || 'No, va a Ropería'} />
      {nino
        ? <p className="ajuste-diferencia sobra aviso-ropero">Va directo al ropero de {corto}</p>
        : <small>Si un padrino la trae para un niño, elígelo aquí.</small>}
    </div>
  );
}

// texto libre opcional de los ingresos y salidas: cerrado hasta que se pida (o si ya tiene algo)
export function CampoObservaciones({ ejemplo, inicial = '' }) {
  const [abierta, setAbierta] = useState(Boolean(inicial));
  if (!abierta) return <button type="button" className="link agregar-nota" data-accion="agregar-nota" onClick={() => setAbierta(true)}>+ Agregar nota</button>;
  return (
    <div className="campo">
      <label htmlFor="observaciones">NOTA (OPCIONAL)</label>
      <textarea id="observaciones" name="observaciones" rows={2} maxLength={largos.observaciones} placeholder={ejemplo} defaultValue={inicial} autoFocus={!inicial} />
    </div>
  );
}
