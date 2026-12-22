// campo para escribir que tambien sugiere: la lista del navegador sale negra y no se puede pintar
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { sinTildes } from '../logica/clinica.js';
import { useLugar } from './lugarLista.js';

export function Sugerido({ id, opciones, inicial = '', onChange, ...resto }) {
  const [texto, setTexto] = useState(inicial);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  // al tocar el campo se ven todas; al escribir, solo las que coinciden
  const [filtrando, setFiltrando] = useState(false);
  const campo = useRef(null);
  const lista = useRef(null);
  const idLista = useId();
  const buscado = sinTildes(texto.trim());
  const visibles = filtrando && buscado ? opciones.filter(o => sinTildes(o).includes(buscado)) : opciones;
  const seVe = abierto && visibles.length > 0 && !(visibles.length === 1 && sinTildes(visibles[0]) === buscado);
  const lugar = useLugar(seVe, campo, lista);

  useEffect(() => {
    lista.current?.children[activo]?.scrollIntoView({ block: 'nearest' });
  }, [activo]);

  function abrir(conFiltro) {
    setFiltrando(conFiltro);
    setActivo(-1);
    setAbierto(true);
  }
  function poner(valor) {
    setTexto(valor);
    onChange?.(valor);
  }
  function elegir(valor) {
    poner(valor);
    setAbierto(false);
    // para que se quite el aviso de error del campo
    requestAnimationFrame(() => campo.current?.dispatchEvent(new Event('input', { bubbles: true })));
  }
  function teclas(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!seVe) return abrir(false);
      setActivo(Math.min(visibles.length - 1, Math.max(0, activo + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && seVe && activo >= 0) {
      e.preventDefault();
      elegir(visibles[activo]);
    } else if (e.key === 'Escape' && seVe) {
      // que no cierre tambien la ventana
      e.preventDefault();
      e.stopPropagation();
      setAbierto(false);
    }
  }

  return (
    <>
      <input {...resto} ref={campo} id={id} name={id} type="text" autoComplete="off" role="combobox" aria-expanded={seVe} aria-controls={seVe ? idLista : undefined}
        aria-activedescendant={seVe && activo >= 0 ? `${idLista}-${activo}` : undefined} value={texto}
        onChange={e => { poner(e.target.value); abrir(true); }} onClick={() => abrir(false)} onKeyDown={teclas} onBlur={() => setAbierto(false)} />
      {seVe && lugar && createPortal(
        <ul ref={lista} id={idLista} role="listbox" className="desplegable-lista" style={lugar} onMouseDown={e => e.preventDefault()}>
          {visibles.map((o, i) => (
            <li key={o} id={`${idLista}-${i}`} role="option" aria-selected={sinTildes(o) === buscado} className={`desplegable-opcion ${i === activo ? 'activa' : ''}`}
              onMouseEnter={() => setActivo(i)} onClick={() => elegir(o)}><span>{o}</span></li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}
