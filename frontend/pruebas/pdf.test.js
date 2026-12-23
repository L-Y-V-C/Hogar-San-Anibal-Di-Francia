import test from 'node:test';
import assert from 'node:assert/strict';
import { armarPdf } from '../src/logica/pdf.js';

test('el PDF aligerado tiene cada objeto donde dice su indice', () => {
  const foto = { jpg: new Uint8Array([255, 216, 255, 0, 10, 13]), ancho: 10, alto: 20, w: 595, h: 842 };
  const texto = Buffer.from(armarPdf([foto, foto])).toString('latin1');
  const indice = Number(texto.match(/startxref\n(\d+)/)[1]);
  assert.equal(texto.slice(indice, indice + 4), 'xref');
  const lugares = [...texto.slice(indice).matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]));
  assert.equal(lugares.length, 8);
  lugares.forEach((l, i) => assert.ok(texto.slice(l).startsWith(`${i + 1} 0 obj`)));
  assert.match(texto, /\/Count 2 /);
});
