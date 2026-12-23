"""Historial clínico: la ficha de cada niño y sus registros (consultas, signos, medicamentos, episodios y citas).

El niño vive en casa_residentes (la misma lista de Ropería > Tallas). Aquí solo van sus datos médicos,
en otra base (casa_clinica) y solo para quien puede verlos (VeClinico).
"""
import json
import logging
import math
import re
import uuid
from datetime import date

from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from .authentication import VeClinico
from .couchdb_service import (
    _find_todos, create_document, delete_document, get_document_by_id, get_documents_by_type, leer_adjunto, update_document,
)
from .respaldo import paginas_de
from .movimientos import _ahora, _hoy

logger = logging.getLogger(__name__)

# igual que en frontend/src/logica/clinica.js
TIPOS_SANGRE = ('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-')
MAX_LISTA = 30
LARGO_ITEM = 120
LARGO_TEXTO = 2000
LARGO_NUMERO = 30
SEXOS = ('Masculino', 'Femenino')
# listas de la ficha: lo que lleva cada fila
LISTAS = {
    'enfermedades': ('nombre', 'tipo', 'estado', 'desde', 'doctor', 'especialidad', 'lugar', 'control', 'cuidados', 'queHacer', 'detalle'),
    'terapias': ('nombre', 'frecuencia'),
    'vacunas': ('nombre', 'dosis', 'fecha'),
    # quien: todos los que lo tienen, 'Madre, Padre'
    'familiares': ('nombre', 'quien', 'detalle'),
}
MAX_FILAS = 60
# estos pueden ser largos y con varias líneas
LARGOS = ('cuidados', 'queHacer', 'detalle')
# sin tipo: está por confirmar
TIPOS_ENFERMEDAD = ('Neurológica', 'Respiratoria', 'Cardíaca', 'Digestiva', 'Infecciosa', 'Desarrollo y conducta', 'Genética',
                    'Huesos y músculos', 'Sangre y hormonas', 'Piel', 'Vista y oído', 'Otra')
ESTADOS_ENFERMEDAD = ('La tiene ahora', 'Controlada', 'En estudio', 'Ya se curó')
# signo: (nombre, minimo, maximo)
SIGNOS = {
    'talla': ('La talla', 30, 230), 'peso': ('El peso', 1, 300), 'temperatura': ('La temperatura', 30, 45),
    'respiratoria': ('La frecuencia respiratoria', 5, 100), 'sistolica': ('La presión sistólica', 40, 260),
    'diastolica': ('La presión diastólica', 20, 180), 'cardiaca': ('La frecuencia cardiaca', 20, 250), 'saturacion': ('La saturación', 50, 100),
}
CLASES_HOJA = ('Consulta', 'Análisis', 'Receta', 'Operación', 'Hospitalización', 'Otro', 'DNI')
CON_ARCHIVOS = ('hoja', 'referencia', 'visita')
MAX_PAGINAS = 20
MAX_ARCHIVO = 10 * 1024 * 1024
MAX_JUNTOS = 25 * 1024 * 1024
CLASES_EPISODIO = ('Convulsión', 'Espasmo', 'Ausencia', 'Otro')
CLASES_ATENCION = ('Consulta', 'Emergencia', 'Operación', 'Hospitalización')
ESTADOS_CITA = ('pendiente', 'atendida', 'cancelada')
MAX_MEDICAMENTOS = 20


class DatoInvalido(Exception):
    pass


def ficha_id(residente_id):
    return f'ficha:{residente_id}'


def tiene_historial(residente_id):
    """Si tiene ficha o algún registro. None si no se pudo saber."""
    docs, status = _find_todos('ficha', {'residente_id': residente_id})
    if status == 404:
        return False
    return any(d.get('tipo') != 'cambio_clinico' for d in docs) if status == 200 else None


def _texto(valor, largo, que):
    if valor is None:
        return ''
    if not isinstance(valor, str):
        raise DatoInvalido(f'{que} no es válido')
    # se quitan los caracteres invisibles, menos los saltos de línea
    limpio = ''.join(c if c == '\n' or c.isprintable() else ' ' for c in valor.replace('\r\n', '\n')).strip()
    if len(limpio) > largo:
        raise DatoInvalido(f'{que} puede tener hasta {largo} caracteres')
    # siempre se guarda con la primera en mayúscula; el resto, como se escribió
    return limpio[:1].upper() + limpio[1:]


def _lista(valor, que):
    """Lista de textos, sin vacíos ni repetidos."""
    if valor is None:
        return []
    if not isinstance(valor, list):
        raise DatoInvalido(f'{que} no es válido')
    textos = []
    for v in valor:
        t = ' '.join(_texto(v, LARGO_ITEM, f'Cada línea de {que.lower()}').split())
        if t and t.lower() not in [x.lower() for x in textos]:
            textos.append(t)
    if len(textos) > MAX_LISTA:
        raise DatoInvalido(f'{que}: hasta {MAX_LISTA}')
    return textos


