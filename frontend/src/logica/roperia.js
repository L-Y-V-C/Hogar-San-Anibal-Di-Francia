// Ropería: prendas por talla y la talla de cada residente (pestaña Tallas).
// Con las dos cosas se calcula que falta y que sobra: lo que hay que pedir en donaciones.
// Sin pantalla: igual que backend/api/categorias.py en los nombres de las prendas
import { esTalla } from './comunes.js';

// 'otro' es libre: toallas, frazadas, medias... lo que escriba el hogar
export const prendas = [['polo', 'Polo'], ['pantalon', 'Pantalón'], ['calzado', 'Calzado'], ['otro', 'Otro']];
const nombres = Object.fromEntries(prendas);

// las casas que hay hoy (se puede escribir otra)
export const casasSugeridas = ['Angelitos', 'Franciscos', 'Josefinos'];

// las prendas que se comparan con las tallas de cada residente
export const prendasConTalla = [['polo', 'Polos'], ['pantalon', 'Pantalones'], ['calzado', 'Calzado']];

// cuantas debe tener cada niño si el hogar no lo cambio (igual que backend/api/categorias.py)
export const minimosIniciales = { polo: 1, pantalon: 1, calzado: 1 };

const limpio = t => String(t ?? '').split(/\s+/).filter(Boolean).join(' ');
export const tallaNormal = t => limpio(t).toUpperCase();
// en 'otro' puede ser un tamaño: "2 plazas" queda como se escribio
export const tallaLibre = t => (esTalla(limpio(t)) ? tallaNormal(t) : limpio(t));

// { prenda: 'polo', talla: 'm', detalle: '' } -> 'Polo talla M' (el servidor lo arma igual)
export function nombrePrenda({ prenda, talla = '', detalle = '' }) {
  const extra = limpio(detalle);
  if (prenda === 'otro') {
    const suya = tallaLibre(talla);
    return [extra.charAt(0).toUpperCase() + extra.slice(1), esTalla(suya) ? `talla ${suya}` : suya].filter(Boolean).join(' ');
  }
  return [nombres[prenda], `talla ${tallaNormal(talla)}`, extra].filter(Boolean).join(' ');
}

// 'otro' se cuenta como elija quien lo crea
export const unidadesPrenda = ['unidades', 'pares'];
export const unidadPrenda = (prenda, elegida) => (prenda === 'otro' && unidadesPrenda.includes(elegida) ? elegida : prenda === 'calzado' ? 'pares' : 'unidades');
// lo que siempre viene de a dos: se propone "pares"
export const vieneEnPares = que => /^\s*(medias?|calcet[ií]n(es)?|guantes?|pantuflas?|escarpines)(\s|$)/i.test(que);

export const tiposPolo = ['manga corta', 'manga larga'];
export const tiposPantalon = ['buzo', 'jean', 'overol', 'short'];
export const tiposCalzado = ['zapatillas', 'zapatos', 'botines', 'botines de caña alta'];
// para elegir al crear algo nuevo
export const tiposDePrenda = { polo: tiposPolo, pantalon: tiposPantalon, calzado: tiposCalzado };
const tipoNormal = t => limpio(t).toLowerCase();

// ---------- los niños: se guardan sus nombres y apellidos completos; en la pantalla, el primer nombre y el primer apellido ----------
// igual que backend/api/categorias.py (nombre_corto, etiquetas_ninos)
// "de la Cruz", "del Carpio", "San Martín": el primer apellido lleva sus particulas
const particulas = new Set(['de', 'del', 'la', 'las', 'los', 'san', 'santa']);

// ('Mateo Alejandro', 'Quispe Mamani') -> 'Mateo Quispe'; ('Ana', 'de la Cruz Rojas') -> 'Ana de la Cruz'
// sin apellidos (los de antes): el nombre como esta
export function nombreCorto(nombre, apellidos = '') {
  const nombres = limpio(nombre).split(' ').filter(Boolean);
  const suyos = limpio(apellidos).split(' ').filter(Boolean);
  if (!nombres.length || !suyos.length) return nombres.join(' ');
  const primero = [];
  for (const a of suyos) {
    primero.push(a);
    if (!particulas.has(a.toLowerCase())) break;
  }
  return `${nombres[0]} ${primero.join(' ')}`;
}

