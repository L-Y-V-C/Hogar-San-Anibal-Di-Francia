import axios from 'axios';

// URL base de tu servidor Django
const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor de Solicitud: agrega automáticamente el token Bearer si existe
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// si varias peticiones vencen a la vez, comparten una sola renovacion
let renovando = null;
function renovarToken() {
  renovando ??= axios.post(`${API_URL}auth/refresh/`, { refresh: localStorage.getItem('refresh_token') })
    .then(res => {
      localStorage.setItem('access_token', res.data.access);
      if (res.data.refresh) localStorage.setItem('refresh_token', res.data.refresh);
      return res.data.access;
    })
    .finally(() => { renovando = null; });
  return renovando;
}

// Interceptor de Respuesta: renueva el token automáticamente en errores 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Si el error es 401, no se ha reintentado aún y no proviene de la ruta de login
    if (
      error.response &&
      error.response.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url.includes('auth/login')
    ) {
      originalRequest._retry = true;

      if (localStorage.getItem('refresh_token')) {
        try {
          const access = await renovarToken();
          originalRequest.headers.Authorization = `Bearer ${access}`;
          return api(originalRequest); // Reintentar la petición original con el nuevo token
        } catch (refreshError) {
          // solo se cierra la sesion si el refresh token vencio (no si el servidor esta caido)
          if (refreshError.response?.status === 401) {
            // el login muestra por que se cerro (por ejemplo, un admin desactivo la cuenta)
            avisarAlEntrar(/desactivada/i.test(refreshError.response.data?.error ?? '')
              ? 'Tu cuenta fue desactivada por un administrador.'
              : 'Tu sesión venció. Vuelve a ingresar.');
            logout();
            window.location.reload();
          }
          return Promise.reject(refreshError);
        }
      }
    }
    return Promise.reject(error);
  }
);

// aviso para la pantalla de login despues de recargar (se lee una sola vez)
function avisarAlEntrar(texto) {
  try {
    sessionStorage.setItem('aviso-login', texto);
  } catch {
    // sin almacenamiento no hay aviso
  }
}

export function leerAvisoLogin() {
  try {
    const texto = sessionStorage.getItem('aviso-login') ?? '';
    sessionStorage.removeItem('aviso-login');
    return texto;
  } catch {
    return '';
  }
}

// Función para iniciar sesión
export const login = async (usuario, clave) => {
  const response = await api.post('auth/login/', { usuario, clave });
  if (response.data.access) {
    localStorage.setItem('access_token', response.data.access);
    localStorage.setItem('refresh_token', response.data.refresh);
  }
  return response.data;
};

// Función para cerrar sesión
export const logout = () => {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('usuario_sesion');
};

// datos actuales de quien entro (el rol pudo cambiar desde que inicio sesion)
export const getMiCuentaAPI = async () => {
  const response = await api.get('auth/yo/');
  return response.data;
};

// cambia la contraseña propia (pide la actual)
export const cambiarClaveAPI = async (actual, nueva) => {
  const response = await api.post('auth/clave/', { actual, nueva });
  return response.data;
};

// cambia el usuario propio con el que se entra (pide la contraseña); el nombre no cambia
export const cambiarUsuarioAPI = async (usuario, clave) => {
  const response = await api.post('auth/usuario/', { usuario, clave });
  return response.data;
};

// --- INVENTARIO ---
export const getInventario = async () => {
  const response = await api.get('inventario/');
  return response.data;
};

export const guardarProductoAPI = async (producto) => {
  const response = await api.post('inventario/', producto);
  return response.data;
};

export const actualizarProductoAPI = async (id, producto) => {
  const response = await api.put(`inventario/${id}/`, producto);
  return response.data;
};

export const eliminarProductoAPI = async (id, rev) => {
  const response = await api.delete(`inventario/${id}/`, {
    params: { _rev: rev },
  });
  return response.data;
};

// --- HISTORIAL ---
export const getHistorialAPI = async () => {
  const response = await api.get('historial/');
  return response.data;
};

// el servidor cambia el stock y anota el movimiento juntos, con el dato de ese momento
// peticion: { tipo: 'ingreso'|'salida'|'ajuste'|'baja', producto_id, ... } -> { producto, movimiento }
export const enviarMovimientoAPI = async (peticion) => {
  const response = await api.post('movimientos/', peticion);
  return response.data;
};

// el stock del repetido (origen) pasa al que queda -> { destino, movimiento }
export const unirProductosAPI = async (origenId, destinoId) => {
  const response = await api.post('productos/unir/', { origen_id: origenId, destino_id: destinoId });
  return response.data;
};

// --- DONADORES ---
export const getDonadoresAPI = async () => {
  const response = await api.get('donadores/');
  return response.data;
};