def _fecha(valor, que):
    """'' o una fecha aaaa-mm-dd."""
    if not valor:
        return ''
    try:
        fecha = date.fromisoformat(str(valor))
    except ValueError:
        raise DatoInvalido(f'{que} no es una fecha válida')
    if not 1900 <= fecha.year <= 2100:
        raise DatoInvalido(f'{que} no es una fecha válida')
    return fecha.isoformat()


def _linea(valor, largo, que, obligatorio=False):
    """Texto de una sola línea."""
    texto = ' '.join(_texto(valor, largo, que).split())
    if obligatorio and not texto:
        raise DatoInvalido(f'Falta {que[0].lower()}{que[1:]}')
    return texto


def _filas(valor, clave):
    """Lista de {campo: texto}, sin filas vacías."""
    campos = LISTAS[clave]
    valor = [] if valor is None else valor
    if not isinstance(valor, list) or len(valor) > MAX_FILAS or any(not isinstance(x, dict) or not set(x) <= set(campos) for x in valor):
        raise DatoInvalido(f'La lista de {clave} no es válida')
    filas = []
    for x in valor:
        fila = {c: _texto(x.get(c), LARGO_TEXTO, 'Cada texto') if c in LARGOS else _linea(x.get(c), 200, 'Cada dato') for c in campos}
        if not any(fila.values()):
            continue
        if not fila['nombre'] or not fila.get('quien', True):
            raise DatoInvalido(f'Falta un nombre en la lista de {clave}' if clave != 'familiares' else 'Falta decir quién de la familia es o qué tiene')
        if fila.get('fecha'):
            fila['fecha'] = _fecha_dicha(fila['fecha'], 'La fecha de la vacuna')
        if fila.get('tipo', '') not in ('', *TIPOS_ENFERMEDAD):
            raise DatoInvalido('Elige el tipo de enfermedad de la lista')
        if fila.get('estado', '') not in ('', *ESTADOS_ENFERMEDAD):
            raise DatoInvalido('Elige cómo está de la lista')
        filas.append(fila)
    return filas


def _documento(valor, que):
    """Certificado o carnet: su número y cuándo vence."""
    if valor is None:
        valor = {}
    if not isinstance(valor, dict):
        raise DatoInvalido(f'{que} no es válido')
    return {
        'numero': ' '.join(_texto(valor.get('numero'), LARGO_NUMERO, f'El número de {que}').split()).upper(),
        'vence': _fecha(valor.get('vence'), f'El vencimiento de {que}'),
    }


def _ficha_desde(datos):
    """Campos validados de una ficha. Lanza DatoInvalido con el mensaje para la pantalla."""
    ficha = {
        'nacimiento': _fecha(datos.get('nacimiento'), 'El nacimiento'),
        'sangre': datos.get('sangre') or '',
        'sexo': datos.get('sexo') or '',
        'dni': _linea(datos.get('dni'), 8, 'El DNI'),
        'notas': _texto(datos.get('notas'), LARGO_TEXTO, 'Las notas'),
        'alergias': _lista(datos.get('alergias'), 'Alergias'),
        'otrasAlergias': _lista(datos.get('otrasAlergias'), 'Otras alergias'),
        # True: se preguntó y no tiene. Sin alergias y False: falta preguntar
        'sinAlergias': datos.get('sinAlergias') is True,
        **{clave: _filas(datos.get(clave), clave) for clave in LISTAS},
        'certificado': _documento(datos.get('certificado'), 'certificado de discapacidad'),
        'conadis': _documento(datos.get('conadis'), 'carnet CONADIS'),
    }
    if ficha['nacimiento'] > _hoy().isoformat():
        raise DatoInvalido('El nacimiento no puede ser una fecha futura')
    if ficha['sangre'] and ficha['sangre'] not in TIPOS_SANGRE:
        raise DatoInvalido('Elige el tipo de sangre de la lista')
    if ficha['sexo'] and ficha['sexo'] not in SEXOS:
        raise DatoInvalido('Elige el sexo de la lista')
    if ficha['dni'] and not re.fullmatch(r'[0-9]{8}', ficha['dni']):
        raise DatoInvalido('El DNI tiene que tener 8 números')
    if (ficha['alergias'] or ficha['otrasAlergias']) and ficha['sinAlergias']:
        raise DatoInvalido('Marcaste que no tiene alergias, pero hay alergias escritas')
    return ficha


class FichasView(APIView):
    permission_classes = [VeClinico]

    def get(self, request):
        data, status = get_documents_by_type('ficha')
        # base todavía sin preparar: lista vacía
        if status == 404:
            return Response([])
        return Response(data, status=status)


