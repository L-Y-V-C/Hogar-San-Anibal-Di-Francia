// aligera un PDF pesado: cada pagina se vuelve una foto y con ellas se arma otro PDF
const ladoMaximo = 1800;

// fotos: [{ jpg: Uint8Array, ancho, alto (de la foto), w, h (de la hoja, en puntos) }] -> Uint8Array
export function armarPdf(fotos) {
  const partes = [];
  const lugares = [];
  let largo = 0;
  const texto = new TextEncoder();
  const poner = x => {
    const bytes = typeof x === 'string' ? texto.encode(x) : x;
    partes.push(bytes);
    largo += bytes.length;
  };
  const objeto = (n, ...contenido) => {
    lugares[n] = largo;
    poner(`${n} 0 obj\n`);
    contenido.forEach(poner);
    poner('\nendobj\n');
  };
  poner('%PDF-1.4\n');
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Count ${fotos.length} /Kids [${fotos.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  fotos.forEach(({ jpg, ancho, alto, w, h }, i) => {
    const n = 3 + i * 3;
    const dibujo = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm /F Do Q`;
    objeto(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /F ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    objeto(n + 1, `<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`);
    objeto(n + 2, `<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`, jpg, '\nendstream');
  });
  const inicio = largo;
  poner(`xref\n0 ${lugares.length}\n0000000000 65535 f \n`);
  for (const l of lugares.slice(1)) poner(`${String(l).padStart(10, '0')} 00000 n \n`);
  poner(`trailer\n<< /Size ${lugares.length} /Root 1 0 R >>\nstartxref\n${inicio}\n%%EOF`);
  const todo = new Uint8Array(largo);
  let van = 0;
  for (const p of partes) {
    todo.set(p, van);
    van += p.length;
  }
  return todo;
}

export async function aligerarPdf(archivo) {
  // pesa bastante: se trae solo cuando hace falta
  const [pdfjs, { default: ayudante }] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = ayudante;
  const carga = pdfjs.getDocument({ data: await archivo.arrayBuffer(), isEvalSupported: false });
  try {
    const pdf = await carga.promise;
    const fotos = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await pdf.getPage(n);
      const hoja = pagina.getViewport({ scale: 1 });
      const vista = pagina.getViewport({ scale: ladoMaximo / Math.max(hoja.width, hoja.height) });
      const lienzo = Object.assign(document.createElement('canvas'), { width: Math.round(vista.width), height: Math.round(vista.height) });
      await pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vista, background: '#fff' }).promise;
      const foto = await new Promise(listo => lienzo.toBlob(listo, 'image/jpeg', 0.75));
      fotos.push({ jpg: new Uint8Array(await foto.arrayBuffer()), ancho: lienzo.width, alto: lienzo.height, w: hoja.width, h: hoja.height });
      pagina.cleanup();
    }
    return new File([armarPdf(fotos)], archivo.name, { type: 'application/pdf' });
  } finally {
    carga.destroy();
  }
}