// 'QUISPE de la cruz' -> 'Quispe de la Cruz' (como lo guarda el servidor)
export const apellidosPropios = t => limpio(t).split(' ').filter(Boolean)
  .map(p => (particulas.has(p.toLowerCase()) ? p.toLowerCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())).join(' ');

// 'Mateo Alejandro Quispe Mamani'
export const nombreCompleto = r => limpio(`${r.nombre ?? ''} ${r.apellidos ?? ''}`);

// { id: 'Mateo Quispe' }: como se eligen y quedan en las salidas ("para").
// Si dos tienen el mismo nombre corto, con su grupo: 'Mateo Quispe (Angelitos)'
export function etiquetasNinos(residentes) {
  const cortos = new Map(residentes.map(r => [r.id, nombreCorto(r.nombre, r.apellidos)]));
  const veces = new Map();
  for (const c of cortos.values()) veces.set(c.toLowerCase(), (veces.get(c.toLowerCase()) ?? 0) + 1);
  return new Map(residentes.map(r => {
    const corto = cortos.get(r.id);
    return [r.id, veces.get(corto.toLowerCase()) > 1 && r.casa ? `${corto} (${r.casa})` : corto];
  }));
}

// los nombres agrupados por casa, para elegir de una lista. residentes: los de Tallas (de ahi sale su casa);
// los que no estan ahi (personas de fuera, o "Mateo (Franciscos)" de antes) van con la casa que digan, o en "Otros"
export function opcionesPorCasa(nombres, residentes = []) {
  const etiquetas = etiquetasNinos(residentes);
  const suyo = new Map(residentes.map(r => [etiquetas.get(r.id), r]));
  const grupos = new Map();
  for (const n of nombres) {
    const r = suyo.get(n);
    const partes = n.match(/^(.+) \((.+)\)$/);
    const casa = (r ? r.casa : partes?.[2]) || 'Otros';
    if (!grupos.has(casa)) grupos.set(casa, []);
    grupos.get(casa).push([n, r ? nombreCorto(r.nombre, r.apellidos) : partes?.[1] ?? n]);
  }
  const lugar = c => (c === 'Otros' ? 2 : casasSugeridas.includes(c) ? 0 : 1);
  return [...grupos]
    .sort(([a], [b]) => lugar(a) - lugar(b) || casasSugeridas.indexOf(a) - casasSugeridas.indexOf(b) || a.localeCompare(b))
    .flatMap(([casa, lista]) => [[null, casa], ...lista.sort((a, b) => a[1].localeCompare(b[1]))]);
}

// residente como lo usa la pantalla
export function residenteDesdeDoc(doc) {
  return {
    id: doc._id || doc.id,
    _rev: doc._rev,
    nombre: doc.nombre || '',
    apellidos: doc.apellidos || '',
    casa: doc.casa || '',
    polo: tallaNormal(doc.polo),
    poloTipo: tipoNormal(doc.poloTipo),
    pantalon: tallaNormal(doc.pantalon),
    pantalonTipo: tipoNormal(doc.pantalonTipo),
    calzado: tallaNormal(doc.calzado),
    calzadoTipo: tipoNormal(doc.calzadoTipo),
    nota: doc.nota || '',
    // cuantas prendas de su talla tiene ya
    tiene: Object.fromEntries(prendasConTalla.map(([p]) => [p, Number(doc.tiene?.[p]) || 0])),
  };
}

// el que se agrego desde el historial clinico empieza sin ninguna
export const tieneTallas = r => Boolean(r.polo || r.pantalon || r.calzado);

// por casa y luego por nombre
export const ordenResidentes = (a, b) => a.casa.localeCompare(b.casa) || nombreCompleto(a).localeCompare(nombreCompleto(b));

// S antes que M, 28 antes que 30; lo demas por orden alfabetico
const letras = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
export function ordenTallas(a, b) {
  const [ia, ib] = [letras.indexOf(a), letras.indexOf(b)];
  if (ia >= 0 && ib >= 0) return ia - ib;
  const [na, nb] = [Number.parseFloat(a), Number.parseFloat(b)];
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  if (ia >= 0 || !Number.isNaN(na)) return -1;
  if (ib >= 0 || !Number.isNaN(nb)) return 1;
  return a.localeCompare(b);
}