class FichaView(APIView):
    """PUT crea o cambia la ficha de un niño. Manda el _rev que vio (vacío si es nueva):
    si otra persona la guardó antes, responde 409 y no se pisa nada."""
    permission_classes = [VeClinico]

    def put(self, request, residente_id):
        if not isinstance(request.data, dict):
            return Response({'error': 'Datos no válidos'}, status=400)
        try:
            ficha = _ficha_desde(request.data)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)

        _, status = get_document_by_id(residente_id, 'residente')
        if status == 404:
            return Response({'error': 'Ese niño ya no está en la lista: recarga la página'}, status=404)
        if status != 200:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)

        ficha.update(tipo='ficha', residente_id=residente_id, actualizado=_ahora().isoformat(),
                     actualizadoPor=getattr(request.user, 'nombre', ''))
        rev = request.data.get('_rev')
        doc_id = ficha_id(residente_id)
        antes = {}
        if rev:
            antes, status = get_document_by_id(doc_id, 'ficha')
            antes = antes if status == 200 else {}
            data, status = update_document(doc_id, ficha, str(rev), 'ficha')
        else:
            data, status = create_document(ficha, doc_id)
            if status == 404:
                return Response({'error': 'Falta preparar la base de datos: corre "python manage.py setup_couch"'}, status=503)
        if status == 409:
            return Response({'error': 'Otra persona cambió esta ficha: recarga la página para ver lo último'}, status=409)
        if status not in (200, 201):
            return Response({'error': 'No se pudo guardar la ficha: vuelve a intentarlo'}, status=503)
        cambios = _diferencias(antes, ficha)
        de_listas = [c for clave in LISTAS for c in _cambios_lista(clave, antes.get(clave) or [], ficha[clave])]
        if cambios or not (rev or de_listas):
            _anotar(ficha['actualizadoPor'], 'cambió' if rev else 'agregó', ficha, cambios)
        for accion, que, detalle in de_listas:
            _anotar(ficha['actualizadoPor'], accion, ficha, detalle, que)
        return Response({**ficha, '_id': doc_id, '_rev': data.get('rev')})


# ---------- quién cambió qué ----------
CAMPOS = {
    'nacimiento': 'Nacimiento', 'sangre': 'Tipo de sangre', 'sexo': 'Sexo', 'dni': 'DNI', 'notas': 'Notas internas', 'alergias': 'Alergias a medicamentos',
    'otrasAlergias': 'Otras alergias', 'sinAlergias': 'Sin alergias conocidas',
    'diagnosticos': 'Diagnóstico',
    'certificado': 'Certificado de discapacidad', 'conadis': 'Carnet CONADIS',
    'fecha': 'Fecha', 'hora': 'Hora', 'doctor': 'Doctor/a', 'especialidad': 'Especialidad', 'motivo': 'Motivo', 'signos': 'Signos vitales', 'examen': 'Examen',
    'medicamentos': 'Medicamentos recetados', 'estudios': 'Estudios', 'indicaciones': 'Indicaciones', 'nombre': 'Nombre', 'dosis': 'Dosis',
    'frecuencia': 'Cada cuánto', 'desde': 'Desde', 'hasta': 'Lo dejó el', 'nota': 'Nota', 'clase': 'Qué fue', 'clases': 'Qué fue', 'minutos': 'Duración (minutos)',
    'anio': 'Año', 'detalle': 'Detalle', 'lugar': 'Lugar', 'acompanante': 'Quién lo llevó', 'salida': 'Salió del hospital', 'testigo': 'Quién lo vio', 'descripcion': 'Qué pasó', 'accion': 'Qué se hizo', 'estado': 'Estado',
}


# las listas de la ficha se anotan fila por fila: (una, varias)
NOMBRE_LISTA = {'enfermedades': ('Enfermedad', 'Enfermedades'), 'terapias': ('Terapia', 'Terapias'), 'vacunas': ('Vacuna', 'Vacunas'),
                'familiares': ('Antecedente familiar', 'Antecedentes familiares')}
CAMPOS_FILA = {
    'nombre': 'Nombre', 'tipo': 'Tipo', 'estado': 'Cómo está', 'desde': 'Desde cuándo', 'doctor': 'Doctor/a', 'especialidad': 'Especialidad',
    'lugar': 'Hospital o clínica', 'control': 'Cada cuánto va a control', 'cuidados': 'Cuidados', 'queHacer': 'Qué hacer si se pone mal',
    'detalle': 'Detalles', 'frecuencia': 'Cada cuánto', 'dosis': 'Dosis', 'fecha': 'Fecha', 'quien': 'Quién',
}


def _en_texto(valor):
    """Para mostrar el antes y el ahora; None si es muy largo o tiene partes (solo se dice que cambió)."""
    if isinstance(valor, bool):
        return 'Sí' if valor else 'No'
    if valor is None or isinstance(valor, (str, int, float)):
        texto = '' if valor is None else str(valor)
    elif isinstance(valor, list) and all(isinstance(v, str) for v in valor):
        texto = ', '.join(valor)
    else:
        return None
    return texto if len(texto) <= 200 else None


def _diferencias(antes, ahora, campos=CAMPOS):
    cambios = []
    for campo, nombre in campos.items():
        viejo, nuevo = antes.get(campo), ahora.get(campo)
        # un documento sin número ni fecha es lo mismo que nada
        viejo, nuevo = (None if isinstance(v, dict) and not any(v.values()) else v or None for v in (viejo, nuevo))
        if viejo == nuevo:
            continue
        a, b = _en_texto(viejo), _en_texto(nuevo)
        cambios.append({'campo': nombre} if a is None or b is None else {'campo': nombre, 'antes': a, 'ahora': b})
    return cambios


