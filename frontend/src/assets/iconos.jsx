// registrar salida e ingreso
export const IconoSalida = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
);

export const IconoIngreso = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
);

export const IconoBuscar = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.6" stroke="#8b9a95" strokeWidth="1.5"/><path d="M10.6 10.6 14 14" stroke="#8b9a95" strokeWidth="1.5" strokeLinecap="round"/></svg>
);

export const IconoCampana = () => (
  <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M4.5 7.5a4.5 4.5 0 0 1 9 0v3l1.3 2.2H3.2L4.5 10.5v-3Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/><path d="M7.2 14.6a1.9 1.9 0 0 0 3.6 0" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
);

export const IconoAlerta = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 3.2 18 17H2L10 3.2Z" fill="#e07b28"/><path d="M10 8v4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/><circle cx="10" cy="14.4" r=".95" fill="#fff"/></svg>
);

export const IconoObjetivo = () => (
  <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><circle cx="9" cy="9" r="7.1" stroke="#9c5713" strokeWidth="1.5"/><circle cx="9" cy="9" r="3.1" stroke="#9c5713" strokeWidth="1.5"/></svg>
);

export const IconoDonar = () => (
  <svg width="17" height="17" viewBox="0 0 18 18" fill="none"><path d="M3 6.4h9.2M9.6 3.6l2.9 2.8-2.9 2.8" stroke="#1f7355" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M15 11.6H5.8M8.2 8.8 5.3 11.6l2.9 2.8" stroke="#1f7355" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

// iconos de los recuadros de inicio (toman el color del recuadro)
export const IconoAlimentos = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 7.5c-1.6-1.3-5.5-1.6-6.6 2-1 3.4 1.4 9.5 4.3 9.5.9 0 1.4-.5 2.3-.5s1.4.5 2.3.5c2.9 0 5.3-6.1 4.3-9.5-1.1-3.6-5-3.3-6.6-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M12 7.5c0-2 .8-3.3 2.5-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
);

export const IconoSalud = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><rect x="2.6" y="8.2" width="18.8" height="7.6" rx="3.8" transform="rotate(-45 12 12)" stroke="currentColor" strokeWidth="1.6"/><path d="m9.3 9.3 5.4 5.4" stroke="currentColor" strokeWidth="1.6"/></svg>
);

export const IconoClinica = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><rect x="5" y="4.8" width="14" height="16" rx="2.5" stroke="currentColor" strokeWidth="1.6"/><path d="M9 4.8V3.5h6v1.3M12 10v6M9 13h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoAgenda = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><rect x="4" y="5.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8.5 14h2M13.5 14h2M8.5 17h2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
);

// un dibujo por signo vital
const trazosSigno = {
  talla: 'M9 3h6v18H9zM9 7h3M9 11h3M9 15h3',
  peso: 'M5 5h14l1.5 15h-17zM8.5 9.5a5 5 0 0 1 7 0M12 9l1.5-2',
  imc: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 21v-6l-2-5c3-1.500 9-1.500 12 0l-2 5v6',
  temperatura: 'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v8',
  respiratoria: 'M12 4v8M12 12c-1 0-2 1-2 3v3c0 2-6 2-6-1 0-4 2-9 4-9M12 12c1 0 2 1 2 3v3c0 2 6 2 6-1 0-4-2-9-4-9',
  presion: 'M3 12h4l2-6 4 12 2.500-6H21',
  cardiaca: 'M12 20S4 15 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500C20 15 12 20 12 20z',
  saturacion: 'M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11zM9.500 15a2.500 2.500 0 0 0 2.500 2.500',
};
export const IconoSigno = ({ signo }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d={trazosSigno[signo]} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoReloj = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6"/><path d="M12 8v4l2.8 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoCaja = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 8.5 12 4.5l8 4v7l-8 4-8-4v-7Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M4 8.5l8 4 8-4M12 12.5v7" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
);

// iconos del menu (toman el color del boton)
export const IconoInicio = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg>
);