// el tipo que pide alguien y que cubre esa prenda: "overol de jean" sirve a quien usa overol
const tipoQueCubre = (detalle, pedidos) => pedidos
  .filter(t => sirve(detalle, t))
  .sort((a, b) => b.length - a.length)[0];
const sirve = (detalle, tipo) => ` ${tipoNormal(detalle)} `.includes(` ${tipo} `);

// ¿Qué falta? Por cada prenda y talla: cuantas necesitan (el minimo por niño menos las que ya tiene), cuantas hay y la diferencia.
// quien prefiere overol recibe primero un overol; si no hay, cualquiera de su talla.
// a quien no tiene tipo anotado le sirve cualquiera de su talla (primero las que no pidio nadie mas)
// residentes: los de Tallas; productos: los de Ropería (con prenda, talla, detalle y cantidad)
// -> [{ prenda, titulo, filas: [{ talla, usan, necesitan, quienes, hay, diferencia, estado: 'falta'|'justo'|'sobra' }] }]
export function necesidades(residentes, productos, minimos = minimosIniciales) {
  return prendasConTalla.map(([prenda, titulo]) => {
    const tallas = new Map();
    const fila = talla => {
      if (!tallas.has(talla)) tallas.set(talla, { talla, personas: [], stock: [] });
      return tallas.get(talla);
    };
    for (const r of residentes) {
      const talla = tallaNormal(r[prenda]);
      if (!talla) continue;
      const tiene = r.tiene?.[prenda] ?? 0;
      const minimo = minimos[prenda] ?? 1;
      fila(talla).personas.push({
        id: r.id, nombre: nombreCorto(r.nombre, r.apellidos), casa: r.casa || '', nota: r.nota || '', tipo: tipoNormal(r[`${prenda}Tipo`]),
        tiene, minimo, necesita: Math.max(0, minimo - tiene),
      });
    }
    for (const p of productos) {
      const talla = tallaNormal(p.talla);
      if (p.prenda !== prenda || !talla) continue;
      const cantidad = Math.max(0, Number(p.cantidad) || 0);
      fila(talla).stock.push({ id: p.id, nombre: p.nombre || nombrePrenda(p), detalle: tipoNormal(p.detalle), cantidad });
    }
    const filas = [...tallas.values()].map(repartir).sort((a, b) => ordenTallas(a.talla, b.talla));
    return { prenda, titulo, filas };
  });
}

function repartir({ talla, personas, stock }) {
  const pedidos = [...new Set(personas.map(p => p.tipo).filter(Boolean))];
  const libres = stock.map(s => ({ ...s, quedan: s.cantidad, para: [], pedida: tipoQueCubre(s.detalle, pedidos) ?? '' }));
  const tomar = (quien, cumple) => {
    const l = libres.find(x => x.quedan > 0 && cumple(x));
    if (!l) return false;
    l.quedan--;
    if (!l.para.includes(quien.nombre)) l.para.push(quien.nombre);
    return true;
  };
  const quienes = personas.map(p => ({ ...p, faltan: p.necesita, otroTipo: false }));
  // una por una y primero a quien menos tiene: si hay 2 y dos niños necesitan 2, le toca una a cada uno
  const piezas = quienes.flatMap(q => Array.from({ length: q.necesita }, (_, i) => ({ q, nivel: q.tiene + i, dada: false })))
    .sort((x, y) => x.nivel - y.nivel);
  const dar = (elegidas, cumple) => {
    for (const p of elegidas.filter(x => !x.dada)) {
      p.dada = cumple(p.q);
      if (p.dada) p.q.faltan--;
    }
  };
  dar(piezas.filter(p => p.q.tipo).sort((x, y) => x.nivel - y.nivel || y.q.tipo.length - x.q.tipo.length), q => tomar(q, l => sirve(l.detalle, q.tipo)));
  dar(piezas.filter(p => !p.q.tipo), q => tomar(q, l => !l.pedida));
  dar(piezas, q => {
    const dada = tomar(q, l => !l.pedida) || tomar(q, () => true);
    if (dada && q.tipo) q.otroTipo = true;
    return dada;
  });
  for (const q of quienes) q.cubierto = q.faltan === 0;
  const suma = (lista, campo) => lista.reduce((t, x) => t + x[campo], 0);
  const hay = suma(stock, 'cantidad');
  const necesitan = suma(quienes, 'necesita');
  const faltan = suma(quienes, 'faltan');
  const sobran = suma(libres, 'quedan');
  const faltanPorTipo = {};
  for (const q of quienes) if (q.faltan && q.tipo) faltanPorTipo[q.tipo] = (faltanPorTipo[q.tipo] ?? 0) + q.faltan;
  const diferencia = faltan ? -faltan : sobran;
  return {
    talla, usan: quienes.length, necesitan, hay, faltan, sobran, diferencia,
    estado: faltan ? 'falta' : sobran ? 'sobra' : 'justo',
    quienes, faltanPorTipo,
    otroTipo: quienes.filter(q => q.otroTipo),
    stock: libres.map(({ id, nombre, cantidad, para }) => ({ id, nombre, cantidad, para })),
  };
}