def _cambios_lista(clave, antes, ahora):
    """[(accion, que, cambios)]: lo que se agregó, se cambió o se borró de una lista. El orden no importa."""
    def sacar(viejas, nuevas, se_parecen):
        # junta cada fila vieja con su nueva; devuelve los pares y las viejas sin pareja
        pares, solas = [], []
        for v in viejas:
            i = next((i for i, n in enumerate(nuevas) if se_parecen(v, n)), None)
            solas.append(v) if i is None else pares.append((v, nuevas.pop(i)))
        return pares, solas

    nuevas = list(ahora)
    _, viejas = sacar(antes, nuevas, lambda v, n: not _diferencias(v, n, CAMPOS_FILA))
    pares, viejas = sacar(viejas, nuevas, lambda v, n: v['nombre'].lower() == n['nombre'].lower())
    if len(viejas) == len(nuevas) == 1:
        # la misma fila con otro nombre
        pares.append((viejas.pop(), nuevas.pop()))
    una, varias = NOMBRE_LISTA[clave]
    cambios = [('cambió', f"{una}: {n['nombre']}", _diferencias(v, n, CAMPOS_FILA)) for v, n in pares]
    for accion, filas in (('borró', viejas), ('agregó', nuevas)):
        if filas:
            cambios.append((accion, f"{una if len(filas) == 1 else varias}: {', '.join(f['nombre'] for f in filas)}", []))
    return cambios


def _que_es(doc):
    tipo = doc.get('tipo')
    if tipo == 'episodio':
        return doc.get('clase') or 'Episodio'
    if tipo == 'referencia':
        return f"Hoja de referencia: {doc['especialidad']}"
    if tipo == 'hoja' and doc['clase'] == 'DNI':
        return 'Foto del DNI'
    if tipo == 'hoja':
        return ' · '.join(x for x in (f"Hoja: {doc['clase']}", doc.get('anio'), doc.get('detalle')) if x)
    nombre = {'visita': ', '.join(doc.get('clases') or []) or 'Consulta', 'signos': 'Signos vitales', 'medicamento': 'Medicamento', 'cita': 'Cita'}.get(tipo, 'Ficha')
    detalle = doc.get('nombre') if tipo == 'medicamento' else doc.get('motivo')
    return f'{nombre}: {detalle}' if detalle else nombre


def _anotar(quien, accion, doc, cambios=(), que=None):
    """Deja escrito quién hizo qué. Lo principal ya se guardó: si esto falla no se devuelve error."""
    _, status = create_document({
        'tipo': 'cambio_clinico', 'residente_id': doc['residente_id'], 'fecha': _ahora().isoformat(), 'quien': quien, 'accion': accion,
        'que': que or _que_es(doc), 'dia': '' if doc.get('soloAnio') else doc.get('fecha') or doc.get('desde') or '', 'cambios': list(cambios),
    })
    if status not in (200, 201):
        logger.error('No se pudo anotar el cambio clínico (%s)', status)


class CambiosView(APIView):
    """Quién agregó, cambió o borró algo, de todos los niños: lo más nuevo primero."""
    permission_classes = [VeClinico]

    def get(self, request):
        docs, status = get_documents_by_type('cambio_clinico')
        if status not in (200, 404):
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        return Response(sorted(docs if status == 200 else [], key=lambda d: d['fecha'], reverse=True))


# ---------- registros: consultas, signos, medicamentos, episodios y citas ----------
def _fecha_dicha(valor, que, futura=False):
    """Fecha obligatoria; si no puede ser futura, hasta hoy."""
    fecha = _fecha(valor, que)
    if not fecha:
        raise DatoInvalido(f'Falta {que[0].lower()}{que[1:]}')
    if not futura and fecha > _hoy().isoformat():
        raise DatoInvalido(f'{que} no puede ser futura')
    return fecha


def _hora(valor):
    if not valor:
        return ''
    if not isinstance(valor, str) or not re.fullmatch(r'([01][0-9]|2[0-3]):[0-5][0-9]', valor):
        raise DatoInvalido('La hora no es válida')
    return valor


def _numero(valor, que, minimo, maximo, decimales=1):
    if valor is None or valor == '':
        return None
    if isinstance(valor, bool) or not isinstance(valor, (int, float)) or not math.isfinite(valor) or not minimo <= valor <= maximo:
        raise DatoInvalido(f'{que} tiene que estar entre {minimo} y {maximo}')
    return round(valor, decimales)


def _signos(valor):
    """Solo los signos que se midieron."""
    if valor is None:
        return {}
    if not isinstance(valor, dict):
        raise DatoInvalido('Los signos vitales no son válidos')
    medidos = {c: _numero(valor.get(c), *limites) for c, limites in SIGNOS.items()}
    medidos = {c: n for c, n in medidos.items() if n is not None}
    if ('sistolica' in medidos) != ('diastolica' in medidos):
        raise DatoInvalido('La presión lleva los dos números: sistólica y diastólica')
    if 'sistolica' in medidos and medidos['diastolica'] >= medidos['sistolica']:
        raise DatoInvalido('La presión diastólica tiene que ser menor que la sistólica')
    return medidos


