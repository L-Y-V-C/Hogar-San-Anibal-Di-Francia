import math
import re
import uuid
from datetime import datetime, timezone

from django.contrib.auth.hashers import make_password, check_password
from django.core.cache import cache
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from .couchdb_service import (
    get_documents_by_type,
    get_document_con_secretos,
    create_document,
    get_document_by_id,
    delete_document,
    actualizar_con_reintento,
    nombre_propio,
    slug,
)
from .authentication import IsAdminRole
from . import categorias, clinica, merch

# Hash de relleno: se usa cuando el usuario no existe para que la respuesta
# tarde lo mismo y no se pueda averiguar qué usuarios existen por el tiempo.
DUMMY_HASH = make_password('relleno-para-igualar-tiempos')

# Listas blancas: solo estos campos se aceptan desde el cliente
# cantidad y lotes no: el stock solo cambia con un movimiento (movimientos.py)
CAMPOS_PRODUCTO = (
    'nombre', 'stock_minimo', 'minimo',
    'codigo', 'codigosBarras', 'almacen', 'ubicacion',
    'envase', 'contenido', 'medida', 'unidos',
)
CAMPOS_USUARIO = ('nombre', 'usuario', 'rol', 'activo', 'area')
# al editar una cuenta el nombre no va: es el que queda como responsable en el historial y no cambia.
# el usuario (con el que se entra) si se puede cambiar
CAMPOS_EDITAR_USUARIO = ('usuario', 'rol', 'activo', 'area')
ROLES = ('Usuario', 'Administrador')
# cambios de rol/estado que se guardan por cuenta
MAX_CAMBIOS = 50


def _solo_campos(data, permitidos):
    return {k: data[k] for k in permitidos if k in data}


class DatoInvalido(Exception):
    pass


# tope de cualquier cantidad (igual que cantidadMaxima en validacion.js)
CANTIDAD_MAXIMA = 100000


def _numero(datos, campo, defecto=0, mayor_que_cero=False):
    """Lee un numero entre 0 y CANTIDAD_MAXIMA; si no lo es lanza DatoInvalido."""
    try:
        valor = float(datos.get(campo, defecto))
    except (TypeError, ValueError):
        raise DatoInvalido(f"'{campo}' debe ser un número")
    if not math.isfinite(valor) or valor < 0 or (mayor_que_cero and valor == 0):
        raise DatoInvalido(f"'{campo}' debe ser un número mayor {'que' if mayor_que_cero else 'o igual a'} 0")
    if valor > CANTIDAD_MAXIMA:
        raise DatoInvalido(f"'{campo}' no puede ser mayor que {CANTIDAD_MAXIMA}")
    return valor


def _ahora():
    return datetime.now(timezone.utc).isoformat()


def _clave_invalida(clave):
    """Mismas reglas que claveNueva en validacion.js. Devuelve el error o None."""
    if len(clave) < 8:
        return 'La contraseña debe tener al menos 8 caracteres'
    if len(clave) > 64:
        return 'La contraseña puede tener hasta 64 caracteres'
    if not any(c.isalpha() for c in clave) or not any(c.isdigit() for c in clave):
        return 'La contraseña debe tener letras y números'
    return None


USUARIO_VALIDO = re.compile(r'^[a-z0-9._-]{3,20}$')


def _leer_usuario(texto):
    """Mismas reglas que nombreUsuario en validacion.js. -> (usuario en minusculas, error o None)"""
    usuario = str(texto or '').strip().lower()
    if not usuario:
        return usuario, 'Escribe el usuario'
    if not USUARIO_VALIDO.match(usuario):
        return usuario, 'El usuario debe tener de 3 a 20 caracteres: letras sin tildes, números y . _ -'
    return usuario, None


LARGO_AREA = 40


def _leer_area(texto):
    """Area de la cuenta (Cocina, Secretaría...): texto libre de 2 a 40 letras, con mayuscula al inicio.
    -> (area, error o None). La lista de areas la arma el frontend con las que ya hay."""
    area = ' '.join(str(texto or '').split())
    if not area:
        return area, 'Elige el área'
    if len(area) < 2 or len(area) > LARGO_AREA or not any(c.isalpha() for c in area):
        return area, f'El área debe tener de 2 a {LARGO_AREA} caracteres'
    return area[0].upper() + area[1:], None


PARTICULAS = ('de', 'del', 'la', 'las', 'los', 'y')


def _nombre_persona(texto):
    """Mayuscula en cada palabra: 'ana de la cruz' -> 'Ana de la Cruz' (como nombrePersona en comunes.js)"""
    partes = str(texto or '').split()
    return ' '.join(
        p.lower() if i and p.lower() in PARTICULAS else p[0].upper() + p[1:]
        for i, p in enumerate(partes)
    )


def _usuario_de(doc):
    return str(doc.get('usuario') or doc.get('username') or '').lower()