// como se llama esa fila: "Pantalón 28"
export function nombreFila(prenda, { talla }) {
  return `${nombres[prenda]} ${talla}`;
}

export function detalleFalta(f) {
  const tipos = Object.entries(f.faltanPorTipo ?? {});
  if (!tipos.length) return '';
  if (tipos.length === 1 && tipos[0][1] === f.faltan) return tipos[0][0];
  return tipos.map(([t, n]) => `${n} ${t}`).join(', ');
}

export function notaFalta(f) {
  if (f.estado !== 'falta') {
    const otros = f.otroTipo ?? [];
    if (otros.length === 1) return `${otros[0].nombre} prefiere ${otros[0].tipo}`;
    return otros.length ? `${otros.length} prefieren otro tipo` : '';
  }
  // por niños, no por prendas: a uno solo le pueden faltar dos overoles
  const aQuienes = f.quienes.filter(q => q.faltan);
  const porTipo = new Map();
  for (const q of aQuienes) if (q.tipo) porTipo.set(q.tipo, (porTipo.get(q.tipo) ?? 0) + 1);
  const tipos = [...porTipo];
  if (!tipos.length) return '';
  if (tipos.length === 1) {
    const [tipo, n] = tipos[0];
    if (n === aQuienes.length) return `${n === 1 ? 'Prefiere' : 'Prefieren'} ${tipo}`;
    return `${n} ${n === 1 ? 'prefiere' : 'prefieren'} ${tipo}`;
  }
  return `Prefieren ${tipos.map(([t, n]) => `${n} ${t}`).join(', ')}`;
}

export function pedidoPorPrenda(grupos) {
  return grupos
    .map(g => {
      const items = g.filas.filter(f => f.estado === 'falta').map(f => ({ talla: f.talla, n: f.faltan, detalle: detalleFalta(f) }));
      return { prenda: g.prenda, titulo: g.titulo, total: items.reduce((t, i) => t + i.n, 0), items };
    })
    .filter(g => g.items.length);
}

const cuantos = {
  polo: n => `${n} ${n === 1 ? 'polo' : 'polos'}`,
  pantalon: n => `${n} ${n === 1 ? 'pantalón' : 'pantalones'}`,
  calzado: n => `${n} ${n === 1 ? 'par' : 'pares'} de calzado`,
  otro: n => `${n} de otros`,
};
export const textoCuantos = (prenda, n) => cuantos[prenda](n);

// "3 polos · 2 pantalones · 1 par de calzado"
export const textoMinimos = minimos => prendasConTalla.map(([p]) => textoCuantos(p, minimos[p])).join(' · ');

export const resumenPedido = pedido => pedido.map(g => textoCuantos(g.prenda, g.total)).join(' · ');

// lo que hay que pedir: "3 polos talla S", "2 pantalones talla 28 (1 overol)", "1 par de calzado talla 37 (botines de caña alta)"
export function textoPedido(grupos) {
  return textoDePedido(pedidoPorPrenda(grupos));
}

const textoDePedido = pedido => pedido.flatMap(g => g.items.map(i => (g.prenda === 'otro'
  ? `${i.talla}: ${textoCuantosOtros(i)}`
  : `${textoCuantos(g.prenda, i.n)} talla ${i.talla}${i.detalle ? ` (${i.detalle})` : ''}`)));

// "3" o "3 pares"
export const textoCuantosOtros = ({ n, unidad }) => (unidad === 'pares' ? `${n} ${n === 1 ? 'par' : 'pares'}` : String(n));