def _receta(datos):
    if not isinstance(datos, dict):
        raise DatoInvalido('El medicamento no es válido')
    return {
        'nombre': _linea(datos.get('nombre'), 80, 'El nombre del medicamento', obligatorio=True),
        'dosis': _linea(datos.get('dosis'), 60, 'La dosis'),
        'frecuencia': _linea(datos.get('frecuencia'), 60, 'La frecuencia'),
    }


def _signos_desde(d):
    signos = _signos(d.get('signos'))
    if not signos:
        raise DatoInvalido('Escribe al menos un signo vital')
    return {'fecha': _fecha_dicha(d.get('fecha'), 'La fecha'), 'hora': _hora(d.get('hora')), 'signos': signos}


def _clase_atencion(d):
    clase = d.get('clase') or 'Consulta'
    if clase not in CLASES_ATENCION:
        raise DatoInvalido('Elige qué fue: consulta, emergencia, operación u hospitalización')
    return clase


def _clases_atencion(d):
    """Todo lo que fue la misma ida al hospital: una emergencia puede terminar en operación y hospitalización."""
    clases = d.get('clases') or ['Consulta']
    if not isinstance(clases, list) or any(c not in CLASES_ATENCION for c in clases) or ('Consulta' in clases and len(clases) > 1):
        raise DatoInvalido('Elige qué fue: consulta, o emergencia, operación y hospitalización')
    return [c for c in CLASES_ATENCION if c in clases]


def _visita_desde(d):
    recetas = d.get('medicamentos') or []
    if not isinstance(recetas, list) or len(recetas) > MAX_MEDICAMENTOS:
        raise DatoInvalido(f'Puedes poner hasta {MAX_MEDICAMENTOS} medicamentos')
    clases = _clases_atencion(d)
    fecha = _fecha_dicha(d.get('fecha'), 'La fecha')
    # de algo de hace años puede saberse solo el año
    solo_anio = d.get('soloAnio') is True
    if solo_anio:
        fecha = f'{fecha[:4]}-01-01'
    salida = _fecha(d.get('salida'), 'La fecha de salida') if 'Hospitalización' in clases and not solo_anio else ''
    if salida and not fecha <= salida <= _hoy().isoformat():
        raise DatoInvalido('La salida no puede ser antes de que entró ni una fecha futura')
    return {
        'clases': clases,
        'fecha': fecha,
        'soloAnio': solo_anio,
        'salida': salida,
        'lugar': _linea(d.get('lugar'), 60, 'El lugar'),
        'acompanante': _linea(d.get('acompanante'), 60, 'Quién lo llevó'),
        'hora': '' if solo_anio else _hora(d.get('hora')),
        # en una emergencia, una operación o algo de hace años puede no saberse
        'doctor': _linea(d.get('doctor'), 60, 'El nombre del doctor', obligatorio=clases == ['Consulta'] and not solo_anio),
        'especialidad': _linea(d.get('especialidad'), 60, 'La especialidad'),
        'motivo': _linea(d.get('motivo'), 120, 'El motivo', obligatorio=True),
        'examen': _texto(d.get('examen'), LARGO_TEXTO, 'El examen'),
        'diagnosticos': _lista(d.get('diagnosticos'), 'Diagnósticos'),
        'signos': _signos(d.get('signos')),
        'medicamentos': [_receta(m) for m in recetas],
        'estudios': _texto(d.get('estudios'), LARGO_TEXTO, 'Los estudios'),
        'indicaciones': _texto(d.get('indicaciones'), LARGO_TEXTO, 'Las indicaciones'),
    }


def _medicamento_desde(d):
    doc = {**_receta(d), 'desde': _fecha_dicha(d.get('desde'), 'La fecha de inicio'), 'hasta': _fecha(d.get('hasta'), 'La fecha final'),
           'nota': _linea(d.get('nota'), 200, 'La nota')}
    if doc['hasta'] and doc['hasta'] < doc['desde']:
        raise DatoInvalido('La fecha final no puede ser antes del inicio')
    if doc['hasta'] > _hoy().isoformat():
        raise DatoInvalido('La fecha final no puede ser futura')
    return doc


def _episodio_desde(d):
    if d.get('clase') not in CLASES_EPISODIO:
        raise DatoInvalido('Elige qué tipo de episodio fue')
    return {
        'fecha': _fecha_dicha(d.get('fecha'), 'La fecha'), 'hora': _hora(d.get('hora')), 'clase': d['clase'],
        # con dos decimales: puede durar segundos
        'minutos': _numero(d.get('minutos'), 'La duración', 0, 1440, 2),
        'testigo': _linea(d.get('testigo'), 60, 'Quién lo vio'),
        'descripcion': _texto(d.get('descripcion'), LARGO_TEXTO, 'La descripción'),
        'accion': _texto(d.get('accion'), LARGO_TEXTO, 'Lo que se hizo'),
    }