def principal_id(usuarios):
    """La cuenta principal (el primer administrador) no se puede cambiar ni desactivar.
    Es la marcada con 'principal'; si ninguna lo esta (bases viejas), el administrador mas antiguo
    (sin fecha cuenta como el mas antiguo: lo creo el comando crear_usuario)."""
    marcada = next((u for u in usuarios if u.get('principal')), None)
    if marcada:
        return marcada['_id']
    admins = [u for u in usuarios if u.get('rol') == 'Administrador']
    if not admins:
        return None
    return min(admins, key=lambda u: u.get('creado') or '')['_id']


def _nombre_donador(nombre):
    """'parroquia san josé' -> 'Parroquia San José'. Las siglas (ONG) se respetan,
    salvo que todo venga en mayusculas. Igual que nombreDonador en logica/donadores.js."""
    return nombre_propio(nombre)


def grupo_categoria(categoria):
    """El inventario de la base: alimentos, salud, higiene, limpieza, roperia o merchandising (categorias.py)."""
    return categorias.grupo(categoria)


class CustomLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    # Limita intentos por IP (la tasa 'login' se define en settings.py)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request):
        usuario_input = (request.data.get('usuario') or request.data.get('username') or '').strip()
        clave_input = (request.data.get('clave') or request.data.get('password') or '').strip()

        if not usuario_input or not clave_input:
            return Response({'error': 'Usuario y contraseña requeridos'}, status=400)

        docs, status_code = get_documents_by_type('usuario', con_secretos=True)
        if status_code != 200 or not isinstance(docs, list):
            return Response({'error': 'Error al consultar la base de datos'}, status=500)

        user_doc = None
        for doc in docs:
            u_name = doc.get('usuario') or doc.get('username') or ''
            if u_name.lower() == usuario_input.lower():
                user_doc = doc
                break

        # Siempre se ejecuta check_password (aunque no exista el usuario)
        real_hash = (user_doc.get('clave') or user_doc.get('password') or '') if user_doc else ''
        password_ok = check_password(clave_input, real_hash or DUMMY_HASH) and bool(real_hash)

        # Mismo mensaje para "no existe" y "contraseña incorrecta"
        if not user_doc or not password_ok:
            return Response({'error': 'Credenciales inválidas'}, status=401)

        if not user_doc.get('activo', True):
            return Response({'error': 'Esta cuenta se encuentra desactivada'}, status=401)

        rol_final = user_doc.get('rol', 'Usuario')

        # ultimo acceso (si no se puede guardar, igual se entra)
        actualizar_con_reintento(user_doc['_id'], 'usuario', lambda doc: {'ultimoAcceso': _ahora()})

        refresh = RefreshToken()
        refresh['user_id'] = user_doc.get('_id') or user_doc.get('id')
        refresh['username'] = usuario_input
        refresh['rol'] = rol_final

        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'usuario': {
                'id': user_doc.get('_id') or user_doc.get('id'),
                'nombre': user_doc.get('nombre', usuario_input),
                # el usuario como esta guardado (no como se tecleo: 'Admin' y 'admin' son la misma cuenta)
                'usuario': user_doc.get('usuario') or user_doc.get('username') or usuario_input,
                'rol': rol_final,
                'area': user_doc.get('area', ''),
            }
        }, status=200)


class RenovarTokenView(APIView):
    """Renueva la sesion revisando en CouchDB que el usuario siga activo.
    (la vista de simplejwt busca al usuario en la tabla de Django y falla)"""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        try:
            refresh = RefreshToken(str(request.data.get('refresh', '')))
        except TokenError:
            return Response({'error': 'La sesión venció'}, status=401)

        doc, status_code = get_document_by_id(refresh.get('user_id'), 'usuario')
        if status_code in (400, 404):
            return Response({'error': 'Usuario no encontrado'}, status=401)
        if status_code != 200:
            return Response({'error': 'Servicio no disponible'}, status=503)
        if not doc.get('activo', True):
            return Response({'error': 'Esta cuenta se encuentra desactivada'}, status=401)

        # token nuevo con el rol actual
        refresh['rol'] = doc.get('rol', 'Usuario')
        refresh.set_jti()
        refresh.set_exp()
        refresh.set_iat()

        return Response({'access': str(refresh.access_token), 'refresh': str(refresh)}, status=200)