export const guardarDonadorAPI = async (donador) => {
  const response = await api.post('donadores/', donador);
  return response.data;
};

export const getProveedoresAPI = async () => {
  const response = await api.get('proveedores/');
  return response.data;
};

export const guardarProveedorAPI = async (proveedor) => {
  const response = await api.post('proveedores/', proveedor);
  return response.data;
};

export const getCompradoresAPI = async () => {
  const response = await api.get('compradores/');
  return response.data;
};

export const guardarCompradorAPI = async (comprador) => {
  const response = await api.post('compradores/', comprador);
  return response.data;
};

// --- ROPERÍA > TALLAS ---
export const getResidentesAPI = async () => {
  const response = await api.get('residentes/');
  return response.data;
};

export const crearResidenteAPI = async (residente) => {
  const response = await api.post('residentes/', residente);
  return response.data;
};

export const editarResidenteAPI = async (id, residente) => {
  const response = await api.put(`residentes/${encodeURIComponent(id)}/`, residente);
  return response.data;
};

// solo { nombre, apellidos, casa }: las tallas no se tocan
export const corregirResidenteAPI = async (id, datos) => {
  const response = await api.patch(`residentes/${encodeURIComponent(id)}/`, datos);
  return response.data;
};

export const borrarResidenteAPI = async (id, rev) => {
  const response = await api.delete(`residentes/${encodeURIComponent(id)}/`, { params: { _rev: rev } });
  return response.data;
};

// cuantas prendas debe tener cada niño: { polo, pantalon, calzado }
export const getMinimosRoperiaAPI = async () => {
  const response = await api.get('roperia/minimos/');
  return response.data;
};

export const guardarMinimosRoperiaAPI = async (minimos) => {
  const response = await api.put('roperia/minimos/', minimos);
  return response.data;
};

// --- HISTORIAL CLÍNICO ---
export const getFichasAPI = async () => {
  const response = await api.get('clinica/fichas/');
  return response.data;
};

export const guardarFichaAPI = async (residenteId, ficha) => {
  const response = await api.put(`clinica/fichas/${encodeURIComponent(residenteId)}/`, ficha);
  return response.data;
};

export const getCitasAPI = async () => {
  const response = await api.get('clinica/citas/');
  return response.data;
};

// los medicamentos de todos: para el Excel
export const getMedicamentosAPI = async () => {
  const response = await api.get('clinica/medicamentos/');
  return response.data;
};

// consultas, signos, medicamentos y episodios de un niño
export const getNinoClinicoAPI = async (residenteId) => {
  const response = await api.get(`clinica/ninos/${encodeURIComponent(residenteId)}/`);
  return response.data;
};

// quién agregó, cambió o borró algo
export const getCambiosClinicosAPI = async () => {
  const response = await api.get('clinica/cambios/');
  return response.data;
};

// tipo: visita, signos, medicamento, episodio, cita, hoja o referencia; con id cambia el que ya existe. archivos: sus fotos o PDF; recetas: los de la receta
export const guardarRegistroAPI = async (tipo, datos, id = null, archivos = [], recetas = []) => {
  let cuerpo = datos;
  const conArchivos = archivos.length + recetas.length > 0;
  if (conArchivos) {
    cuerpo = new FormData();
    cuerpo.append('datos', JSON.stringify(datos));
    for (const a of archivos) cuerpo.append('archivos', a, a.name ?? 'hoja.jpg');
    for (const a of recetas) cuerpo.append('recetas', a, a.name ?? 'receta.jpg');
  }
  const opciones = conArchivos ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined;
  const response = id ? await api.put(`clinica/registros/${tipo}/${id}/`, cuerpo, opciones) : await api.post(`clinica/registros/${tipo}/`, cuerpo, opciones);
  return response.data;
};

// la foto o el PDF de una hoja, una referencia o una atencion
export const getArchivoAPI = async (tipo, id, pagina) => {
  const response = await api.get(`clinica/archivos/${tipo}/${encodeURIComponent(id)}/${pagina}/`, { responseType: 'blob' });
  return response.data;
};

export const borrarRegistroAPI = async (tipo, id, rev) => {
  const response = await api.delete(`clinica/registros/${tipo}/${id}/`, { params: { _rev: rev } });
  return response.data;
};

// --- USUARIOS ---
export const getUsuariosAPI = async () => {
  const response = await api.get('usuarios/');
  return response.data;
};

export const guardarUsuarioAPI = async (usuarioDoc) => {
  const response = await api.post('usuarios/', usuarioDoc);
  return response.data;
};

export const actualizarUsuarioAPI = async (id, usuarioDoc) => {
  const response = await api.put(`usuarios/${id}/`, usuarioDoc);
  return response.data;
};

export default api;