def _cita_desde(d):
    estado = d.get('estado') or 'pendiente'
    if estado not in ESTADOS_CITA:
        raise DatoInvalido('El estado de la cita no es válido')
    return {
        'fecha': _fecha_dicha(d.get('fecha'), 'La fecha de la cita', futura=True), 'hora': _hora(d.get('hora')), 'estado': estado, 'clase': _clase_atencion(d),
        'doctor': _linea(d.get('doctor'), 60, 'El nombre del doctor'),
        'especialidad': _linea(d.get('especialidad'), 60, 'La especialidad'),
        'motivo': _linea(d.get('motivo'), 120, 'El motivo', obligatorio=True),
    }


def _hoja_desde(d):
    """Una hoja de papel guardada como foto o PDF; el archivo va aparte."""
    anio = str(d.get('anio') or '')
    if anio and not (re.fullmatch(r'[0-9]{4}', anio) and 1950 <= int(anio) <= _hoy().year):
        raise DatoInvalido('El año no es válido')
    if d.get('clase') not in CLASES_HOJA:
        raise DatoInvalido('Elige qué es la hoja')
    return {'clase': d['clase'], 'anio': anio, 'detalle': _linea(d.get('detalle'), 120, 'El detalle')}


def _referencia_desde(d):
    """La hoja de referencia: a qué especialidad y hospital, y cuándo la dieron."""
    return {'especialidad': _linea(d.get('especialidad'), 60, 'La especialidad', obligatorio=True), 'lugar': _linea(d.get('lugar'), 60, 'El hospital', obligatorio=True),
            'fecha': _fecha_dicha(d.get('fecha'), 'La fecha')}


def _datos_de(request):
    """Lo que se mandó. Con fotos, los campos vienen juntos en 'datos', como JSON."""
    d = request.data
    if isinstance(d, dict) and isinstance(d.get('datos'), str):
        try:
            return json.loads(d['datos'])
        except ValueError:
            return None
    return d


def _archivos_de(request, tipo):
    """{id: (tipo, bytes)} de los archivos que se subieron. El tipo sale del contenido, no del nombre.
    Los de la receta llevan 'receta-' en su id."""
    campos = {'archivos': '', 'recetas': 'receta-'} if tipo == 'visita' else {'archivos': ''} if tipo in CON_ARCHIVOS else {}
    subidos = [(antes, a) for campo, antes in campos.items() for a in request.FILES.getlist(campo)]
    if len(subidos) > MAX_PAGINAS:
        raise DatoInvalido(f'Puedes poner hasta {MAX_PAGINAS} archivos')
    if any(a.size > MAX_ARCHIVO for _, a in subidos):
        raise DatoInvalido('Un archivo pesa más de 10 MB')
    if sum(a.size for _, a in subidos) > MAX_JUNTOS:
        raise DatoInvalido('Son muy pesados para subirlos juntos: guarda unos y agrega el resto después')
    archivos = {}
    for antes, subido in subidos:
        datos = subido.read()
        tipos = [t for t, es in (
            ('image/jpeg', datos.startswith(b'\xff\xd8\xff')), ('image/png', datos.startswith(b'\x89PNG\r\n\x1a\n')),
            ('image/webp', datos[:4] == b'RIFF' and datos[8:12] == b'WEBP'), ('application/pdf', datos.startswith(b'%PDF-'))) if es]
        if not tipos:
            raise DatoInvalido('Solo se pueden guardar fotos o PDF')
        archivos[antes + uuid.uuid4().hex[:12]] = (tipos[0], datos)
    return archivos


def _con_paginas(tipo, doc, quedan, archivos):
    """Las páginas de una hoja: las que ya tenía y las nuevas. Una hoja sin ninguna no sirve."""
    if tipo not in CON_ARCHIVOS:
        return doc
    paginas = [*quedan, *({'id': i, 'tipo': t} for i, (t, _) in archivos.items())]
    if tipo == 'hoja' and not paginas:
        raise DatoInvalido('Falta la foto o el PDF')
    if len(paginas) > MAX_PAGINAS:
        raise DatoInvalido(f'Puedes poner hasta {MAX_PAGINAS} archivos')
    return {**{k: v for k, v in doc.items() if k not in ('archivo', 'archivoId')}, 'paginas': paginas}


TIPOS = {'visita': _visita_desde, 'signos': _signos_desde, 'medicamento': _medicamento_desde, 'episodio': _episodio_desde, 'cita': _cita_desde, 'hoja': _hoja_desde, 'referencia': _referencia_desde}


def _con_cambio(antes, despues, fecha, quien, doctor='', motivo=''):
    """Si cambió la dosis o la frecuencia, queda anotado cómo la tomaba antes, cuándo cambió, qué doctor lo indicó y quién lo anotó."""
    cambios = list(antes.get('cambios') or [])
    iguales = all((antes.get(c) or '') == despues[c] for c in ('dosis', 'frecuencia'))
    if not iguales:
        cambios.append({'fecha': fecha, 'quien': quien, 'doctor': doctor, 'motivo': motivo, 'dosis': antes.get('dosis') or '', 'frecuencia': antes.get('frecuencia') or ''})
    return cambios