class MiCuentaView(APIView):
    """Datos actuales de quien inició sesión: si un admin le cambió el rol,
    la pantalla se actualiza sin volver a entrar."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        doc, status_code = get_document_by_id(request.user.id, 'usuario')
        if status_code != 200:
            return Response(doc, status=status_code)
        return Response({
            'id': doc['_id'],
            'nombre': doc.get('nombre', ''),
            'usuario': doc.get('usuario') or doc.get('username') or '',
            'rol': doc.get('rol', 'Usuario'),
            'area': doc.get('area', ''),
        }, status=200)


class InventarioListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        data, status_code = get_documents_by_type('producto')
        return Response(data, status=status_code)

    def post(self, request):
        datos = request.data

        try:
            minimo = _numero(datos, 'stock_minimo' if 'stock_minimo' in datos else 'minimo')
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)

        categoria = grupo_categoria(datos.get('categoria'))
        if categoria == merch.CATEGORIA:
            return self._crear_merch(datos, minimo)
        doc_data = {
            'tipo': 'producto',
            'nombre': ' '.join(str(datos.get('nombre', '')).split())[:60],
            'categoria': categoria,
            # nace sin stock: lo que entra se registra con un ingreso (movimientos/)
            'cantidad': 0,
            'unidad': datos.get('unidad', 'unidades'),
            'stock_minimo': minimo,
            'codigo': datos.get('codigo', ''),
            'codigosBarras': datos.get('codigosBarras', []),
            'lotes': [],
            'almacen': datos.get('almacen', datos.get('ubicacion', '')),
            'envase': datos.get('envase', None),
            'contenido': datos.get('contenido', None),
            'medida': datos.get('medida', None),
            'unidos': datos.get('unidos', [])
        }

        try:
            doc_data['subcategoria'] = categorias.subcategoria(categoria, datos.get('subcategoria'))
        except ValueError as e:
            return Response({'error': str(e)}, status=400)

        if categoria == 'roperia':
            # la prenda y su talla; el nombre sale de ellas ("Polo talla M"), asi Tallas las encuentra
            try:
                prenda = categorias.prenda_desde(datos)
            except ValueError as e:
                return Response({'error': str(e)}, status=400)
            doc_data.update(prenda, nombre=categorias.nombre_prenda(prenda),
                            unidad=categorias.unidad_prenda(prenda['prenda'], datos.get('unidad')),
                            envase=None, contenido=None, medida=None)

        if not doc_data['nombre']:
            return Response({'error': 'El nombre del producto es obligatorio'}, status=400)

        return _crear_unico(doc_data, categoria)

    def _crear_merch(self, datos, minimo):
        try:
            campos = merch.producto_desde(datos)
        except merch.DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        doc_data = {
            'tipo': 'producto',
            'categoria': merch.CATEGORIA,
            'cantidad': 0,
            'stock_minimo': minimo,
            'codigo': str(datos.get('codigo') or campos['nombre'][:2])[:4].upper(),
            'codigosBarras': datos.get('codigosBarras', []) if isinstance(datos.get('codigosBarras'), list) else [],
            'lotes': [],
            'unidos': [],
            **campos,
        }
        # ya hay uno con ese nombre pero de otra presentacion (otro tamaño del panetón): el nuevo lleva
        # la presentacion en el nombre para distinguirlos. Si es la misma, es un repetido (409 en _crear_unico)
        repetido = _producto_con_nombre(merch.CATEGORIA, doc_data['nombre'])
        if repetido and merch.con_presentacion(doc_data) and repetido.get('presentacion') != doc_data['presentacion']:
            doc_data['nombre'] = merch.con_presentacion(doc_data)
            if len(doc_data['nombre']) > merch.LARGO_NOMBRE:
                return Response({'error': f"Con su presentación el nombre quedaría \"{doc_data['nombre']}\", que es muy largo: acórtalo"}, status=400)
        return _crear_unico(doc_data, merch.CATEGORIA)


def _crear_unico(doc_data, categoria):
    repetido = _producto_con_nombre(categoria, doc_data['nombre'])
    if repetido is False:
        return Response({'error': 'Error al consultar la base de datos'}, status=503)
    if repetido:
        return Response({'error': f"Ya existe \"{repetido['nombre']}\": elígelo en vez de crearlo otra vez"}, status=409)

    # identificador fijo: si dos personas lo crean a la vez, CouchDB deja solo uno
    data, status_code = create_document(doc_data, f"producto:{categoria}:{slug(doc_data['nombre'])}")
    if status_code == 409:
        return Response({'error': f"Ya existe \"{doc_data['nombre']}\" (otra persona lo acaba de crear)"}, status=409)
    return Response(data, status=status_code)


def _producto_con_nombre(categoria, nombre, excepto=None):
    """El producto de esa categoria con el mismo nombre (sin importar tildes ni mayusculas), None si no hay, False si fallo."""
    productos, status_code = get_documents_by_type('producto')
    if status_code != 200:
        return False
    buscado = slug(nombre)
    for p in productos:
        if p['_id'] != excepto and grupo_categoria(p.get('categoria')) == categoria and slug(p.get('nombre')) == buscado:
            return p
    return None


class InventarioDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, doc_id):
        data, status_code = get_document_by_id(doc_id, 'producto')
        return Response(data, status=status_code)

    def put(self, request, doc_id):
        # Solo campos de producto permitidos (nunca el stock); el resto del documento se conserva
        doc_data = _solo_campos(request.data, CAMPOS_PRODUCTO)

        try:
            for campo in ('stock_minimo', 'minimo'):
                if campo in doc_data:
                    doc_data[campo] = _numero(doc_data, campo)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)

        if 'nombre' in doc_data:
            doc_data['nombre'] = ' '.join(str(doc_data['nombre']).split())[:60]
            actual, status_code = get_document_by_id(doc_id, 'producto')
            if status_code != 200:
                return Response(actual, status=status_code)
            repetido = _producto_con_nombre(grupo_categoria(actual.get('categoria')), doc_data['nombre'], excepto=doc_id)
            if repetido:
                return Response({'error': f"Ya existe otro producto llamado \"{repetido['nombre']}\""}, status=409)

        def cambiar(doc):
            if not merch.es_merch(doc):
                if 'subcategoria' not in request.data:
                    return doc_data
                try:
                    sub = categorias.subcategoria(grupo_categoria(doc.get('categoria')), request.data['subcategoria'])
                except ValueError as e:
                    raise DatoInvalido(str(e))
                return {**doc_data, 'subcategoria': sub}
            try:
                return {**doc_data, **merch.cambios_producto(doc, request.data)}
            except merch.DatoInvalido as e:
                raise DatoInvalido(str(e))

        # sobre la version actual: si se cruza con un movimiento, se reintenta (no se pisa el stock)
        try:
            data, status_code = actualizar_con_reintento(doc_id, 'producto', cambiar)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        return Response(data, status=status_code)

    def delete(self, request, doc_id):
        if getattr(request.user, 'rol', None) != 'Administrador':
            return Response({'error': 'Solo administradores pueden eliminar productos'}, status=403)

        rev = request.query_params.get('_rev') or request.data.get('_rev')
        if not rev:
            return Response({"error": "Se requiere '_rev' para eliminar"}, status=400)

        data, status_code = delete_document(doc_id, rev, 'producto')
        return Response(data, status=status_code)


class HistorialListCreateView(APIView):
    """Solo lectura: los movimientos se crean en movimientos/ junto con el cambio de stock."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        data, status_code = get_documents_by_type('movimiento')
        return Response(data, status=status_code)


