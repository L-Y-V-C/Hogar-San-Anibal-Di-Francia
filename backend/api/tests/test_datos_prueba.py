"""python manage.py datos_prueba: carga los datos de prueba en una base vacia, sin errores."""
import os
from collections import Counter
from datetime import date
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError

from api import categorias
from api.management.commands import datos_prueba as dp

from .base import PruebaAPI


class DatosPruebaTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        # como una base recien preparada: solo el administrador creado con crear_usuario
        self.couch.base('usuario').pop(self.usuario['_id'])

    def cargar(self, *args):
        salida, errores = StringIO(), StringIO()
        call_command('datos_prueba', '--si', *args, stdout=salida, stderr=errores)
        return salida.getvalue(), errores.getvalue()

    def test_carga_todo_sin_errores(self):
        salida, errores = self.cargar()
        self.assertEqual(errores, '')
        self.assertIn('Datos de prueba cargados.', salida)

        productos = self.couch.todos('producto')
        por_categoria = Counter(p['categoria'] for p in productos)
        self.assertEqual(por_categoria, {'alimentos': len(dp.ALIMENTOS), 'salud': len(dp.SALUD), 'higiene': len(dp.HIGIENE),
                                         'limpieza': len(dp.LIMPIEZA), 'roperia': len(dp.ROPERIA), 'merchandising': len(dp.MERCH)})
        # mas de 15 por categoria: se ven las paginas del inventario
        self.assertGreater(len(dp.ALIMENTOS), 15)
        self.assertGreater(len(dp.SALUD), 15)

        self.assertEqual(len(self.couch.todos('donador')), len(dp.DONADORES))
        self.assertEqual(len(self.couch.todos('proveedor')), len(dp.PROVEEDORES))
        self.assertEqual(len(self.couch.todos('comprador')), len(dp.COMPRADORES))
        self.assertEqual(len(self.couch.todos('residente')), len(dp.RESIDENTES))
        self.assertEqual(len(self.couch.todos('ficha')), len(dp.FICHAS))
        self.assertEqual(len(self.couch.todos('visita')), sum(t == 'visita' for _, t, _ in dp.REGISTROS))
        # los niños con sus apellidos; las salidas de Salud son para ellos, con su nombre corto (como en la app)
        residentes = self.couch.todos('residente')
        self.assertTrue(all(r.get('apellidos') for r in residentes))
        cortos = set(categorias.etiquetas_ninos(residentes).values())
        self.assertIn('Samuel de la Cruz', cortos)
        para = {n for *_, movs in dp.SALUD for _, _, d in movs for n in (d.get('para') or [])}
        self.assertTrue(para)
        self.assertEqual(para - cortos, set())
        for p in productos:
            if p['categoria'] in categorias.SUBCATEGORIAS:
                self.assertIn(p.get('subcategoria'), categorias.SUBCATEGORIAS[p['categoria']], p['nombre'])
        self.assertEqual(set(dp.SUBCATEGORIA) - {p['nombre'] for p in productos}, set())
        # las prendas se llaman por su talla (asi Ropería > Tallas las encuentra)
        self.assertIn('Polo talla M', {p['nombre'] for p in productos})

        movs = self.couch.todos('movimiento')
        esperados = (sum(len(m) for *_, m in dp.ALIMENTOS + dp.SALUD + dp.HIGIENE + dp.LIMPIEZA + dp.ROPERIA)
                     + sum(len(m) for _, m in dp.MERCH))
        self.assertEqual(len(movs), esperados)
        self.assertEqual({m['tipo_movimiento'] for m in movs}, {'ingreso', 'salida', 'ajuste'})
        # los hace el equipo de prueba (cada uno en su area), repartidos en varias semanas
        self.assertEqual({m['responsable'] for m in movs}, {nombre for _, nombre, _, _ in dp.EQUIPO})
        # cada usuario de prueba con su area
        areas = {u['usuario']: u.get('area') for u in self.couch.todos('usuario')}
        self.assertEqual({u: areas[u] for u, *_ in dp.EQUIPO}, {u: dp.NOMBRE_AREA[a] for u, _, _, a in dp.EQUIPO})
        salud = {m['responsable'] for m in movs if m['categoria'] == 'Salud' and m['tipo_movimiento'] == 'salida'}
        self.assertLessEqual(salud, {'Ruth', 'Revel'})
        self.assertGreater(len({m['creado'][:10] for m in movs}), 30)

        # el equipo quedo creado y puede entrar con la contraseña que se mostro
        usuarios = {u['usuario']: u for u in self.couch.todos('usuario')}
        self.assertLessEqual({u for u, *_ in dp.EQUIPO}, set(usuarios))
        self.assertEqual(usuarios['rosario']['rol'], 'Administrador')
        clave = salida.split('Contraseña de todos ellos: ')[1].split()[0]
        r = self.client.post('/api/auth/login/', {'usuario': 'cocina', 'clave': clave}, format='json')
        self.assertEqual(r.status_code, 200)
        # cada movimiento queda con el id de su cuenta (asi la pestaña Usuarios los cuenta)
        ids = {u['_id'] for u in usuarios.values()}
        self.assertTrue(all(m['usuario_id'] in ids for m in movs))

    def test_contrasena_elegida(self):
        salida, _ = self.cargar('--clave', 'equipo2026')
        self.assertNotIn('Contraseña de todos ellos', salida)
        r = self.client.post('/api/auth/login/', {'usuario': 'salud', 'clave': 'equipo2026'}, format='json')
        self.assertEqual(r.status_code, 200)
        with self.assertRaises(CommandError):
            call_command('datos_prueba', '--si', '--forzar', '--clave', 'corta', stdout=StringIO(), stderr=StringIO())

    def test_el_stock_cuadra_con_los_movimientos(self):
        self.cargar()
        for p in self.couch.todos('producto'):
            suma = 0
            for m in self.couch.todos('movimiento'):
                if m['producto_id'] != p['_id']:
                    continue
                suma += {'ingreso': m['cantidad'], 'salida': -m['cantidad'], 'ajuste': m.get('diferencia', 0)}[m['tipo_movimiento']]
            self.assertAlmostEqual(p['cantidad'], suma, msg=p['nombre'])
            self.assertGreaterEqual(p['cantidad'], 0, msg=p['nombre'])

    def test_quedan_casos_para_probar_las_alertas(self):
        self.cargar()
        productos = {p['nombre']: p for p in self.couch.todos('producto')}
        hoy = date.today().isoformat()
        # un lote vencido (para "Dar de baja")
        self.assertTrue(any(l['vence'] and l['vence'] < hoy and l['quedan'] > 0 for l in productos['Manzana']['lotes']))
        # bajo el minimo
        bajos = [p['nombre'] for p in productos.values() if p['cantidad'] < (p.get('stock_minimo') or 0)]
        self.assertGreaterEqual(len(bajos), 3, bajos)
        # ventas con comprador, medio de pago y comprobante
        ventas = [m for m in self.couch.todos('movimiento') if m['categoria'] == 'Merchandising' and m['tipo_movimiento'] == 'salida']
        self.assertTrue(all(m['total'] > 0 for m in ventas))
        self.assertTrue(any(m['comprobanteTipo'] == 'factura' for m in ventas))

    def test_no_duplica_y_no_carga_sobre_datos_reales(self):
        self.cargar()
        with self.assertRaises(CommandError):
            self.cargar()
        antes = len(self.couch.todos('movimiento'))
        salida, errores = self.cargar('--forzar')
        self.assertEqual(errores, '')
        self.assertEqual(len(self.couch.todos('movimiento')), antes)
        self.assertIn('ya existe, se salta', salida)

    def test_no_toca_la_cache(self):
        # en Railway corre como root: si dejara archivos en la cache, la app no podria leerlos
        with mock.patch('django.core.cache.cache.add') as add, mock.patch('django.core.cache.cache.set') as poner:
            self.cargar()
        self.assertEqual((add.call_count, poner.call_count), (0, 0))

    def test_nombres_merch_quita_la_presentacion_de_los_viejos(self):
        viejo = {'categoria': 'merchandising', 'tipoMerch': 'paneton', 'subcategoria': None, 'nombreBase': 'Panetón Clásico',
                 'marca': "D'Onofrio", 'presentacion': 'caja 900 g', 'unidad': 'unidades', 'cantidad': 5, 'lotes': [], 'unidos': []}
        uno = self.couch.poner('producto', {**viejo, 'nombre': "Panetón Clásico D'Onofrio caja 900 g"})
        # dos tamaños del mismo: se quedan con su presentacion
        self.couch.poner('producto', {**viejo, 'nombreBase': 'Panetón', 'marca': 'Todinno', 'nombre': 'Panetón Todinno caja 900 g'})
        self.couch.poner('producto', {**viejo, 'nombreBase': 'Panetón', 'marca': 'Todinno', 'presentacion': 'bolsa 500 g', 'nombre': 'Panetón Todinno bolsa 500 g'})

        salida = StringIO()
        call_command('nombres_merch', stdout=salida)
        self.assertIn('1 por cambiar', salida.getvalue())
        self.assertEqual(self.couch.leer('producto', uno['_id'])['nombre'], "Panetón Clásico D'Onofrio caja 900 g")

        call_command('nombres_merch', '--si', stdout=StringIO())
        doc = self.couch.leer('producto', uno['_id'])
        self.assertEqual((doc['nombre'], doc['unidos']), ("Panetón Clásico D'Onofrio", ["Panetón Clásico D'Onofrio caja 900 g"]))
        self.assertEqual(sorted(p['nombre'] for p in self.couch.todos('producto') if 'Todinno' in p['nombre']),
                         ['Panetón Todinno bolsa 500 g', 'Panetón Todinno caja 900 g'])
        # otra vez: ya no hay nada
        salida = StringIO()
        call_command('nombres_merch', '--si', stdout=salida)
        self.assertIn('No hay nombres que acortar', salida.getvalue())

    def test_pide_un_administrador(self):
        for c in self.couch.todos('usuario'):
            self.couch.base('usuario').pop(c['_id'])
        with self.assertRaises(CommandError):
            self.cargar()

    # ---------- --reiniciar: para que todo el equipo tenga la misma base en su PC ----------
    # contraseñas inventadas para la prueba (las de verdad van en el backend/.env de cada uno, no en git)
    CLAVES = {'CLAVES_EQUIPO': 'neymi:prueba0001,luigi:prueba0002'}

    def test_reiniciar_no_funciona_fuera_de_la_pc(self):
        # en Railway DEBUG es False: no se borra nada
        producto = self.couch.poner('producto', {'nombre': 'Dato real', 'categoria': 'alimentos'})
        with mock.patch.dict(os.environ, self.CLAVES), self.assertRaises(CommandError):
            self.cargar('--reiniciar')
        self.assertIsNotNone(self.couch.leer('producto', producto['_id']))

    def test_reiniciar_sin_contrasenas_no_borra_nada(self):
        producto = self.couch.poner('producto', {'nombre': 'Algo mio', 'categoria': 'alimentos'})
        sin_claves = {k: v for k, v in os.environ.items() if k != 'CLAVES_EQUIPO'}
        with self.settings(DEBUG=True), mock.patch.dict(os.environ, sin_claves, clear=True):
            with self.assertRaisesMessage(CommandError, 'Faltan las contraseñas'):
                self.cargar('--reiniciar')
        self.assertIsNotNone(self.couch.leer('producto', producto['_id']))

    def test_reiniciar_deja_la_misma_base_para_todos(self):
        # una base local con datos propios: se borran
        self.couch.poner('producto', {'nombre': 'Algo mio', 'categoria': 'alimentos'})
        self.couch.poner('usuario', {'usuario': 'viejo', 'rol': 'Administrador', 'activo': True})
        self.couch.base('producto')['_design/indices'] = {'_id': '_design/indices', '_rev': '1-a', 'views': {}}

        with self.settings(DEBUG=True), mock.patch.dict(os.environ, self.CLAVES):
            salida, errores = self.cargar('--reiniciar')
        self.assertEqual(errores, '')
        self.assertIn('Datos de prueba cargados.', salida)
        # las contraseñas no se muestran en la consola
        self.assertNotIn('prueba0001', salida)

        nombres = {p.get('nombre') for p in self.couch.todos('producto')}
        self.assertNotIn('Algo mio', nombres)
        self.assertIn('_design/indices', self.couch.base('producto'))  # los indices se quedan
        usuarios = {u['usuario']: u for u in self.couch.todos('usuario')}
        # solo las cuentas del equipo: sin los usuarios de prueba
        self.assertEqual(set(usuarios), {u for u, *_ in dp.CUENTAS_LOCALES})
        self.assertTrue(usuarios['neymi']['principal'])
        self.assertTrue(all(u.get('area') for u in usuarios.values()))
        self.assertEqual(sum(1 for u in usuarios.values() if u.get('principal')), 1)

        # cada uno entra con la contraseña de CLAVES_EQUIPO
        for par in self.CLAVES['CLAVES_EQUIPO'].split(','):
            usuario, clave = par.split(':')
            r = self.client.post('/api/auth/login/', {'usuario': usuario, 'clave': clave}, format='json')
            self.assertEqual(r.status_code, 200, usuario)
        # los movimientos los registra el equipo, cada uno con su cuenta
        movs = self.couch.todos('movimiento')
        self.assertEqual({m['responsable'] for m in movs}, {'Neymi', 'Luigi'})
        self.assertTrue(all(m['usuario_id'] in {u['_id'] for u in usuarios.values()} for m in movs))
