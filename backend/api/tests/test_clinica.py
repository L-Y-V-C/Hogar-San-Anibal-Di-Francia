"""Historial clínico: la ficha de cada niño."""
import json
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile

from api import clinica, couchdb_service
from api.movimientos import _hoy

from .base import PruebaAPI


class FichaTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.nino = self.couch.poner('residente', {
            '_id': 'residente:angelitos:mateo-quispe', 'nombre': 'Mateo', 'apellidos': 'Quispe', 'casa': 'Angelitos', 'polo': 'S',
        })
        self.ruta = f"/api/clinica/fichas/{self.nino['_id']}/"
        self.entrar_como(self.admin)

    def guardar(self, **datos):
        return self.client.put(self.ruta, datos, format='json')

    def test_crea_y_lista(self):
        r = self.guardar(nacimiento='2012-05-10', sangre='O+', alergias=['Penicilina', ' penicilina ', ''], enfermedades=[{'nombre': 'epilepsia', 'tipo': 'Neurológica', 'cuidados': 'no dejarlo solo\nen el baño'}, {'nombre': ''}],
                         notas='Operado en 2020\nTerapia', conadis={'numero': '123', 'vence': '2027-01-31'})
        self.assertEqual(r.status_code, 200, r.data)
        ficha = self.client.get('/api/clinica/fichas/').data[0]
        self.assertEqual(ficha['residente_id'], self.nino['_id'])
        self.assertEqual((ficha['alergias'], ficha['sangre'], len(ficha['enfermedades'])), (['Penicilina'], 'O+', 1))
        epilepsia = {c: v for c, v in ficha['enfermedades'][0].items() if v}
        self.assertEqual(epilepsia, {'nombre': 'Epilepsia', 'tipo': 'Neurológica', 'cuidados': 'No dejarlo solo\nen el baño'})
        self.assertEqual(ficha['notas'], 'Operado en 2020\nTerapia')
        self.assertEqual(ficha['conadis'], {'numero': '123', 'vence': '2027-01-31'})
        self.assertEqual(ficha['actualizadoPor'], 'Dirección')
        self.assertEqual(ficha['_rev'], r.data['_rev'])

    def test_no_toca_al_residente(self):
        self.guardar(alergias=['Penicilina'])
        self.assertEqual(self.couch.leer('residente', self.nino['_id']), self.nino)

    def test_solo_administradores(self):
        self.guardar(alergias=['Penicilina'])
        self.entrar_como(self.usuario)
        self.assertEqual(self.client.get('/api/clinica/fichas/').status_code, 403)
        self.assertEqual(self.guardar().status_code, 403)
        # la lista de Tallas no trae nada médico
        self.assertNotIn('Penicilina', str(self.client.get('/api/residentes/').data))
        self.salir()
        self.assertEqual(self.client.get('/api/clinica/fichas/').status_code, 401)
        self.assertEqual(self.guardar().status_code, 401)

    def test_areas_que_ven_el_historial(self):
        for n, (area, ve) in enumerate((('Dirección', True), ('Asistencia social', True), ('Medicina', True), ('Cocina', False), ('', False))):
            cuenta = self.crear_usuario(f'cuenta{n}', 'Usuario', area=area)
            self.entrar_como(cuenta)
            for ruta in ('fichas', 'citas', 'medicamentos', 'cambios', f"ninos/{self.nino['_id']}"):
                self.assertEqual(self.client.get(f'/api/clinica/{ruta}/').status_code, 200 if ve else 403, (area, ruta))
            r = self.client.post('/api/clinica/registros/signos/', {'residente_id': self.nino['_id'], 'fecha': _hoy().isoformat(), 'signos': {'peso': 30}}, format='json')
            self.assertEqual(r.status_code, 201 if ve else 403, area)
            # las cuentas siguen siendo solo del administrador: nadie se pone su propia area
            self.assertEqual(self.client.put(f"/api/usuarios/{cuenta['_id']}/", {'area': 'Medicina'}, format='json').status_code, 403)

    def test_al_cambiar_de_area_pierde_el_acceso(self):
        cuenta = self.crear_usuario('ana', 'Usuario', area='Medicina')
        self.entrar_como(cuenta)
        self.assertEqual(self.client.get('/api/clinica/fichas/').status_code, 200)
        self.entrar_como(self.admin)
        self.assertEqual(self.client.put(f"/api/usuarios/{cuenta['_id']}/", {'area': 'Cocina'}, format='json').status_code, 200)
        self.entrar_como(cuenta)
        self.assertEqual(self.client.get('/api/clinica/fichas/').status_code, 403)

    def test_no_pisa_el_cambio_de_otra_persona(self):
        rev = self.guardar(notas='Uno').data['_rev']
        self.assertEqual(self.guardar(_rev=rev, notas='Dos').status_code, 200)
        self.assertEqual(self.guardar(_rev=rev, notas='Tres').status_code, 409)
        # creada a la vez por dos personas
        self.assertEqual(self.guardar(notas='Cuatro').status_code, 409)
        self.assertEqual(self.couch.todos('ficha')[0]['notas'], 'Dos')

    def test_datos_no_validos(self):
        manana = (_hoy() + timedelta(days=1)).isoformat()
        for datos in ({'nacimiento': manana}, {'nacimiento': '2012-02-30'}, {'nacimiento': '0012-02-03'}, {'sangre': 'Z'}, {'sangre': ['O+']},
                      {'alergias': 'Penicilina'}, {'alergias': [1]}, {'alergias': ['x' * 121]}, {'alergias': [str(n) for n in range(31)]},
                      {'alergias': ['Penicilina'], 'sinAlergias': True}, {'conadis': 'si'}, {'certificado': {'vence': 'pronto'}},
                      {'notas': 'x' * 2001}, {'dni': '123'}, {'sexo': 'X'}, {'enfermedades': {}}, {'enfermedades': [{'otra': 'x'}]},
                      {'enfermedades': [{'nombre': 'x' * 201}]}, {'enfermedades': [{'detalle': 'sin nombre'}]}, {'enfermedades': [{'nombre': 'Asma', 'tipo': 'Rara'}]},
                      {'enfermedades': [{'nombre': 'Asma', 'estado': 'Bien'}]}, {'enfermedades': [{'nombre': 'Asma', 'cuidados': 'x' * 2001}]}, {'vacunas': [{'nombre': 'BCG', 'fecha': manana}]},
                      {'vacunas': [{'nombre': 'BCG', 'fecha': 'ayer'}]}, {'familiares': [{'nombre': 'Asma'}]}, {'familiares': [{'quien': 'Madre'}]}, {'otrasAlergias': ['Maní'], 'sinAlergias': True}):
            self.assertEqual(self.guardar(**datos).status_code, 400, datos)
        self.assertEqual(self.client.put(self.ruta, [1], format='json').status_code, 400)
        self.assertEqual(self.couch.todos('ficha'), [])

    def test_nino_que_no_existe(self):
        self.assertEqual(self.client.put('/api/clinica/fichas/residente:nadie/', {}, format='json').status_code, 404)

    def test_base_sin_preparar(self):
        self.couch.bases.pop('casa_clinica')
        self.assertEqual(self.client.get('/api/clinica/fichas/').data, [])
        self.assertEqual(self.guardar().status_code, 503)

    # ---------- quitar de Tallas ----------
    def quitar(self):
        return self.client.delete(f"/api/residentes/{self.nino['_id']}/?_rev={self.nino['_rev']}")

    def test_con_historial_no_se_puede_quitar(self):
        self.guardar()
        r = self.quitar()
        self.assertEqual(r.status_code, 409)
        self.assertIn('historial clínico', r.data['error'])
        self.assertIsNotNone(self.couch.leer('residente', self.nino['_id']))

    def test_sin_historial_se_quita_como_antes(self):
        self.assertEqual(self.quitar().status_code, 200)

    def test_si_no_se_sabe_no_se_quita(self):
        self.couch.fallas[('POST', 'casa_clinica')] = 500
        self.assertEqual(self.quitar().status_code, 503)
        self.assertIsNotNone(self.couch.leer('residente', self.nino['_id']))

    def test_mismo_id_que_la_ficha(self):
        self.guardar()
        self.assertEqual(self.couch.todos('ficha')[0]['_id'], clinica.ficha_id(self.nino['_id']))


class RegistrosTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.nino = self.couch.poner('residente', {'_id': 'residente:angelitos:mateo-quispe', 'nombre': 'Mateo', 'apellidos': 'Quispe', 'casa': 'Angelitos'})
        self.hoy = _hoy().isoformat()
        self.entrar_como(self.admin)

    def crear(self, tipo, **datos):
        return self.client.post(f'/api/clinica/registros/{tipo}/', {'residente_id': self.nino['_id'], 'fecha': self.hoy, **datos}, format='json')

    def visita(self, **datos):
        return self.crear('visita', **{'doctor': 'Dra. Salas', 'motivo': 'Control', **datos})

    def cambiar(self, doc, tipo, **datos):
        return self.client.put(f"/api/clinica/registros/{tipo}/{doc['_id']}/", {**doc, **datos}, format='json')

    def test_consulta_completa(self):
        cita = self.crear('cita', motivo='Control').data
        receta = {'nombre': 'Clonazepam', 'dosis': '1 mg', 'frecuencia': 'Noche'}
        r = self.visita(signos={'peso': 35.55, 'sistolica': 100, 'diastolica': 60}, medicamentos=[receta], activar=True, cita_id=cita['_id'],
                        proxima={'fecha': '2099-01-10', 'hora': '09:00', 'motivo': 'Control'})
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['faltan'], [])
        todo = self.client.get(f"/api/clinica/ninos/{self.nino['_id']}/").data
        self.assertEqual(todo['visita'][0]['creadoPor'], 'Dirección')
        self.assertEqual(todo['medicamento'][0]['desde'], self.hoy)
        self.assertEqual({c['fecha']: c['estado'] for c in self.client.get('/api/clinica/citas/').data}, {self.hoy: 'atendida', '2099-01-10': 'pendiente'})

    def test_recetar_lo_que_ya_toma_cambia_la_dosis(self):
        for dosis in ('1 mg', '2 mg', '2 mg'):
            self.visita(medicamentos=[{'nombre': 'clonazepam', 'dosis': dosis}], activar=True)
        meds = self.couch.todos('medicamento')
        self.assertEqual(len(meds), 1)
        self.assertEqual(meds[0]['dosis'], '2 mg')
        self.assertEqual([(c['dosis'], c['quien'], c['doctor']) for c in meds[0]['cambios']], [('1 mg', 'Dirección', 'Dra. Salas')])

    def test_recetar_sin_dosis_no_borra_la_que_tenia(self):
        self.visita(medicamentos=[{'nombre': 'Clonazepam', 'dosis': '1 mg', 'frecuencia': 'Noche'}], activar=True)
        self.visita(medicamentos=[{'nombre': 'Clonazepam'}], activar=True)
        m = self.couch.todos('medicamento')[0]
        self.assertEqual((m['dosis'], m['frecuencia'], m['cambios']), ('1 mg', 'Noche', []))

    def test_sin_activar_solo_queda_en_la_consulta(self):
        self.visita(medicamentos=[{'nombre': 'Ibuprofeno'}])
        self.assertEqual(self.couch.todos('medicamento'), [])

    def test_cambiar_y_suspender_un_medicamento(self):
        m = self.crear('medicamento', nombre='Clonazepam', dosis='1 mg', desde=self.hoy).data
        # corregir lo mal escrito no es un cambio de dosis
        m = self.cambiar(m, 'medicamento', dosis='1.5 mg').data
        self.assertEqual(m['cambios'], [])
        cambio = {'fecha': self.hoy, 'doctor': 'Dra. Salas', 'motivo': 'Seguía con convulsiones'}
        for malo in ({'dosis': '1.5 mg'}, {'cambio': {**cambio, 'fecha': '2020-01-01'}}, {'cambio': 'hoy'}):
            self.assertEqual(self.cambiar(m, 'medicamento', **{'dosis': '2 mg', 'cambio': cambio, **malo}).status_code, 400)
        m = self.cambiar(m, 'medicamento', dosis='2 mg', cambio=cambio, cambios=[]).data
        self.assertEqual(m['cambios'], [{**cambio, 'quien': 'Dirección', 'dosis': '1.5 mg', 'frecuencia': ''}])
        anotado = self.client.get('/api/clinica/cambios/').data[0]
        self.assertEqual((anotado['que'], anotado['dia']), ('Dosis de Clonazepam', self.hoy))
        r = self.cambiar(m, 'medicamento', hasta=self.hoy)
        self.assertEqual((r.status_code, r.data['hasta'], len(r.data['cambios'])), (200, self.hoy, 1))
        self.assertEqual(self.cambiar(r.data, 'medicamento', dosis='3 mg', cambio=cambio).status_code, 400)  # ya no lo toma

    def test_medicamentos_de_todos_solo_administradores(self):
        self.crear('medicamento', nombre='Clonazepam', desde=self.hoy)
        self.assertEqual([m['nombre'] for m in self.client.get('/api/clinica/medicamentos/').data], ['Clonazepam'])
        self.entrar_como(self.usuario)
        self.assertEqual(self.client.get('/api/clinica/medicamentos/').status_code, 403)

    def test_no_pisa_y_borra(self):
        v = self.visita().data
        self.assertEqual(self.cambiar(v, 'visita', motivo='Otro').status_code, 200)
        self.assertEqual(self.cambiar(v, 'visita', motivo='Tarde').status_code, 409)
        ruta = f"/api/clinica/registros/visita/{v['_id']}/"
        self.assertEqual(self.client.delete(f"{ruta}?_rev={v['_rev']}").status_code, 409)
        self.assertEqual(self.client.delete(f"{ruta}?_rev={self.couch.leer('visita', v['_id'])['_rev']}").status_code, 200)
        # un registro no se cambia como si fuera de otro tipo
        e = self.crear('episodio', clase='Espasmo', testigo='Hna. Rosa').data
        self.assertEqual(self.couch.leer('episodio', e['_id'])['testigo'], 'Hna. Rosa')
        self.assertEqual(self.cambiar(e, 'cita', motivo='x', clase='Consulta').status_code, 404)

    def test_datos_no_validos(self):
        for tipo, datos in (('visita', {'doctor': ''}), ('visita', {'fecha': '2099-01-01'}), ('visita', {'signos': {'temperatura': 80}}),
                            ('visita', {'signos': {'sistolica': 120}}), ('visita', {'medicamentos': [{}]}), ('visita', {'medicamentos': ['x']}),
                            ('visita', {'proxima': {'fecha': ''}}), ('signos', {}), ('signos', {'signos': {'sistolica': 60, 'diastolica': 90}}),
                            ('episodio', {'clase': 'Nada'}), ('episodio', {'clase': 'Espasmo', 'hora': '25:00'}), ('cita', {}),
                            ('medicamento', {'nombre': 'A', 'desde': self.hoy, 'hasta': '2000-01-01'}), ('usuario', {}), ('ficha', {})):
            r = self.visita(**datos) if tipo == 'visita' else self.crear(tipo, **datos)
            self.assertEqual(r.status_code, 400, (tipo, datos, r.data))
        self.assertEqual(self.couch.base('visita'), {})
        self.assertEqual(self.crear('cita', motivo='x', residente_id='nadie').status_code, 404)

    def test_solo_administradores(self):
        v = self.visita().data
        self.entrar_como(self.usuario)
        self.assertEqual(self.visita().status_code, 403)
        self.assertEqual(self.cambiar(v, 'visita').status_code, 403)
        self.assertEqual(self.client.delete(f"/api/clinica/registros/visita/{v['_id']}/?_rev={v['_rev']}").status_code, 403)
        self.assertEqual(self.client.get(f"/api/clinica/ninos/{self.nino['_id']}/").status_code, 403)
        self.assertEqual(self.client.get('/api/clinica/citas/').status_code, 403)

    def test_con_registros_no_se_quita_de_tallas(self):
        self.crear('cita', motivo='Control')
        self.assertEqual(self.client.delete(f"/api/residentes/{self.nino['_id']}/?_rev={self.nino['_rev']}").status_code, 409)

    def test_queda_anotado_quien_cambio_que(self):
        ruta = '/api/clinica/cambios/'
        med = self.crear('medicamento', nombre='Clonazepam', dosis='1 mg', desde=self.hoy).data
        med = self.cambiar(med, 'medicamento', dosis='2 mg').data
        self.cambiar(med, 'medicamento')  # sin cambios no se anota
        rev = self.couch.leer('medicamento', med['_id'])['_rev']
        self.assertEqual(self.client.delete(f"/api/clinica/registros/medicamento/{med['_id']}/?_rev={rev}").status_code, 200)
        cambios = self.client.get(ruta).data
        self.assertEqual([(c['quien'], c['accion'], c['que']) for c in cambios],
                         [('Dirección', a, 'Medicamento: Clonazepam') for a in ('borró', 'cambió', 'agregó')])
        self.assertEqual(cambios[1]['cambios'], [{'campo': 'Dosis', 'antes': '1 mg', 'ahora': '2 mg'}])
        # lo anotado no cuenta como historial
        self.assertIs(clinica.tiene_historial(self.nino['_id']), False)

        ficha = f"/api/clinica/fichas/{self.nino['_id']}/"
        rev = self.client.put(ficha, {'dni': '70000001'}, format='json').data['_rev']
        self.client.put(ficha, {'dni': '70000002', '_rev': rev, 'vacunas': [{'nombre': 'BCG'}]}, format='json')
        ultimos = {c['que']: (c['accion'], c['cambios']) for c in self.client.get(ruta).data[:2]}
        self.assertEqual(ultimos, {'Ficha': ('cambió', [{'campo': 'DNI', 'antes': '70000001', 'ahora': '70000002'}]), 'Vacuna: BCG': ('agregó', [])})
        self.entrar_como(self.usuario)
        self.assertEqual(self.client.get(ruta).status_code, 403)

    def test_las_listas_se_anotan_fila_por_fila(self):
        ficha, rev = f"/api/clinica/fichas/{self.nino['_id']}/", None

        def guardar(*enfermedades, **resto):
            nonlocal rev
            antes = {c['_id'] for c in self.client.get('/api/clinica/cambios/').data}
            r = self.client.put(ficha, {'enfermedades': enfermedades, **resto, **({'_rev': rev} if rev else {})}, format='json')
            self.assertEqual(r.status_code, 200, r.data)
            rev = r.data['_rev']
            return sorted((c['accion'], c['que'], c['cambios']) for c in self.client.get('/api/clinica/cambios/').data if c['_id'] not in antes)

        asma, manchas = {'nombre': 'Asma', 'estado': 'Controlada'}, {'nombre': 'Manchas en la piel'}
        self.assertEqual(guardar(asma, manchas), [('agregó', 'Enfermedades: Asma, Manchas en la piel', [])])
        # solo cambió el orden: no se anota
        self.assertEqual(guardar(manchas, asma), [])
        self.assertEqual(guardar(asma), [('borró', 'Enfermedad: Manchas en la piel', [])])
        self.assertEqual(guardar({**asma, 'estado': 'Ya se curó'}), [('cambió', 'Enfermedad: Asma', [{'campo': 'Cómo está', 'antes': 'Controlada', 'ahora': 'Ya se curó'}])])
        self.assertEqual(guardar({'nombre': 'Bronquitis', 'estado': 'Ya se curó'}), [('cambió', 'Enfermedad: Bronquitis', [{'campo': 'Nombre', 'antes': 'Asma', 'ahora': 'Bronquitis'}])])
        # dos dosis de la misma vacuna: se borra solo una
        dosis = [{'nombre': 'Hepatitis B', 'dosis': d} for d in ('1.ª dosis', '2.ª dosis')]
        guardar(vacunas=dosis)
        self.assertEqual(guardar(vacunas=dosis[:1]), [('borró', 'Vacuna: Hepatitis B', [])])

    def test_solo_se_sabe_el_anio(self):
        r = self.visita(clases=['Operación'], motivo='cadera', fecha='2021-07-15', hora='10:00', salida='2021-07-20', soloAnio=True)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([r.data[c] for c in ('fecha', 'hora', 'salida', 'soloAnio', 'motivo')], ['2021-01-01', '', '', True, 'Cadera'])
        self.assertEqual(self.client.get('/api/clinica/cambios/').data[0]['dia'], '')

    def test_varios_familiares_y_vacunas(self):
        familia = [{'quien': 'Madre, Padre', 'nombre': 'soplo'}, {'quien': 'Padre', 'nombre': 'Alcohol', 'detalle': 'desde joven'}]
        r = self.client.put(f"/api/clinica/fichas/{self.nino['_id']}/", {
            'familiares': familia, 'vacunas': [{'nombre': 'Hepatitis B', 'dosis': '1.ª', 'fecha': '2014-09-16'}, {'nombre': 'Hepatitis B', 'dosis': '2.ª'}],
            'conadis': {'numero': 'cn-1'}}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['familiares'], [{'nombre': 'Soplo', 'quien': 'Madre, Padre', 'detalle': ''}, {'nombre': 'Alcohol', 'quien': 'Padre', 'detalle': 'Desde joven'}])
        self.assertEqual([v['fecha'] for v in r.data['vacunas']], ['2014-09-16', ''])
        self.assertEqual(r.data['conadis']['numero'], 'CN-1')

    def test_una_emergencia_puede_terminar_en_operacion_y_hospitalizacion(self):
        r = self.visita(clases=['Hospitalización', 'Emergencia', 'Operación'], doctor='', motivo='Apendicitis', lugar='Hospital del Niño', acompanante='Hna. Rosa', salida=self.hoy)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([r.data[c] for c in ('clases', 'lugar', 'acompanante', 'salida')], [['Emergencia', 'Operación', 'Hospitalización'], 'Hospital del Niño', 'Hna. Rosa', self.hoy])
        self.assertEqual(self.client.get('/api/clinica/cambios/').data[0]['que'], 'Emergencia, Operación, Hospitalización: Apendicitis')
        self.assertEqual(self.visita().data['clases'], ['Consulta'])
        self.assertEqual(self.crear('cita', clase='Operación', motivo='Cadera').data['clase'], 'Operación')
        for mal in ({'clases': ['Otra']}, {'clases': 'Consulta'}, {'clases': ['Consulta', 'Operación']}, {'doctor': ''},
                    {'clases': ['Hospitalización'], 'salida': '2000-01-01'}, {'clases': ['Hospitalización'], 'salida': '2099-01-01'}):
            self.assertEqual(self.visita(**mal).status_code, 400, mal)

    def test_despues_se_queda_internado(self):
        v = self.visita(clases=['Emergencia'], motivo='Fiebre').data
        self.assertEqual(self.cambiar(v, 'visita', clases=['Emergencia', 'Hospitalización']).status_code, 200)
        self.assertEqual(self.client.get('/api/clinica/cambios/').data[0]['cambios'], [{'campo': 'Qué fue', 'antes': 'Emergencia', 'ahora': 'Emergencia, Hospitalización'}])