// lo que no se cuenta por niño (frazadas, toallas, medias...): falta lo que no llega a su stock minimo
export function otrasPrendas(productos) {
  return productos
    .filter(p => !prendasConTalla.some(([c]) => c === p.prenda))
    .map(p => ({ id: p.id, nombre: p.nombre, unidad: p.unidad, hay: p.cantidad, minimo: p.minimo || 0, faltan: Math.max(0, (p.minimo || 0) - p.cantidad) }))
    .sort((a, b) => b.faltan - a.faltan || a.nombre.localeCompare(b.nombre));
}

// todo lo que hay que pedir: la ropa de cada niño y lo demas
export function pedidoRoperia({ residentes, roperia, minimosRoperia }) {
  const grupos = necesidades(residentes, roperia, minimosRoperia);
  const otros = otrasPrendas(roperia);
  const pedido = pedidoPorPrenda(grupos);
  const items = otros.filter(o => o.faltan).map(o => ({ talla: o.nombre, n: o.faltan, unidad: o.unidad, detalle: '' }));
  if (items.length) pedido.push({ prenda: 'otro', titulo: 'Otros', total: items.reduce((t, i) => t + i.n, 0), items });
  return { grupos, otros, pedido, total: pedido.reduce((t, g) => t + g.total, 0), lineas: textoDePedido(pedido) };
}

// que le falta a cada uno para llegar al minimo, haya o no guardado para darle
export function faltanPorResidente(grupos) {
  const faltan = new Map();
  for (const g of grupos) {
    for (const f of g.filas) {
      for (const q of f.quienes) {
        if (!q.necesita) continue;
        if (!faltan.has(q.id)) faltan.set(q.id, new Set());
        faltan.get(q.id).add(g.prenda);
      }
    }
  }
  return faltan;
}

// "Hay 7: alcanza para 3 niños y falta para 2" (cuantos, sin elegir a quien se le da)
export function textoAlcanza(f) {
  const ninos = n => `${n} ${n === 1 ? 'niño' : 'niños'}`;
  const necesitan = f.quienes.filter(q => q.necesita).length;
  const faltan = f.quienes.filter(q => q.faltan).length;
  const alcanza = necesitan - faltan;
  if (!f.quienes.length) return `Hay ${f.hay} y nadie usa esta talla`;
  if (!necesitan) return f.hay ? `Todos ya tienen. Hay ${f.hay} de reserva` : 'Todos ya tienen';
  if (!f.hay) return `No hay: falta para ${ninos(faltan)}`;
  if (!faltan) return `Hay ${f.hay}: alcanza para ${necesitan === 1 ? 'el niño que necesita' : `los ${ninos(necesitan)} que necesitan`}`;
  return alcanza ? `Hay ${f.hay}: alcanza para ${ninos(alcanza)} y falta para ${faltan}` : `Hay ${f.hay}: no alcanza, falta para ${ninos(faltan)}`;
}

// "Samuel, Bruno y 3 más"
export function textoQuienes(quienes, maximo = 3) {
  if (quienes.length <= maximo) return quienes.join(', ');
  return `${quienes.slice(0, maximo - 1).join(', ')} y ${quienes.length - maximo + 1} más`;
}

// los de un grupo que reciben esa prenda: con polo, pantalon y calzado, los de su talla; lo demas, todos
export function ninosDelGrupo(residentes, grupo, item) {
  const porTalla = prendasConTalla.some(([p]) => p === item?.prenda);
  const suyos = residentes.filter(r => r.casa === grupo);
  return { porTalla, cuantos: (porTalla ? suyos.filter(r => r[item.prenda] && r[item.prenda] === tallaNormal(item.talla)) : suyos).length };
}

// la cantidad es el total que sale: cuanto le toca a cada uno
export function reparto(cantidad, ninos, hay = Infinity) {
  // mas de lo que hay: se avisa en el campo de la cantidad, aqui no se reparte lo que no existe
  if (!cantidad || !ninos || cantidad > hay) return { alcanza: true, texto: '' };
  if (cantidad < ninos) return { alcanza: false, texto: `Con ${cantidad} no alcanza para todos` };
  const cada = Math.floor(cantidad / ninos);
  const sobran = cantidad % ninos;
  return { alcanza: true, texto: `${cada} para cada uno${sobran ? ` y ${sobran === 1 ? 'sobra' : 'sobran'} ${sobran}` : ''}` };
}