def _telefono(valor):
    valor = ' '.join(str(valor or '').split())[:20]
    if not valor:
        return ''
    digitos = sum(c.isdigit() for c in valor)
    if not all(c.isdigit() or c in ' +-()' for c in valor) or not 6 <= digitos <= 15:
        raise DatoInvalido('El número de contacto debe tener entre 6 y 15 dígitos')
    return valor


class PersonasListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    tipo = 'donador'
    nombre = 'donador'
    telefono_obligatorio = False

    def get(self, request):
        data, status_code = get_documents_by_type(self.tipo)
        if status_code == 404 and self.tipo != 'donador':
            return Response([], status=200)
        return Response(data, status=status_code)

    def post(self, request):
        datos = request.data

        doc_data = {
            'tipo': self.tipo,
            # primera letra de cada palabra en mayuscula
            'nombre': _nombre_donador(' '.join(str(datos.get('nombre') if isinstance(datos.get('nombre'), str) else '').split())[:60]),
            'telefono': datos.get('telefono', datos.get('contacto', '')),
            'contacto': datos.get('contacto', datos.get('telefono', '')),
            'email': datos.get('email', ''),
            'observaciones': ' '.join(str(datos.get('observaciones') or '').split())[:200],
            # Quién lo creó sale del token, no del cliente
            'creadoPor': getattr(request.user, 'nombre', ''),
            'creadoPorId': getattr(request.user, 'id', ''),
            'creado': datos.get('creado') or _ahora()
        }
        if not doc_data['nombre']:
            return Response({'error': f'El nombre del {self.nombre} es obligatorio'}, status=400)
        if self.tipo != 'donador':
            try:
                telefono = _telefono(doc_data['telefono'])
                if self.telefono_obligatorio and not telefono:
                    raise DatoInvalido('Falta el número de contacto')
                doc_data.update(telefono=telefono, contacto=telefono, email='',
                                creado=_fecha_iso(datos.get('creado')) or _ahora())
                if self.tipo == 'proveedor':
                    doc_data['ruc'] = _ruc(datos.get('ruc'))
            except DatoInvalido as e:
                return Response({'error': str(e)}, status=400)

        # los donadores viejos tienen otro tipo de identificador: se revisa el nombre
        existentes, status_code = get_documents_by_type(self.tipo)
        if status_code != 200:
            if status_code == 404:
                return Response({'error': 'Falta preparar la base de datos: corre "python manage.py setup_couch"'}, status=503)
            return Response(existentes, status=status_code)
        clave = slug(doc_data['nombre'])
        if any(slug(d.get('nombre')) == clave for d in existentes):
            return Response({'error': f"\"{doc_data['nombre']}\" ya está registrado"}, status=409)

        # identificador fijo: si dos personas lo crean a la vez, CouchDB deja solo uno
        data, status_code = create_document(doc_data, f'{self.tipo}:{clave}')
        if status_code == 409:
            return Response({'error': f"\"{doc_data['nombre']}\" ya está registrado (otra persona lo acaba de agregar)"}, status=409)
        return Response(data, status=status_code)


