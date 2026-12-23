// validacion de los campos que escribe el usuario
// no usa el DOM, asi se puede reusar en React o en el backend
// cada regla devuelve { ok, valor } o { ok: false, error }

// ---------- limpieza ----------

// caracteres invisibles (saltos de linea, tabulaciones, etc.)
const control = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

export function limpiarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFC')
    .replace(control, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- texto ----------

// caracteres permitidos en cada tipo de texto (solo alfabeto latino)
const caracteres = {
  // productos
  producto: /^[\p{Script=Latin}0-9 .,\-/()%+&'°#]+$/u,
  // personas e instituciones
  nombre: /^[\p{Script=Latin}0-9 .,\-&'()]+$/u,
  // solo letras
  letras: /^[\p{Script=Latin} '-]+$/u,
  // notas y actividades
  libre: /^[\p{Script=Latin}0-9 .,;:\-/()%+&'°#¿?¡!]+$/u,
};

const textoCaracteres = {
  producto: 'letras, números, espacios y . , - / ( ) % + & \' ° #',
  nombre: 'letras, números, espacios y . , - & \' ( )',
  letras: 'letras y espacios',
  libre: 'letras, números, espacios y signos comunes',
};

// que: nombre del campo en el mensaje de error
export function texto({ min = 1, max, tipo = 'libre', que = 'este campo', opcional = false }) {
  return entrada => {
    const valor = limpiarTexto(entrada);
    if (!valor) return opcional ? { ok: true, valor: '' } : { ok: false, error: `Escribe ${que}.` };
    if (valor.length < min) return { ok: false, error: `${mayuscula(que)} debe tener al menos ${min} caracteres.` };
    if (valor.length > max) return { ok: false, error: `${mayuscula(que)} puede tener hasta ${max} caracteres.` };
    if (!caracteres[tipo].test(valor)) return { ok: false, error: `${mayuscula(que)} solo puede tener ${textoCaracteres[tipo]}.` };
    if (!/\p{Script=Latin}/u.test(valor) && tipo !== 'libre') return { ok: false, error: `${mayuscula(que)} debe tener al menos una letra.` };
    return { ok: true, valor };
  };
}

// ---------- numeros ----------

// solo digitos y una coma o punto
// varias lineas: guarda los saltos y acepta cualquier signo (ej. "< 5 µg")
export function parrafo({ max, que }) {
  return entrada => {
    const valor = String(entrada ?? '').normalize('NFC').split(/\r?\n/).map(limpiarLinea).join('\n').trim();
    if (valor.length > max) return { ok: false, error: `${mayuscula(que)} puede tener hasta ${max} caracteres.` };
    return { ok: true, valor };
  };
}

const limpiarLinea = l => l.replace(control, ' ').trimEnd();

// uno por linea -> lista sin vacios ni repetidos
export function lista({ max, cuantos, que }) {
  return entrada => {
    const valor = [];
    for (const linea of String(entrada ?? '').split(/\r?\n/).map(limpiarTexto)) {
      if (linea && !valor.some(x => x.toLowerCase() === linea.toLowerCase())) valor.push(linea);
    }
    if (valor.some(x => x.length > max)) return { ok: false, error: `Cada línea puede tener hasta ${max} caracteres.` };
    if (valor.length > cuantos) return { ok: false, error: `Puedes escribir hasta ${cuantos} ${que}.` };
    return { ok: true, valor };
  };
}

const formatoNumero = /^\d+([.,]\d+)?$/;

// minimoExcluido: tiene que ser mayor que min, no igual
export function numero({ min = 0, max, decimales = 0, que = 'la cantidad', minimoExcluido = false, opcional = false }) {
  return entrada => {
    // espacios en medio no se juntan: '12 5' no es 125
    const textoNumero = limpiarTexto(entrada);
    if (!textoNumero) return opcional ? { ok: true, valor: null } : { ok: false, error: `Escribe ${que}.` };
    if (!formatoNumero.test(textoNumero)) {
      return { ok: false, error: `${mayuscula(que)} tiene que ser un número${decimales ? '' : ' entero'}, sin letras ni signos.` };
    }

    const [, parteDecimal = ''] = textoNumero.split(/[.,]/);
    if (parteDecimal.length > decimales) {
      return {
        ok: false,
        error: decimales
          ? `${mayuscula(que)} puede tener hasta ${decimales} ${decimales === 1 ? 'decimal' : 'decimales'}.`
          : `${mayuscula(que)} tiene que ser un número entero.`,
      };
    }

    const valor = Number(textoNumero.replace(',', '.'));
    if (minimoExcluido ? valor <= min : valor < min) {
      return { ok: false, error: `${mayuscula(que)} tiene que ser mayor ${minimoExcluido ? 'que' : 'o igual a'} ${min}.` };
    }
    if (valor > max) return { ok: false, error: `${mayuscula(que)} no puede ser mayor que ${max}.` };
    return { ok: true, valor };
  };
}

// kg y L aceptan decimales, lo demas va entero
const decimalesPorUnidad = { kg: 2, L: 2 };

export function decimalesDe(unidad) {
  return decimalesPorUnidad[unidad] ?? 0;
}

// tope de cualquier cantidad
export const cantidadMaxima = 100000;

// cantidad segun la unidad del producto
export function cantidadDe(unidad, { que = 'la cantidad', puedeSerCero = false } = {}) {
  return numero({ min: 0, max: cantidadMaxima, decimales: decimalesDe(unidad), que, minimoExcluido: !puedeSerCero });
}

// ---------- fechas ----------

// fecha aaaa-mm-dd que exista
export function fechaValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [anio, mes, dia] = iso.split('-').map(Number);
  // con setFullYear: new Date(2, ...) seria 1902 y el año que se esta escribiendo ('0002') no pasaria
  const fecha = new Date(2000, 0, 1);
  fecha.setFullYear(anio, mes - 1, dia);
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
}

function isoDe(fecha) {
  const dos = n => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

// para apagar en el calendario los dias que no se pueden elegir
export function limitesVencimiento() {
  const hoy = new Date();
  return { min: isoDe(hoy), max: isoDe(new Date(hoy.getFullYear() + 10, hoy.getMonth(), hoy.getDate())) };
}

// no puede haber pasado ni ser de mas de 10 años
export function vencimiento(entrada) {
  const valor = limpiarTexto(entrada);
  if (!fechaValida(valor)) return { ok: false, error: 'La fecha de vencimiento no es válida.' };

  const hoy = new Date();
  const limite = new Date(hoy.getFullYear() + 10, hoy.getMonth(), hoy.getDate());
  if (valor < isoDe(hoy)) return { ok: false, error: 'Esa fecha ya pasó: si el producto está vencido, no lo registres.' };
  if (valor > isoDe(limite)) return { ok: false, error: 'La fecha de vencimiento está demasiado lejos. Revísala.' };
  return { ok: true, valor };
}

// '' o una fecha que ya paso
export function nacimiento(entrada) {
  const valor = limpiarTexto(entrada);
  if (!valor) return { ok: true, valor: '' };
  if (!fechaValida(valor) || valor < '1900-01-01') return { ok: false, error: 'La fecha de nacimiento no es válida.' };
  if (valor > isoDe(new Date())) return { ok: false, error: 'La fecha de nacimiento no puede ser futura.' };
  return { ok: true, valor };
}

// de un certificado o carnet: puede estar ya vencido
export function venceDocumento(entrada) {
  const valor = limpiarTexto(entrada);
  if (!valor) return { ok: true, valor: '' };
  if (!fechaValida(valor) || valor < '1900-01-01' || valor > '2100-12-31') return { ok: false, error: 'La fecha de vencimiento no es válida.' };
  return { ok: true, valor };
}

// fecha obligatoria de algo que ya paso (consulta, signos, episodio)
export function fechaPasada(entrada) {
  const valor = limpiarTexto(entrada);
  if (!fechaValida(valor) || valor < '1900-01-01') return { ok: false, error: 'Pon una fecha válida.' };
  if (valor > isoDe(new Date())) return { ok: false, error: 'La fecha no puede ser futura.' };
  return { ok: true, valor };
}

export function fechaCita(entrada) {
  const valor = limpiarTexto(entrada);
  return fechaValida(valor) && valor >= '1900-01-01' && valor <= '2100-12-31' ? { ok: true, valor } : { ok: false, error: 'Pon la fecha de la cita.' };
}

export function hora(entrada) {
  const valor = limpiarTexto(entrada);
  return !valor || /^([01]\d|2[0-3]):[0-5]\d$/.test(valor) ? { ok: true, valor } : { ok: false, error: 'Escribe la hora y elige a. m. o p. m.' };
}

export function dni(entrada) {
  const valor = limpiarTexto(entrada).replace(/\s/g, '');
  return !valor || /^\d{8}$/.test(valor) ? { ok: true, valor } : { ok: false, error: 'El DNI tiene que tener 8 números.' };
}

// una linea con cualquier signo (ej. "1/2 tableta")
export function linea({ max, que, opcional = true }) {
  return entrada => {
    const valor = limpiarTexto(entrada);
    if (!valor && !opcional) return { ok: false, error: `Escribe ${que}.` };
    if (valor.length > max) return { ok: false, error: `${mayuscula(que)} puede tener hasta ${max} caracteres.` };
    return { ok: true, valor };
  };
}

// '' o una fecha valida
export function fechaFiltro(entrada) {
  const valor = limpiarTexto(entrada);
  if (valor === '' || fechaValida(valor)) return { ok: true, valor };
  return { ok: false, error: 'Fecha no válida.' };
}

// ---------- campos especiales ----------

// entre 6 y 15 digitos
export function telefono(entrada) {
  const valor = limpiarTexto(entrada);
  if (!valor) return { ok: false, error: 'Escribe el número de contacto.' };
  if (!/^\+?[\d\s\-()]+$/.test(valor)) return { ok: false, error: 'El número de contacto solo puede tener números, espacios y + - ( ).' };
  const digitos = valor.replace(/\D/g, '').length;
  if (digitos < 6 || digitos > 15) return { ok: false, error: 'El número de contacto debe tener entre 6 y 15 dígitos.' };
  return { ok: true, valor };
}

// codigo de barras: EAN/UPC son solo numeros; code 128 y 39 pueden tener letras
export function codigoBarras(entrada, { opcional = false } = {}) {
  const valor = limpiarTexto(entrada).replace(/\s/g, '');
  if (!valor) return opcional ? { ok: true, valor: '' } : { ok: false, error: 'Escribe o escanea el código.' };
  if (!/^[0-9A-Za-z-]{4,32}$/.test(valor)) return { ok: false, error: 'El código solo puede tener de 4 a 32 números o letras, sin espacios ni signos.' };
  // EAN-13, UPC-A y EAN-8 traen un ultimo numero de control: si no cuadra, se escribio mal
  if (/^(\d{8}|\d{12}|\d{13})$/.test(valor) && !digitoControlValido(valor)) {
    return { ok: false, error: 'Ese código no es válido: revisa que esté bien escrito (sobre todo el último número).' };
  }
  return { ok: true, valor };
}

function digitoControlValido(codigo) {
  const numeros = codigo.split('').map(Number);
  const control = numeros.pop();
  // desde la derecha: el primero pesa 3, el siguiente 1, y asi
  const suma = numeros.reverse().reduce((total, n, i) => total + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10 === control;
}

// lo que se dijo: solo se usa para buscar productos, no se guarda
// los signos raros se cambian por espacios en vez de rechazar todo el texto
export function dictado(entrada) {
  const valor = limpiarTexto(entrada).replace(/[^\p{Script=Latin}0-9 .,;:\-/()%+&'°#¿?¡!]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!valor) return { ok: false, error: 'No hay nada que revisar: graba o escribe lo que se dijo.' };
  if (valor.length > 1000) return { ok: false, error: 'Es demasiado texto de una vez: graba en partes (hasta 1000 caracteres).' };
  return { ok: true, valor };
}

export function nombreUsuario(entrada) {
  const valor = limpiarTexto(entrada).toLowerCase();
  if (!valor) return { ok: false, error: 'Escribe el usuario.' };
  if (!/^[a-z0-9._-]{3,20}$/.test(valor)) {
    return { ok: false, error: 'El usuario debe tener de 3 a 20 caracteres: letras sin tildes, números y . _ -' };
  }
  return { ok: true, valor };
}

// la contraseña no se limpia
export function claveNueva(entrada) {
  const valor = String(entrada ?? '');
  if (valor.length < 8) return { ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
  if (valor.length > 64) return { ok: false, error: 'La contraseña puede tener hasta 64 caracteres.' };
  if (!/\p{L}/u.test(valor) || !/\d/.test(valor)) return { ok: false, error: 'La contraseña debe tener letras y números.' };
  // sin la g para que no guarde la posicion
  if (new RegExp(control.source, 'u').test(valor)) return { ok: false, error: 'La contraseña tiene caracteres no permitidos.' };
  return { ok: true, valor };
}

// al entrar solo se revisa que no este vacia
export function claveLogin(entrada) {
  const valor = String(entrada ?? '');
  if (!valor) return { ok: false, error: 'Escribe tu contraseña.' };
  if (valor.length > 64) return { ok: false, error: 'Usuario o contraseña incorrectos.' };
  return { ok: true, valor };
}

export function telefonoOpcional(entrada) {
  return limpiarTexto(entrada) ? telefono(entrada) : { ok: true, valor: '' };
}

export function ruc(entrada) {
  const valor = limpiarTexto(entrada).replace(/\s/g, '');
  if (!valor) return { ok: true, valor: '' };
  if (!/^\d{11}$/.test(valor)) return { ok: false, error: 'El RUC tiene que tener 11 dígitos.' };
  return { ok: true, valor };
}

function codigoLibre({ max, que, signos = '-' }) {
  const permitidos = new RegExp(`^[0-9A-Za-z${signos.replace(/[-/.]/g, '\\$&')}]+$`);
  return entrada => {
    const valor = limpiarTexto(entrada).replace(/\s/g, '');
    if (!valor) return { ok: true, valor: '' };
    if (valor.length > max) return { ok: false, error: `${mayuscula(que)} puede tener hasta ${max} caracteres.` };
    if (!permitidos.test(valor)) return { ok: false, error: `${mayuscula(que)} solo puede tener letras, números y ${signos.split('').join(' ')}` };
    return { ok: true, valor };
  };
}

export function dinero(que, { opcional = false, puedeSerCero = false } = {}) {
  return numero({ min: 0, max: cantidadMaxima, decimales: 2, que, minimoExcluido: !puedeSerCero, opcional });
}

// tiene que ser una de las opciones
export function opcion(opciones, que = 'una opción') {
  return entrada => (opciones.includes(entrada) ? { ok: true, valor: entrada } : { ok: false, error: `Elige ${que} de la lista.` });
}

// ---------- los campos de la app ----------

export const reglas = {
  nombreProducto: texto({ min: 2, max: 60, tipo: 'producto', que: 'el nombre del producto' }),
  envaseOtro: texto({ min: 2, max: 20, tipo: 'letras', que: 'el nombre del envase' }),
  contenido: numero({ min: 0, max: 10000, decimales: 2, que: 'cuánto trae cada uno', minimoExcluido: true }),
  nombreDonador: texto({ min: 2, max: 60, tipo: 'nombre', que: 'el nombre del donador' }),
  telefono,
  actividadOtra: texto({ min: 3, max: 40, tipo: 'libre', que: 'la actividad' }),
  nino: texto({ min: 2, max: 30, tipo: 'letras', que: 'el nombre del niño o niña' }),
  lugar: texto({ min: 2, max: 60, tipo: 'nombre', que: 'el nombre del lugar' }),
  motivoBaja: texto({ min: 3, max: 60, tipo: 'libre', que: 'por qué ya no sirve' }),
  nota: texto({ max: 120, tipo: 'libre', que: 'el detalle', opcional: true }),
  notaObligatoria: texto({ min: 3, max: 120, tipo: 'libre', que: 'el detalle' }),
  observaciones: texto({ max: 200, tipo: 'libre', que: 'el texto de observaciones', opcional: true }),
  nombreCuenta: texto({ min: 2, max: 40, tipo: 'nombre', que: 'el nombre' }),
  area: texto({ min: 2, max: 40, tipo: 'letras', que: 'el área' }),
  nombreUsuario,
  claveNueva,
  claveLogin,
  vencimiento,
  fechaFiltro,
  codigoBarras: entrada => codigoBarras(entrada),
  codigoBarrasOpcional: entrada => codigoBarras(entrada, { opcional: true }),
  dictado,
  nombreMerch: texto({ min: 2, max: 60, tipo: 'producto', que: 'el nombre' }),
  marca: texto({ min: 2, max: 40, tipo: 'producto', que: 'la marca' }),
  presentacionMerch: texto({ min: 2, max: 40, tipo: 'producto', que: 'la presentación' }),
  variante: texto({ max: 30, tipo: 'producto', que: 'la variante', opcional: true }),
  color: texto({ min: 2, max: 20, tipo: 'letras', que: 'el color' }),
  material: texto({ max: 30, tipo: 'producto', que: 'el material', opcional: true }),
  diseno: texto({ max: 60, tipo: 'libre', que: 'el diseño', opcional: true }),
  descripcion: texto({ max: 200, tipo: 'libre', que: 'la descripción', opcional: true }),
  precio: dinero('el precio de venta'),
  precioDescuento: dinero('el precio con descuento', { opcional: true }),
  descuentoDesde: numero({ min: 2, max: cantidadMaxima, que: 'desde cuántas unidades va el descuento', opcional: true }),
  costoUnitario: dinero('el costo de compra'),
  costoMateriales: dinero('el costo de materiales', { opcional: true, puedeSerCero: true }),
  precioUnitario: dinero('el precio unitario', { puedeSerCero: true }),
  comprobanteNumero: codigoLibre({ max: 20, que: 'el número de comprobante' }),
  loteCodigo: codigoLibre({ max: 20, que: 'el lote', signos: '-./' }),
  taller: texto({ max: 40, tipo: 'nombre', que: 'el taller o grupo', opcional: true }),
  nombreProveedor: texto({ min: 2, max: 60, tipo: 'nombre', que: 'el nombre del proveedor' }),
  nombreComprador: texto({ min: 2, max: 60, tipo: 'nombre', que: 'el nombre del comprador' }),
  telefonoOpcional,
  ruc,
  // Ropería: la talla puede ser solo un numero (40), por eso 'libre'
  talla: texto({ max: 12, tipo: 'libre', que: 'la talla' }),
  tallaOpcional: texto({ max: 12, tipo: 'libre', que: 'la talla', opcional: true }),
  tamano: texto({ max: 20, tipo: 'libre', que: 'la talla o el tamaño', opcional: true }),
  detallePrenda: texto({ max: 40, tipo: 'producto', que: 'el detalle', opcional: true }),
  prendaOtra: texto({ min: 2, max: 40, tipo: 'producto', que: 'qué es' }),
  nombreResidente: texto({ min: 2, max: 60, tipo: 'nombre', que: 'el nombre' }),
  apellidosResidente: texto({ min: 2, max: 60, tipo: 'nombre', que: 'los apellidos' }),
  casa: texto({ min: 2, max: 30, tipo: 'nombre', que: 'la casa' }),
  notaTalla: texto({ max: 100, tipo: 'libre', que: 'la nota', opcional: true }),
  tipoPrenda: texto({ max: 30, tipo: 'producto', que: 'el tipo', opcional: true }),
  // Historial clínico (igual que backend/api/clinica.py)
  nacimiento,
  venceDocumento,
  alergias: lista({ max: 120, cuantos: 30, que: 'alergias' }),
  diagnosticos: lista({ max: 120, cuantos: 30, que: 'diagnósticos' }),
  fechaPasada,
  fechaCita,
  hora,
  dni,
  doctor: linea({ max: 60, que: 'el nombre del doctor', opcional: false }),
  doctorOpcional: linea({ max: 60, que: 'el nombre del doctor' }),
  especialidad: linea({ max: 60, que: 'la especialidad' }),
  motivo: linea({ max: 120, que: 'el motivo', opcional: false }),
  lugarAtencion: linea({ max: 60, que: 'el lugar' }),
  anio: entrada => {
    const valor = limpiarTexto(entrada);
    const hoy = new Date().getFullYear();
    return /^\d{4}$/.test(valor) && valor >= 1900 && valor <= hoy ? { ok: true, valor } : { ok: false, error: 'Elige el año.' };
  },
  motivoOpcional: linea({ max: 120, que: 'el detalle' }),
  hospital: linea({ min: 2, max: 60, que: 'el hospital' }),
  especialidadPedida: linea({ min: 2, max: 60, que: 'la especialidad' }),
  testigo: linea({ max: 60, que: 'quién lo vio' }),
  acompanante: linea({ max: 60, que: 'quién lo llevó' }),
  medicamento: linea({ max: 80, que: 'el nombre del medicamento', opcional: false }),
  dosis: linea({ max: 60, que: 'la dosis' }),
  frecuencia: linea({ max: 60, que: 'la frecuencia' }),
  detalle: linea({ max: 200, que: 'el detalle' }),
  enfermedad: linea({ max: 120, que: 'la enfermedad', opcional: false }),
  desde: linea({ max: 60, que: 'desde cuándo' }),
  fechaVacuna: entrada => (limpiarTexto(entrada) ? fechaPasada(entrada) : { ok: true, valor: '' }),
  textoClinico: parrafo({ max: 2000, que: 'el texto' }),
  numeroDocumento: texto({ max: 30, tipo: 'libre', que: 'el número', opcional: true }),
  marcaOpcional: texto({ max: 40, tipo: 'producto', que: 'la marca', opcional: true }),
};

// maxlength de los inputs
export const largos = {
  nombreProducto: 60,
  envaseOtro: 20,
  numero: 10,
  nombreDonador: 60,
  telefono: 20,
  actividadOtra: 40,
  nino: 30,
  lugar: 60,
  motivoBaja: 60,
  nota: 120,
  observaciones: 200,
  codigoBarras: 32,
  dictado: 1000,
  nombreCuenta: 40,
  area: 40,
  nombreUsuario: 20,
  clave: 64,
  busqueda: 60,
  marca: 40,
  presentacionMerch: 40,
  variante: 30,
  color: 20,
  material: 30,
  diseno: 60,
  descripcion: 200,
  comprobante: 20,
  loteCodigo: 20,
  taller: 40,
  ruc: 11,
  talla: 12,
  tamano: 20,
  detallePrenda: 40,
  nombreResidente: 60,
  apellidosResidente: 60,
  casa: 30,
  notaTalla: 100,
  tipoPrenda: 30,
  numeroDocumento: 30,
  textoClinico: 2000,
  medicamento: 80,
  dosis: 60,
  motivo: 120,
  detalle: 200,
  dni: 8,
};

function mayuscula(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// ---------- revisar un campo al salir de el ----------
// solo los que se entienden por si mismos (id del campo -> su regla). Vacio no se revisa: puede que falte llenarlo
const reglaDeCampo = {
  cantidad: cantidadDe('kg'),
  'donador-nombre': reglas.nombreDonador, 'donador-telefono': reglas.telefono,
  'nuevo-nombre': reglas.nombreDonador, 'nuevo-telefono': reglas.telefonoOpcional, 'nuevo-ruc': reglas.ruc,
  'proveedor-nombre': reglas.nombreProveedor, 'proveedor-telefono': reglas.telefonoOpcional,
  'comprador-nombre': reglas.nombreComprador, 'comprador-telefono': reglas.telefonoOpcional,
  'cuenta-nombre': reglas.nombreCuenta, 'cuenta-usuario': reglas.nombreUsuario, 'mi-usuario': reglas.nombreUsuario, 'clave-nueva': reglas.claveNueva,
  dni: reglas.dni, nacimiento: reglas.nacimiento, 'certificado-vence': reglas.venceDocumento, 'conadis-vence': reglas.venceDocumento,
  vencimiento: reglas.vencimiento,
  'actividad-otra': reglas.actividadOtra, 'para-otro': reglas.nino, 'lugar-otro': reglas.lugar, 'motivo-baja-otro': reglas.motivoBaja, 'envase-otro': reglas.envaseOtro,
  'codigo-barras': reglas.codigoBarrasOpcional, 'lote-codigo': reglas.loteCodigo, 'comprobante-numero': reglas.comprobanteNumero,
  color: reglas.color, taller: reglas.taller,
  precio: reglas.precioUnitario, costo: reglas.costoUnitario, 'costo-materiales': reglas.costoMateriales, 'precio-descuento': reglas.precioDescuento, 'descuento-desde': reglas.descuentoDesde,
};

// el error de lo escrito, o ''
export function revisarCampo(id, valor) {
  const regla = reglaDeCampo[id];
  if (!regla || !String(valor ?? '').trim()) return '';
  const r = regla(valor);
  return r.ok ? '' : r.error;
}