def _cambiar_dosis(antes, despues, d, quien):
    """d: fecha, doctor y motivo del cambio."""
    if not isinstance(d, dict):
        raise DatoInvalido('Datos no válidos')
    if antes.get('hasta'):
        raise DatoInvalido('Ya no toma este medicamento')
    fecha = _fecha_dicha(d.get('fecha'), 'La fecha del cambio')
    # la del último cambio, o desde cuándo lo toma
    ultima = max([antes['desde'], *(c['fecha'] for c in antes.get('cambios') or [])])
    if fecha < ultima:
        raise DatoInvalido('El cambio no puede ser antes del anterior')
    cambios = _con_cambio(antes, despues, fecha, quien, _linea(d.get('doctor'), 60, 'El nombre del doctor'), _linea(d.get('motivo'), 200, 'El motivo'))
    if len(cambios) == len(antes.get('cambios') or []):
        raise DatoInvalido('La dosis es la misma que ya toma')
    return cambios


def _limpio(doc):
    return {k: v for k, v in doc.items() if not k.startswith('_')}


def _activar(visita, residente_id, visita_id, quien):
    """Pasa lo recetado a los medicamentos activos; si ya lo toma, cambia su dosis. True si salió todo bien."""
    docs, status = _find_todos('medicamento', {'tipo': 'medicamento', 'residente_id': residente_id})
    if status != 200:
        return False
    activos = {d['nombre'].lower(): d for d in docs if not d.get('hasta')}
    bien = True
    for receta in visita['medicamentos']:
        actual = activos.get(receta['nombre'].lower())
        if actual:
            # lo que se dejo en blanco queda como estaba
            receta = {**receta, **{c: receta.get(c) or actual.get(c, '') for c in ('dosis', 'frecuencia')}}
            nuevo = {**_limpio(actual), **receta, 'cambios': _con_cambio(actual, receta, visita['fecha'], quien, visita['doctor']),
                     'actualizado': _ahora().isoformat(), 'actualizadoPor': quien}
            guardado, status = update_document(actual['_id'], nuevo, actual['_rev'], 'medicamento')
        else:
            nuevo = {**receta, 'tipo': 'medicamento', 'residente_id': residente_id, 'desde': visita['fecha'], 'hasta': '', 'nota': '',
                     'cambios': [], 'visita_id': visita_id, 'creado': _ahora().isoformat(), 'creadoPor': quien}
            guardado, status = create_document(nuevo)
        if status in (200, 201):
            activos[receta['nombre'].lower()] = {**nuevo, '_id': guardado['id'], '_rev': guardado['rev']}
        else:
            bien = False
    return bien


def _atender(cita_id, residente_id):
    """La cita de la que salió la consulta queda atendida."""
    cita, status = get_document_by_id(cita_id, 'cita')
    if status != 200 or cita['residente_id'] != residente_id:
        return False
    _, status = update_document(cita_id, {**_limpio(cita), 'estado': 'atendida'}, cita['_rev'], 'cita')
    return status in (200, 201)


class NinoClinicoView(APIView):
    """Todos los registros de un niño."""
    permission_classes = [VeClinico]

    def get(self, request, residente_id):
        docs, status = _find_todos('ficha', {'residente_id': residente_id})
        if status not in (200, 404):
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        docs = docs if status == 200 else []
        return Response({tipo: [d for d in docs if d.get('tipo') == tipo] for tipo in TIPOS})


class CitasView(APIView):
    permission_classes = [VeClinico]

    def get(self, request):
        data, status = get_documents_by_type('cita')
        return Response([] if status == 404 else data, status=200 if status == 404 else status)


class MedicamentosView(APIView):
    """Los medicamentos de todos los niños, para el Excel."""
    permission_classes = [VeClinico]

    def get(self, request):
        data, status = get_documents_by_type('medicamento')
        return Response([] if status == 404 else data, status=200 if status == 404 else status)


def _guardado(data, status, doc, extra=None, codigo=200):
    if status == 409:
        return Response({'error': 'Otra persona cambió este registro: recarga la página para ver lo último'}, status=409)
    if status == 404:
        return Response({'error': 'Ese registro ya no existe: recarga la página'}, status=404)
    if status not in (200, 201):
        return Response({'error': 'No se pudo guardar: vuelve a intentarlo'}, status=503)
    return Response({**doc, '_id': data['id'], '_rev': data['rev'], **(extra or {})}, status=codigo)