export const IconoHistorial = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><path d="M4.5 4.5v3.8h3.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 8v4.2l2.8 1.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoDonadores = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8.5" r="3.2" stroke="currentColor" strokeWidth="1.7"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.6c1.6.6 2.7 2.1 3 4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

export const IconoMerch = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M5.5 8h13l-1 11.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8L5.5 8Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

export const IconoProveedores = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M3 6.5h10.5v9H3zM13.5 9.5h3.8l2.7 3v3h-6.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/><circle cx="7" cy="17.5" r="1.8" stroke="currentColor" strokeWidth="1.7"/><circle cx="16.5" cy="17.5" r="1.8" stroke="currentColor" strokeWidth="1.7"/></svg>
);

export const IconoCompradores = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8.5" r="3.2" stroke="currentColor" strokeWidth="1.7"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8 1.4 0 2.7.5 3.6 1.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><path d="M15 13.5h4.5l1.5 2.2-1.5 2.3H15z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
);

export const IconoFijar = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" strokeWidth="1.7"/><path d="M9 4.5v15" stroke="currentColor" strokeWidth="1.7"/><path d="m13.5 10 2 2-2 2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoOjo = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.6"/></svg>
);

export const IconoSalir = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><path d="M10 12h10m0 0-3.2-3.2M20 12l-3.2 3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoUsuarios = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 3.5 19 6v5.2c0 4.4-2.9 7.9-7 9.3-4.1-1.4-7-4.9-7-9.3V6l7-2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><circle cx="12" cy="10" r="2.3" stroke="currentColor" strokeWidth="1.6"/><path d="M8.3 16c.7-1.6 2.1-2.5 3.7-2.5s3 .9 3.7 2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
);

export const IconoPerfil = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8.2" r="3.7" stroke="currentColor" strokeWidth="1.7"/><path d="M5 20c.7-3.6 3.5-5.6 7-5.6s6.3 2 7 5.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

export const IconoMas = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"/></svg>
);

export const IconoDescargar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 4v11m0 0-4.2-4.2M12 15l4.2-4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><path d="M4.5 15.5v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
);

export const IconoFiltro = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"/></svg>
);

export const IconoAjustar = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 7h9M18 7h1M5 17h1M10 17h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/><circle cx="16" cy="7" r="2" stroke="currentColor" strokeWidth="1.8"/><circle cx="8" cy="17" r="2" stroke="currentColor" strokeWidth="1.8"/></svg>
);

export const IconoCodigo = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 7V5a1 1 0 0 1 1-1h2M18 4h2a1 1 0 0 1 1 1v2M21 17v2a1 1 0 0 1-1 1h-2M6 20H4a1 1 0 0 1-1-1v-2M7 8v8M10 8v8M13 8v8M15.5 8v8M17.5 8v8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

export const IconoMicrofono = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.7"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
);

export const IconoEditar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

export const IconoBorrar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
);

// Higiene: gota con burbujas
export const IconoHigiene = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M10 4.5c-2.6 3.4-4.5 6-4.5 8.6a4.5 4.5 0 0 0 9 0c0-2.6-1.9-5.2-4.5-8.6Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><circle cx="17.6" cy="6.4" r="1.9" stroke="currentColor" strokeWidth="1.5"/><circle cx="19" cy="11.6" r="1.2" stroke="currentColor" strokeWidth="1.5"/></svg>
);

// Limpieza: rociador
export const IconoLimpieza = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M8 9.5h6.5l1 10.2a1 1 0 0 1-1 1.1H8.5a1 1 0 0 1-1-1.1L8 9.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/><path d="M9.5 9.5V6.8h3.8l2.7-2.3M13.3 6.8h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M19 4.2v.01M20.5 6.5v.01M19 8.8v.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
);

// Ropería: polo
export const IconoRoperia = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M9 4.2 4 6.5l1.8 4.2 2.2-.9V19.8h8v-10l2.2.9L20 6.5l-5-2.3a3 3 0 0 1-6 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
);