def _fecha_iso(valor):
    try:
        return datetime.fromisoformat(str(valor).replace('Z', '+00:00')).isoformat() if valor else None
    except ValueError:
        return None


def _ruc(valor):
    valor = str(valor or '').strip()
    if valor and not (valor.isdigit() and len(valor) == 11):
        raise DatoInvalido('El RUC tiene que tener 11 dígitos')
    return valor


class DonadoresListCreateView(PersonasListCreateView):
    tipo = 'donador'
    nombre = 'donador'


class ProveedoresListCreateView(PersonasListCreateView):
    tipo = 'proveedor'
    nombre = 'proveedor'
    telefono_obligatorio = True


class CompradoresListCreateView(PersonasListCreateView):
    tipo = 'comprador'
    nombre = 'comprador'


class UsuariosListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def get(self, request):
        # get_documents_by_type ya quita el hash 'clave' por defecto
        data, status_code = get_documents_by_type('usuario')
        if status_code == 200:
            principal = principal_id(data)
            data = [{**u, 'principal': u['_id'] == principal} for u in data]
        return Response(data, status=status_code)

    def post(self, request):
        doc_data = _solo_campos(request.data, CAMPOS_USUARIO)
        doc_data['tipo'] = 'usuario'
        doc_data['rol'] = doc_data.get('rol', 'Usuario')
        doc_data['activo'] = True
        if doc_data['rol'] not in ROLES:
            return Response({'error': 'Rol no válido'}, status=400)

        nombre_usuario, error_usuario = _leer_usuario(doc_data.get('usuario'))
        raw_password = str(request.data.get('clave') or request.data.get('password') or '').strip()

        if not nombre_usuario or not raw_password:
            return Response({'error': 'Usuario y contraseña son obligatorios'}, status=400)
        if error_usuario:
            return Response({'error': error_usuario}, status=400)
        error = _clave_invalida(raw_password)
        if error:
            return Response({'error': error}, status=400)
        doc_data['area'], error = _leer_area(doc_data.get('area'))
        if error:
            return Response({'error': error}, status=400)

        # Evitar usuarios duplicados (un duplicado podría "tapar" a otro en el login)
        existentes, status_code = get_documents_by_type('usuario')
        if status_code != 200:
            return Response(existentes, status=status_code)
        if any(_usuario_de(d) == nombre_usuario for d in existentes):
            return Response({'error': 'Ese usuario ya existe'}, status=409)

        doc_data['usuario'] = nombre_usuario
        if 'nombre' in doc_data:
            doc_data['nombre'] = _nombre_persona(doc_data['nombre'])
        doc_data['clave'] = make_password(raw_password)
        # quien y cuando la creo (sale del token, no del cliente)
        doc_data['creado'] = _ahora()
        doc_data['creadoPor'] = getattr(request.user, 'nombre', '')
        doc_data['creadoPorId'] = getattr(request.user, 'id', '')

        # identificador fijo: dos admins creando el mismo usuario a la vez -> CouchDB deja solo uno
        data, status_code = create_document(doc_data, f'usuario:{slug(nombre_usuario)}')
        if status_code == 409:
            # el identificador puede estar ocupado por una cuenta a la que despues le cambiaron el usuario
            # (el identificador no cambia). Si nadie tiene ese usuario, la nueva va con otro identificador
            existentes, status_code = get_documents_by_type('usuario')
            if status_code != 200:
                return Response(existentes, status=status_code)
            if any(_usuario_de(d) == nombre_usuario for d in existentes):
                return Response({'error': 'Ese usuario ya existe'}, status=409)
            data, status_code = create_document(doc_data, f'usuario:{slug(nombre_usuario)}-{uuid.uuid4().hex[:6]}')
        return Response(data, status=status_code)


class UsuarioDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]

    def put(self, request, doc_id):
        doc_data = _solo_campos(request.data, CAMPOS_EDITAR_USUARIO)

        if 'rol' in doc_data and doc_data['rol'] not in ROLES:
            return Response({'error': 'Rol no válido'}, status=400)
        if 'activo' in doc_data and not isinstance(doc_data['activo'], bool):
            return Response({'error': "'activo' debe ser verdadero o falso"}, status=400)

        # el admin no puede quitarse el rol ni desactivarse (se quedaria sin acceso)
        if str(doc_id) == str(request.user.id) and (
            doc_data.get('rol', 'Administrador') != 'Administrador' or doc_data.get('activo', True) is False
        ):
            return Response({'error': 'No puedes quitarte el rol ni desactivar tu propia cuenta'}, status=400)

        # la cuenta principal no la cambia nadie (su contraseña la cambia ella misma en auth/clave/)
        todos, status_code = get_documents_by_type('usuario')
        if status_code != 200:
            return Response(todos, status=status_code)
        # (solo su area la puede cambiar ella misma)
        solo_su_area = str(doc_id) == str(request.user.id) and set(request.data) <= {'area'}
        if str(doc_id) == str(principal_id(todos)) and not solo_su_area:
            return Response({'error': 'La cuenta principal no se puede modificar'}, status=403)
        cuenta = next((u for u in todos if str(u.get('_id')) == str(doc_id)), None)
        if cuenta is None:
            return Response({'error': 'No se encontró la cuenta'}, status=404)

        # el nombre es el que sale como responsable en el historial: no se cambia
        if 'nombre' in request.data and str(request.data['nombre'] or '').strip() != str(cuenta.get('nombre') or '').strip():
            return Response({'error': 'El nombre de la cuenta no se puede cambiar'}, status=400)

        # el usuario con el que se entra si: con las mismas reglas que al crear y sin repetirse
        if 'usuario' in doc_data:
            doc_data['usuario'], error = _leer_usuario(doc_data['usuario'])
            if error:
                return Response({'error': error}, status=400)
            if any(_usuario_de(u) == doc_data['usuario'] for u in todos if str(u.get('_id')) != str(doc_id)):
                return Response({'error': 'Ese usuario ya existe'}, status=409)
            if doc_data['usuario'] == _usuario_de(cuenta):
                del doc_data['usuario']

        if 'area' in doc_data:
            doc_data['area'], error = _leer_area(doc_data['area'])
            if error:
                return Response({'error': error}, status=400)

        # Solo se cambia la contraseña si llega una nueva (siempre se hashea);
        # si no llega, fusionar=True conserva el hash actual.
        nueva = str(request.data.get('clave') or request.data.get('password') or '').strip()
        if nueva:
            error = _clave_invalida(nueva)
            if error:
                return Response({'error': error}, status=400)
            doc_data['clave'] = make_password(nueva)

        # cambios de rol y de estado: quedan en la cuenta para la actividad de quien los hizo
        # valor: el rol nuevo, o si quedo activa
        # se calculan con la version actual (si dos admins cambian a la vez, se reintenta y no se pierde ninguno)
        def aplicar(actual):
            cambios = []
            if 'rol' in doc_data and doc_data['rol'] != actual.get('rol', 'Usuario'):
                cambios.append({'accion': 'rol', 'valor': doc_data['rol']})
            if 'activo' in doc_data and doc_data['activo'] != actual.get('activo', True):
                cambios.append({'accion': 'estado', 'valor': doc_data['activo']})
            if 'usuario' in doc_data and doc_data['usuario'] != _usuario_de(actual):
                cambios.append({'accion': 'usuario', 'valor': doc_data['usuario']})
            if 'area' in doc_data and doc_data['area'] != actual.get('area'):
                cambios.append({'accion': 'area', 'valor': doc_data['area']})
            if nueva:
                # la contraseña no se guarda en el registro, solo que se cambio
                cambios.append({'accion': 'clave', 'valor': True})
            if not cambios:
                return doc_data
            ahora = _ahora()
            nuevos = [{**c, 'quienId': request.user.id, 'quien': request.user.nombre, 'fecha': ahora} for c in cambios]
            return {**doc_data, 'cambios': (actual.get('cambios') or [])[-(MAX_CAMBIOS - len(nuevos)):] + nuevos}

        # sin el _rev del cliente: rol y estado se aplican sobre la version actual
        # (el login cambia 'ultimoAcceso' y con un _rev viejo daria conflicto)
        data, status_code = actualizar_con_reintento(doc_id, 'usuario', aplicar)
        if status_code in (200, 201):
            # que el cambio de rol o la desactivacion se note ya, no a los 30 s
            cache.delete(f"couch_user:{doc_id}")
        return Response(data, status=status_code)