class RegistrosView(APIView):
    """POST crea un registro de un niño (residente_id)."""
    permission_classes = [VeClinico]

    def post(self, request, tipo):
        d = _datos_de(request)
        if tipo not in TIPOS or not isinstance(d, dict):
            return Response({'error': 'Datos no válidos'}, status=400)
        try:
            doc = TIPOS[tipo](d)
            archivos = _archivos_de(request, tipo)
            doc = _con_paginas(tipo, doc, [], archivos)
            # la próxima cita se revisa antes de guardar la consulta
            proxima = _cita_desde({**d['proxima'], 'estado': 'pendiente'}) if tipo == 'visita' and isinstance(d.get('proxima'), dict) else None
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        residente_id = str(d.get('residente_id') or '')
        _, status = get_document_by_id(residente_id, 'residente')
        if status in (400, 404):
            return Response({'error': 'Ese niño ya no está en la lista: recarga la página'}, status=404)
        if status != 200:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)

        quien = getattr(request.user, 'nombre', '')
        comun = {'residente_id': residente_id, 'creado': _ahora().isoformat(), 'creadoPor': quien}
        doc.update(tipo=tipo, **comun)
        if tipo == 'medicamento':
            doc['cambios'] = []
        data, status = create_document(doc, adjuntos=archivos)
        if status == 404:
            return Response({'error': 'Falta preparar la base de datos: corre "python manage.py setup_couch"'}, status=503)
        if status in (200, 201):
            _anotar(quien, 'agregó', doc)
        if status not in (200, 201) or tipo != 'visita':
            return _guardado(data, status, doc, codigo=201)

        # la consulta ya quedó: si algo de esto falla, se avisa
        faltan = []
        if d.get('activar') is True and doc['medicamentos'] and not _activar(doc, residente_id, data['id'], quien):
            faltan.append('los medicamentos activos')
        if proxima and create_document({**proxima, 'tipo': 'cita', **comun})[1] not in (200, 201):
            faltan.append('la próxima cita')
        if d.get('cita_id') and not _atender(str(d['cita_id']), residente_id):
            faltan.append('marcar la cita como atendida')
        return _guardado(data, status, doc, {'faltan': faltan}, codigo=201)


class ArchivoView(APIView):
    """La foto o el PDF de una hoja, una referencia o una atención."""
    permission_classes = [VeClinico]

    def get(self, request, tipo, doc_id, pagina):
        doc, status = get_document_by_id(doc_id, tipo) if tipo in CON_ARCHIVOS else (None, 404)
        clase = next((p['tipo'] for p in paginas_de(doc) if p['id'] == pagina), None) if status == 200 else None
        datos, status = leer_adjunto(doc_id, tipo, pagina) if clase else (None, 404 if status == 200 else status)
        if status != 200:
            return Response({'error': 'No se encontró el archivo' if status in (400, 404) else 'No se pudo leer el archivo'}, status=404 if status in (400, 404) else 503)
        return HttpResponse(datos, content_type=clase, headers={'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})


class RegistroView(APIView):
    """PUT cambia un registro y DELETE lo borra; los dos con el _rev que se vio."""
    permission_classes = [VeClinico]

    def put(self, request, tipo, doc_id):
        d = _datos_de(request)
        if tipo not in TIPOS or not isinstance(d, dict) or not d.get('_rev'):
            return Response({'error': 'Datos no válidos'}, status=400)
        try:
            doc = TIPOS[tipo](d)
            archivos = _archivos_de(request, tipo)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        actual, status = get_document_by_id(doc_id, tipo)
        if status != 200:
            return _guardado(actual, status, doc)
        quien = getattr(request.user, 'nombre', '')
        nuevo = {**_limpio(actual), **doc, 'actualizado': _ahora().isoformat(), 'actualizadoPor': quien}
        quitar = [x for x in str(d.get('quitar') or '').split(',') if x] if tipo in CON_ARCHIVOS else []
        try:
            nuevo = _con_paginas(tipo, nuevo, [p for p in paginas_de(actual) if p['id'] not in quitar], archivos)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        # editar solo corrige; el cambio de dosis viene aparte
        cambio = d.get('cambio') if tipo == 'medicamento' else None
        if cambio is not None:
            try:
                nuevo['cambios'] = _cambiar_dosis(actual, doc, cambio, quien)
            except DatoInvalido as e:
                return Response({'error': str(e)}, status=400)
        data, status = update_document(doc_id, nuevo, str(d['_rev']), tipo, adjuntos=archivos, quitar=quitar)
        cambios = _diferencias(actual, nuevo) + ([{'campo': 'Fotos'}] if archivos or quitar else [])
        if status in (200, 201) and cambios:
            if cambio is not None:
                _anotar(quien, 'cambió', {**nuevo, 'fecha': nuevo['cambios'][-1]['fecha']}, cambios, f"Dosis de {nuevo['nombre']}")
            else:
                _anotar(quien, 'cambió', nuevo, cambios)
        return _guardado(data, status, nuevo)

    def delete(self, request, tipo, doc_id):
        rev = request.query_params.get('_rev')
        if tipo not in TIPOS or not rev:
            return Response({'error': 'Datos no válidos'}, status=400)
        actual, status = get_document_by_id(doc_id, tipo)
        if status != 200:
            return _guardado(actual, status, {})
        data, status = delete_document(doc_id, rev, tipo)
        if status in (200, 201):
            _anotar(getattr(request.user, 'nombre', ''), 'borró', actual)
        return _guardado(data, status, {})