JPG = b'\xff\xd8\xff\xe0' + b'foto' * 50


class HojasTests(PruebaAPI):
    def setUp(self):
        super().setUp()
        self.nino = self.couch.poner('residente', {'_id': 'residente:angelitos:mateo-quispe', 'nombre': 'Mateo', 'apellidos': 'Quispe', 'casa': 'Angelitos'})
        self.entrar_como(self.admin)

    def subir(self, contenido=JPG, **datos):
        archivo = {} if contenido is None else {'archivos': [SimpleUploadedFile('hoja.jpg', c, 'image/jpeg') for c in (contenido if isinstance(contenido, list) else [contenido])]}
        return self.client.post('/api/clinica/registros/hoja/', {'residente_id': self.nino['_id'], 'clase': 'Análisis', 'anio': '2019', **archivo, **datos}, format='multipart')

    def editar(self, doc, **datos):
        return self.client.put(f"/api/clinica/registros/hoja/{doc['_id']}/", {'_rev': doc['_rev'], 'clase': 'Análisis', 'anio': '2019', **datos}, format='multipart')

    def ver(self, doc, n=0):
        pagina = (doc.get('paginas') or [{'id': 'archivo'}])[n]['id']
        return self.client.get(f"/api/clinica/archivos/{doc.get('tipo', 'hoja')}/{doc['_id']}/{pagina}/")

    def test_se_guarda_y_se_ve_igual(self):
        r = self.subir(detalle='Sangre')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['clase'], r.data['anio'], r.data['detalle'], r.data['paginas'][0]['tipo']), ('Análisis', '2019', 'Sangre', 'image/jpeg'))
        foto = self.ver(r.data)
        self.assertEqual((foto.status_code, foto['Content-Type'], foto.content), (200, 'image/jpeg', JPG))
        self.assertEqual(foto['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(len(self.client.get(f"/api/clinica/ninos/{self.nino['_id']}/").data['hoja']), 1)
        self.assertEqual(self.couch.todos('cambio_clinico')[0]['que'], 'Hoja: Análisis · 2019 · Sangre')

    def test_editar_no_pierde_la_foto(self):
        doc = self.subir().data
        r = self.client.put(f"/api/clinica/registros/hoja/{doc['_id']}/", {'_rev': doc['_rev'], 'clase': 'Receta', 'anio': '', 'detalle': ''}, format='json')
        self.assertEqual((r.status_code, r.data['clase'], r.data['anio']), (200, 'Receta', ''))
        self.assertEqual(self.ver(doc).content, JPG)

    def test_varias_paginas_son_una_sola_hoja(self):
        doc = self.subir([JPG, b'%PDF-1.4 dos', JPG + b'tres']).data
        self.assertEqual(len(self.couch.todos('hoja')), 1)
        self.assertEqual(len(self.couch.todos('cambio_clinico')), 1)
        self.assertEqual([(self.ver(doc, n).content, self.ver(doc, n)['Content-Type']) for n in range(3)],
                         [(JPG, 'image/jpeg'), (b'%PDF-1.4 dos', 'application/pdf'), (JPG + b'tres', 'image/jpeg')])
        # se quita una y se agrega otra
        r = self.editar(doc, quitar=doc['paginas'][0]['id'], archivos=SimpleUploadedFile('x.pdf', b'%PDF-1.4 nueva'))
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([self.ver(r.data, n).content for n in range(3)], [b'%PDF-1.4 dos', JPG + b'tres', b'%PDF-1.4 nueva'])
        self.assertEqual(self.ver(doc, 0).status_code, 404)
        self.assertEqual([c['cambios'] for c in self.couch.todos('cambio_clinico') if c['accion'] == 'cambió'], [[{'campo': 'Fotos'}]])
        self.assertEqual(self.subir([JPG] * (clinica.MAX_PAGINAS + 1)).status_code, 400)

    def test_no_se_puede_quedar_sin_ninguna(self):
        doc = self.subir().data
        self.assertEqual(self.editar(doc, quitar=doc['paginas'][0]['id']).status_code, 400)
        self.assertEqual(self.ver(doc).content, JPG)

    def test_las_primeras_tenian_un_solo_archivo(self):
        doc = couchdb_service.create_document({'tipo': 'hoja', 'residente_id': self.nino['_id'], 'clase': 'Análisis', 'anio': '2019', 'archivo': 'image/jpeg'}, adjuntos={'archivo': ('image/jpeg', JPG)})[0]
        doc = {'_id': doc['id'], '_rev': doc['rev']}
        self.assertEqual(self.ver(doc).content, JPG)
        r = self.editar(doc, archivos=SimpleUploadedFile('x.pdf', b'%PDF-1.4 dos'))
        self.assertEqual([self.ver(r.data, n).content for n in range(2)], [JPG, b'%PDF-1.4 dos'])
        self.assertNotIn('archivo', self.couch.leer('hoja', doc['_id']))

    def test_foto_del_dni(self):
        self.assertEqual(self.subir(clase='DNI', anio='').status_code, 201)
        self.assertEqual(self.couch.todos('cambio_clinico')[0]['que'], 'Foto del DNI')

    def test_una_consulta_de_hace_anios_no_pide_doctor(self):
        datos = {'residente_id': self.nino['_id'], 'clases': ['Consulta'], 'motivo': 'Control', 'fecha': '2019-01-01', 'doctor': ''}
        self.assertEqual([self.client.post('/api/clinica/registros/visita/', {**datos, 'soloAnio': x}, format='json').status_code for x in (True, False)], [201, 400])

    def test_una_atencion_puede_llevar_sus_fotos(self):
        datos = {'residente_id': self.nino['_id'], 'clases': ['Operación'], 'motivo': 'Cadera', 'fecha': _hoy().isoformat(), 'signos': {'peso': 30}, 'medicamentos': [{'nombre': 'Paracetamol'}], 'activar': True}
        ruta = '/api/clinica/registros/visita/'
        foto = lambda: SimpleUploadedFile('x.jpg', JPG)
        r = self.client.post(ruta, {'datos': json.dumps(datos), 'archivos': foto()}, format='multipart')
        self.assertEqual((r.status_code, r.data.get('signos'), r.data.get('faltan')), (201, {'peso': 30}, []), r.data)
        self.assertEqual((self.ver(r.data).content, len(self.couch.todos('medicamento'))), (JPG, 1))
        con_receta = self.client.post(ruta, {'datos': json.dumps(datos), 'archivos': foto(), 'recetas': foto()}, format='multipart').data
        self.assertEqual([p['id'].startswith('receta-') for p in con_receta['paginas']], [False, True])
        self.assertEqual(self.ver(con_receta, 1).content, JPG)
        # editarla sin tocar las fotos las deja
        r = self.client.put(f"{ruta}{r.data['_id']}/", {**datos, 'motivo': 'Pie', '_rev': r.data['_rev']}, format='json')
        self.assertEqual((r.status_code, self.ver(r.data).content), (200, JPG))
        r = self.client.put(f"{ruta}{r.data['_id']}/", {**datos, '_rev': r.data['_rev'], 'quitar': r.data['paginas'][0]['id']}, format='json')
        self.assertEqual((r.status_code, r.data['paginas']), (200, []))
        for malo in ('{', '[]'):
            self.assertEqual(self.client.post(ruta, {'datos': malo, 'archivos': foto()}, format='multipart').status_code, 400)

    def test_hoja_de_referencia_con_foto_o_sin_ella(self):
        datos = {'residente_id': self.nino['_id'], 'especialidad': 'Neurología', 'lugar': 'Hospital del Niño', 'fecha': _hoy().isoformat()}
        ruta = '/api/clinica/registros/referencia/'
        r = self.client.post(ruta, datos, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['paginas'], self.ver(r.data).status_code), ([], 404))
        r = self.client.put(f"{ruta}{r.data['_id']}/", {**datos, '_rev': r.data['_rev'], 'archivos': SimpleUploadedFile('x.jpg', JPG)}, format='multipart')
        self.assertEqual((r.status_code, self.ver(r.data).content), (200, JPG))
        for falta in ('especialidad', 'lugar', 'fecha'):
            self.assertEqual(self.client.post(ruta, {**datos, falta: ''}, format='json').status_code, 400, falta)
        self.assertEqual(self.client.post(ruta, {**datos, 'fecha': (_hoy() + timedelta(days=1)).isoformat()}, format='json').status_code, 400)

    def test_borrar(self):
        doc = self.subir().data
        self.assertEqual(self.client.delete(f"/api/clinica/registros/hoja/{doc['_id']}/?_rev={doc['_rev']}").status_code, 200)
        self.assertEqual(self.ver(doc).status_code, 404)

    def test_no_validos(self):
        for contenido, datos in ((None, {}), (b'<html><script>', {}), (b'', {}), (JPG, {'clase': 'Nada'}), (JPG, {'anio': '3000'}), (JPG, {'anio': '19'}), (JPG, {'detalle': 'x' * 121}),
                                 (JPG + b'0' * clinica.MAX_ARCHIVO, {})):
            self.assertEqual(self.subir(contenido, **datos).status_code, 400, datos)
        self.assertEqual(self.couch.todos('hoja'), [])

    def test_solo_quien_ve_el_historial(self):
        doc = self.subir().data
        self.entrar_como(self.usuario)
        self.assertEqual((self.ver(doc).status_code, self.subir().status_code), (403, 403))
        self.salir()
        self.assertEqual(self.ver(doc).status_code, 401)

    def test_no_abre_otros_registros(self):
        self.assertEqual(self.ver(self.nino).status_code, 404)
        self.assertEqual(self.client.get('/api/clinica/archivos/usuario/usuario:admin/archivo/').status_code, 404)