class CambiarClaveView(APIView):
    """Cada uno cambia su propia contraseña sabiendo la actual (tambien la cuenta principal)."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request):
        actual = str(request.data.get('actual') or '')
        nueva = str(request.data.get('nueva') or '').strip()

        doc, status_code = get_document_con_secretos(request.user.id, 'usuario')
        if status_code != 200:
            return Response({'error': 'No se encontró tu cuenta'}, status=status_code)
        if not check_password(actual.strip(), doc.get('clave') or doc.get('password') or DUMMY_HASH):
            return Response({'error': 'La contraseña actual no es correcta'}, status=400)
        error = _clave_invalida(nueva)
        if error:
            return Response({'error': error}, status=400)

        data, status_code = actualizar_con_reintento(doc['_id'], 'usuario', lambda d: {'clave': make_password(nueva)})
        if status_code not in (200, 201):
            return Response(data, status=status_code)
        return Response({'ok': True}, status=200)


class CambiarUsuarioView(APIView):
    """Cada uno cambia su propio usuario (con el que entra) sabiendo su contraseña.
    El nombre de la cuenta no cambia: es el que sale como responsable en el historial."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request):
        clave = str(request.data.get('clave') or '')
        nuevo, error = _leer_usuario(request.data.get('usuario'))

        doc, status_code = get_document_con_secretos(request.user.id, 'usuario')
        if status_code != 200:
            return Response({'error': 'No se encontró tu cuenta'}, status=status_code)
        if not check_password(clave.strip(), doc.get('clave') or doc.get('password') or DUMMY_HASH):
            return Response({'error': 'La contraseña no es correcta'}, status=400)
        if error:
            return Response({'error': error}, status=400)
        if nuevo == _usuario_de(doc):
            return Response({'error': 'Ese ya es tu usuario'}, status=400)

        todos, status_code = get_documents_by_type('usuario')
        if status_code != 200:
            return Response(todos, status=status_code)
        if any(_usuario_de(u) == nuevo for u in todos if str(u.get('_id')) != str(doc['_id'])):
            return Response({'error': 'Ese usuario ya existe'}, status=409)

        # queda en sus cambios (sale en su actividad)
        def aplicar(actual):
            cambio = {'accion': 'usuario', 'valor': nuevo, 'quienId': request.user.id, 'quien': request.user.nombre, 'fecha': _ahora()}
            return {'usuario': nuevo, 'cambios': (actual.get('cambios') or [])[-(MAX_CAMBIOS - 1):] + [cambio]}

        data, status_code = actualizar_con_reintento(doc['_id'], 'usuario', aplicar)
        if status_code not in (200, 201):
            return Response(data, status=status_code)
        cache.delete(f"couch_user:{doc['_id']}")
        return Response({'ok': True, 'usuario': nuevo}, status=200)


# ---------- Ropería > Tallas: la talla de cada residente ----------
# Con esto la app calcula que prendas faltan o sobran (y que pedir en donaciones).
# Los nombres los ingresa el hogar desde la app: nunca van en el codigo.
LARGO_TALLA = categorias.LARGO_TALLA
LARGO_TIPO = 30


def _residente_desde(datos):
    """Campos validados de un residente. Lanza DatoInvalido con el mensaje para la pantalla."""
    def talla(campo):
        return categorias.texto(datos.get(campo), LARGO_TALLA).upper()

    doc = {
        # nombres y apellidos completos; la app muestra el primer nombre y el primer apellido (categorias.nombre_corto)
        'nombre': nombre_propio(categorias.texto(datos.get('nombre'), 60)),
        'apellidos': categorias.apellidos_propios(categorias.texto(datos.get('apellidos'), 60)),
        'casa': nombre_propio(categorias.texto(datos.get('casa'), 30)),
        'polo': talla('polo'),
        'poloTipo': categorias.texto(datos.get('poloTipo'), LARGO_TIPO).lower(),
        'pantalon': talla('pantalon'),
        'pantalonTipo': categorias.texto(datos.get('pantalonTipo'), LARGO_TIPO).lower(),
        # vacio = no usa (o no requiere) esa prenda
        'calzado': talla('calzado'),
        'calzadoTipo': categorias.texto(datos.get('calzadoTipo'), LARGO_TIPO).lower(),
        'nota': categorias.texto(datos.get('nota'), 100),
    }
    if not doc['nombre']:
        raise DatoInvalido('Falta el nombre')
    if not doc['apellidos']:
        raise DatoInvalido('Faltan los apellidos')
    if not doc['casa']:
        raise DatoInvalido('Falta el grupo')
    return doc


def _completo(doc):
    """'Mateo Alejandro Quispe Mamani' (para reconocer al mismo niño)."""
    return f"{doc.get('nombre') or ''} {doc.get('apellidos') or ''}".strip()


def _prendas_desde(datos, que):
    """{'polo': 2} -> solo las prendas que se cuentan, enteras de 0 a 99. Lanza DatoInvalido."""
    if datos is None:
        return {}
    if not isinstance(datos, dict):
        raise DatoInvalido(f'{que} no es válido')
    cuantas = {}
    for prenda in categorias.PRENDAS_POR_NINO:
        n = datos.get(prenda)
        if n is None:
            continue
        if isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= 99:
            raise DatoInvalido(f'{que}: pon un número entero de 0 a 99')
        cuantas[prenda] = n
    return cuantas


def _residente_repetido(doc, excepto=None):
    """El que ya tiene ese nombre completo en esa casa (en casas distintas puede repetirse). False si fallo."""
    existentes, status_code = get_documents_by_type('residente')
    if status_code == 404:
        return None
    if status_code != 200:
        return False
    clave = (slug(_completo(doc)), slug(doc['casa']))
    return next((d for d in existentes if d['_id'] != excepto and (slug(_completo(d)), slug(d.get('casa'))) == clave), None)


class ResidentesListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        data, status_code = get_documents_by_type('residente')
        # base todavia sin preparar: lista vacia (la app sigue funcionando)
        if status_code == 404:
            return Response([], status=200)
        return Response(data, status=status_code)

    def post(self, request):
        try:
            doc = _residente_desde(request.data)
            doc['tiene'] = {**dict.fromkeys(categorias.PRENDAS_POR_NINO, 0), **_prendas_desde(request.data.get('tiene'), 'Cuántas tiene')}
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        repetido = _residente_repetido(doc)
        if repetido is False:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        if repetido:
            return Response({'error': f"{_completo(doc)} ya está en {doc['casa']}"}, status=409)
        doc.update(tipo='residente', creadoPor=getattr(request.user, 'nombre', ''), creado=_ahora())
        data, status_code = create_document(doc, f"residente:{slug(doc['casa'])}:{slug(_completo(doc))}")
        if status_code == 404:
            return Response({'error': 'Falta preparar la base de datos: corre "python manage.py setup_couch"'}, status=503)
        if status_code == 409:
            return Response({'error': f"{_completo(doc)} ya está en {doc['casa']} (otra persona lo acaba de agregar)"}, status=409)
        return Response(data, status=status_code)


class ResidenteDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def put(self, request, doc_id):
        try:
            cambios = _residente_desde(request.data)
            tiene = _prendas_desde(request.data.get('tiene'), 'Cuántas tiene')
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        repetido = _residente_repetido(cambios, excepto=doc_id)
        if repetido is False:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        if repetido:
            return Response({'error': f"{_completo(cambios)} ya está en {cambios['casa']}"}, status=409)

        def cambiar(doc):
            # la ropa de la talla anterior ya no le queda: empieza de 0 (si no se dijo cuantas tiene)
            # lo que no se cambio aqui se deja: pudo sumarse una entrega mientras se editaba
            crecio = {p: 0 for p in categorias.PRENDAS_POR_NINO if doc.get(p) and doc[p] != cambios[p]}
            return {**cambios, 'tiene': {**(doc.get('tiene') or {}), **crecio, **tiene}}

        data, status_code = actualizar_con_reintento(doc_id, 'residente', cambiar)
        return Response(data, status=status_code)

    def patch(self, request, doc_id):
        """Solo el nombre y el grupo (desde el historial clínico): las tallas no se tocan."""
        try:
            datos = _residente_desde(request.data)
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        cambios = {c: datos[c] for c in ('nombre', 'apellidos', 'casa')}
        repetido = _residente_repetido(cambios, excepto=doc_id)
        if repetido is False:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        if repetido:
            return Response({'error': f"{_completo(cambios)} ya está en {cambios['casa']}"}, status=409)
        data, status_code = actualizar_con_reintento(doc_id, 'residente', lambda doc: cambios)
        return Response(data, status=status_code)

    def delete(self, request, doc_id):
        if getattr(request.user, 'rol', None) != 'Administrador':
            return Response({'error': 'Solo administradores pueden quitar a alguien de Tallas'}, status=403)
        rev = request.query_params.get('_rev') or request.data.get('_rev')
        if not rev:
            return Response({'error': "Se requiere '_rev' para eliminar"}, status=400)
        # sin el niño, su historial clinico quedaria sin dueño
        con_historial = clinica.tiene_historial(doc_id)
        if con_historial is None:
            return Response({'error': 'Error al consultar la base de datos'}, status=503)
        if con_historial:
            return Response({'error': 'Tiene historial clínico: no se puede quitar'}, status=409)
        data, status_code = delete_document(doc_id, rev, 'residente')
        return Response(data, status=status_code)


# cuantas prendas debe tener cada niño: un solo documento para todo el hogar
MINIMOS_ID = 'minimos:roperia'


class MinimosRoperiaView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        doc, status_code = get_document_by_id(MINIMOS_ID, 'minimos')
        if status_code not in (200, 404):
            return Response(doc, status=status_code)
        guardados = doc if status_code == 200 else {}
        return Response({p: guardados.get(p, n) for p, n in categorias.MINIMOS_INICIALES.items()})

    def put(self, request):
        if getattr(request.user, 'rol', None) != 'Administrador':
            return Response({'error': 'Solo administradores pueden cambiar el mínimo por niño'}, status=403)
        try:
            minimos = _prendas_desde(dict(request.data), 'El mínimo')
        except DatoInvalido as e:
            return Response({'error': str(e)}, status=400)
        if set(minimos) != set(categorias.PRENDAS_POR_NINO):
            return Response({'error': 'Falta el mínimo de una prenda'}, status=400)
        data, status_code = actualizar_con_reintento(MINIMOS_ID, 'minimos', lambda doc: minimos)
        if status_code == 404:
            data, status_code = create_document({'tipo': 'minimos', **minimos}, MINIMOS_ID)
            if status_code == 409:  # otra persona lo acaba de crear
                data, status_code = actualizar_con_reintento(MINIMOS_ID, 'minimos', lambda doc: minimos)
        if status_code not in (200, 201):
            return Response({'error': 'No se pudo guardar el mínimo: vuelve a intentarlo'}, status=503)
        return Response(minimos)
