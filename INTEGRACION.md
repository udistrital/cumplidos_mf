# INTEGRACION.md

Documento de reconciliación del ecosistema Single-SPA para la migración de
`cumplidos_cliente` → `cumplidos_mf`.

Construido a partir de la lectura directa del código de `core_mf_cliente`,
`sga_cliente_root`, `gestion_contractual_root_mf`, `seguimiento-comision`,
`solicitud-comision` y `lineamientos_oas/single_spa/`, y actualizado con la
experiencia de integración real de las semanas 9 a 12.

> **Estado del documento**: actualizado en la semana 12. Las secciones 1, 3, 4,
> 7 y 8 cambiaron de forma sustancial respecto a la versión anterior: el Root ya
> existe, el patrón de montaje cambió, y el entorno de desarrollo se resolvió de
> una manera que no estaba prevista.

---

## 1. Inventario de repos

| Repo | Tipo | Rol en este proyecto |
|---|---|---|
| `cumplidos_mf` | Angular 22 + single-spa | **El microfrontend que se construye.** Código de producción. |
| `cumplidos_root_mf` | Root single-spa (webpack) | **El Root propio del módulo**, creado en la semana 9. Orquesta la carga. Solo local por ahora. |
| `core_mf_cliente` | Angular 17 + single-spa | Core compartido. **Se consume desplegado**, no se modifica ni se ejecuta localmente. |
| `cumplidos_mid` | Go / Beego | API de orquestación. Se ejecuta localmente contra el CRUD local. No se modifica. |
| `cumplidos_crud` | Go / Beego | API de datos. Se ejecuta localmente contra la base de pruebas. No se modifica. |
| `cumplidos_cliente` | AngularJS 1.7 | Sistema actual. Fuente de verdad del comportamiento a replicar. |
| `propuestas-interfaz` | Angular 21 (sandbox) | Prototipo validado con las áreas usuarias. **Especificación funcional y visual**, no código de producción. |
| `gestion_contractual_root_mf` | Root single-spa | Root del dominio contractual. Se usó como plantilla para crear el Root propio; ya no participa. |
| `seguimiento-comision`, `solicitud-comision` | Angular 20 + single-spa | Microfrontends de referencia del dominio académico. Útiles para el patrón de autenticación; **sus convenciones de UI no aplican** (ver sección 5). |
| `lineamientos_oas` | Documentación | Lineamientos oficiales de la oficina. |

### El Root del módulo

`cumplidos_root_mf` se creó en la semana 9 replicando la estructura de
`gestion_contractual_root_mf`. La revisión de cómo el Core resuelve la identidad
visual de cada sistema mostró que **no hace falta modificar el Core**: el logo se
toma del servidor institucional según el nombre de aplicación que el Root
informa, los colores vienen de la hoja de estilos que el Root enlaza, y el pie de
página es común a todos los sistemas de la oficina.

El Root vive por ahora solo en el entorno local, sin repositorio remoto. La
publicación depende de que la oficina facilite un repositorio institucional.

---

## 2. Cómo recibe un microfrontend hijo el contexto de autenticación

### Respuesta corta: por `localStorage`, no por props de single-spa

```
IdP (WSO2) → OAuth2 implicit → hash de URL con id_token / access_token
     ↓
core_mf_cliente / ImplicitAutenticationService.init(TOKEN)
     ↓ parsea el hash → llama a AUTENTICACION_MID → enriquece con rol y documento
     ↓
localStorage:
  'id_token'      → JWT en bruto
  'access_token'  → token para las APIs
  'expires_in'    → vigencia en segundos
  'expires_at'    → fecha de expiración
  'state'         → nonce anti-CSRF
  'user'          → btoa(JSON.stringify({ user: payload, userService: { role, documento, … } }))
  'persona_id'    → identificador cifrado del tercero
     ↓
El microfrontend hijo lee localStorage mediante utils/auth.util.ts:
  getToken()          → access_token
  getRolesUsuario()   → user.userService.role
  getDocumento()      → user.userService.documento
  getCorreoSesion()   → user.user.email
  getNombreUsuario()  → user.user.nombre
```

Estas funciones ya están implementadas en `cumplidos_mf` (`src/app/utils/auth.util.ts`)
como funciones puras, no como servicio, y el token se inyecta automáticamente en
cada petición mediante un interceptor funcional.

### Qué son entonces los props de single-spa

Sirven únicamente para pasar el objeto `environment` del Root al Core: URLs de
servicios, configuración de OAuth, nombre de aplicación y clave del menú. Los
microfrontends hijos **no reciben props**; leen el `localStorage` que el Core ya
llenó.

### Evento de cierre de sesión

El Core escucha `window.addEventListener('cerrar-sesion-mf', …)`. Un
microfrontend hijo puede disparar ese evento para pedirle al Core que cierre la
sesión. Es el único canal activo de comunicación entre ambos, además del
`localStorage`.

---

## 3. Relación entre el Root, el Core y el microfrontend

### El Core es agnóstico al Root, con una salvedad

El código del Core no menciona ningún Root concreto. Funciona con cualquiera que
cumpla el contrato: servir en la URL registrada como `REDIRECT_URL` del cliente
OAuth, y pasarle el `environment` como prop.

La salvedad es que el Core queda acoplado a la URL del Root por el
`REDIRECT_URL`: un mismo despliegue del Core no puede servir a dos Roots en URLs
distintas al mismo tiempo.

### Qué define la identidad visual del módulo

| Elemento | De dónde sale | ¿Configurable desde el Root? |
|---|---|---|
| Logo del encabezado | Servidor de recursos institucional, según el nombre de aplicación | Sí |
| Colores del encabezado, menú y pie | Variables CSS de la hoja de estilos que enlaza el Root | Sí |
| Menú lateral | Servicio de configuración institucional, según los roles y la clave de aplicación | Sí |
| Logo, textos y datos de contacto del pie | Fijos en el código del Core | No, y es igual para todos los sistemas |

La conclusión práctica es que el módulo de Cumplidos se identifica visualmente
sin tocar el Core. El logo del módulo ya está publicado en el servidor
institucional y la hoja de estilos es la misma que usa el sistema actual.

### Patrón de montaje

El Root monta el microfrontend **sin prefijo de ruta**, es decir, está activo en
todas las URL y es el router interno de Angular el que decide qué vista mostrar.
Esto difiere del patrón que documentan los lineamientos, donde cada microfrontend
cuelga de un `<route path="…">`.

La razón es que el módulo de Cumplidos es el único contenido de este Root: no hay
otros microfrontends con los que repartirse las rutas, y sin prefijo las URL
quedan más limpias y coinciden con las que se registran en el menú institucional.
Si en el futuro este Root alojara más microfrontends, habría que introducir el
prefijo y reescribir las rutas del menú.

---

## 4. Entorno de desarrollo

Esta sección reemplaza por completo a la anterior, que describía un montaje que
en la práctica no era viable.

### El problema que se encontró

El sistema actual no separa ambientes por URL de API. Sus tres archivos de
configuración (desarrollo, pruebas y producción) apuntan al mismo dominio del
gateway institucional. Lo único que cambia entre pruebas y producción es el
cliente de OAuth, la URL de redirección y el destino de las notificaciones.

Es decir: un desarrollador que copie la configuración de pruebas y ejecute una
operación de escritura está escribiendo en producción.

### La solución adoptada

La separación de ambientes sí existe, pero un nivel más abajo: hay un servidor de
base de datos de pruebas independiente del de producción. Por eso el entorno de
desarrollo se montó así:

```
Navegador  →  Root local (4200)
                 ├── Core        → consumido desplegado (ambiente de pruebas)
                 └── cumplidos_mf (4210)
                        ├── cumplidos_mid local  (8101)
                        │      ├── cumplidos_crud local (8100) → base de pruebas
                        │      └── servicios externos (lectura)
                        └── cumplidos_crud local (8100) → base de pruebas
```

Las dos APIs del módulo se ejecutan localmente, con el CRUD apuntando a la base
de pruebas. Así **toda escritura del módulo queda confinada al ambiente de
pruebas por construcción**, no por disciplina.

Los servicios externos que el MID consulta (contratos, proveedores, información
financiera) son de solo lectura desde nuestro punto de vista, y se resuelven
contra las direcciones internas de pruebas donde existen.

### Consideraciones sobre la base de pruebas

La base de pruebas contiene datos reales migrados desde producción: más de
veinticinco mil pagos aprobados, con documentos y nombres de personas reales. No
es un conjunto de datos sintético. De ahí dos reglas:

1. Contra la base solo se consulta. Toda escritura pasa por el CRUD, nunca por un
   cliente SQL directo.
2. Las capturas de pantalla que se incluyan en documentación deben ocultar
   documentos de identidad y nombres.

### Puertos

| Componente | Puerto |
|---|---|
| Root del módulo | 4200 |
| Sandbox de prototipos | 4204 |
| `cumplidos_mf` | 4210 |
| `cumplidos_crud` local | 8100 |
| `cumplidos_mid` local | 8101 |

### Política de seguridad de contenido (CSP) del Root — añadidos de desarrollo

El Root define la CSP en `src/index.ejs`. La directiva base permite `https:` y
`*.portaloas.udistrital.edu.co`, lo que cubre los servicios de producción y
el gateway de pruebas.

**Añadido solo para desarrollo**: `http://pruebasapi.intranetoas.udistrital.edu.co:8094`
(URL directa del servicio `documento_crud` en VPN). Esta URL es `http` plano y no
pasa por el gateway, por eso no encaja en ninguna regla base. En producción,
`documento_crud` se consume a través del gateway (`*.portaloas.udistrital.edu.co`)
y no requiere esta entrada.

Si se sube `index.ejs` a un Root de producción, esta entrada puede eliminarse sin
romper nada.

### Nota sobre el servidor de desarrollo

El servidor de desarrollo necesita devolver el `index.html` para cualquier ruta
profunda; de lo contrario, al abrir directamente una URL con parámetros devuelve
un 404 del propio servidor y Angular nunca llega a cargar. Dentro del Root esto
no se nota, porque es el Root quien sirve la página.

---

## 5. Convenciones: en qué se aparta este módulo de los de referencia

Los microfrontends de comisiones son la mejor referencia disponible para el
patrón de autenticación y para el ciclo de vida de single-spa. **No lo son para
la interfaz.**

| Aspecto | Comisiones | Cumplidos | Motivo |
|---|---|---|---|
| Componentes | Con NgModule | Autónomos | Es el modelo vigente en Angular 21 |
| Estado local | RxJS | Señales | Más simple y es el modelo recomendado |
| Biblioteca de interfaz | Angular Material | Solo Tailwind y HTML | Decisión tomada en el prototipo y validada con las áreas usuarias |
| Tablas | Componente genérico con configuración | Componente propio del módulo | Construido y validado en el prototipo |
| Diálogos | SweetAlert2 y notificaciones de Material | Diálogo propio | Evita dos dependencias para un caso simple |
| Traducciones | Biblioteca de internacionalización | Sin traducciones | El sistema actual es monolingüe y no se solicitó |

La dirección de interfaz fue aprobada por la directora de pasantía y validada con
la Oficina de Contratación. Lo que se traslada a `cumplidos_mf` es ese prototipo,
no el patrón de comisiones.

Lo que sí se hereda de comisiones:

- La lectura de sesión desde `localStorage` con funciones puras.
- El punto de entrada de single-spa y el componente vacío para la ruta comodín.
- La idea de un único punto donde se inyecta el token.

---

## 6. Flujo de datos en ejecución

```
┌──────────────────────────────────────────────────────────┐
│  cumplidos_root_mf (4200)                                │
│    environment ──props──► Core                           │
│    microfrontend-layout: el módulo se monta sin prefijo  │
└──────────────────────────────────────────────────────────┘
          │                               │
          │ props.environment             │ (montado siempre)
          ▼                               ▼
┌──────────────────────┐      ┌──────────────────────────────┐
│  Core (desplegado)   │      │  cumplidos_mf (4210)         │
│   inicia OAuth       │      │   auth.util.ts lee la sesión │
│   escribe la sesión  │      │   interceptor añade el token │
│   en localStorage ───┼──────┼──► servicios → MID y CRUD    │
│   dibuja encabezado, │      │                              │
│   menú y pie         │      │                              │
└──────────────────────┘      └──────────────────────────────┘
```

---

## 7. Asuntos abiertos

| # | Asunto | Estado |
|---|---|---|
| G1 | Root del módulo | **Resuelto.** Creado en la semana 9. Pendiente de publicarse en un repositorio institucional. |
| G2 | Puerto del microfrontend | **Resuelto.** 4210. |
| G3 | Nombre del microfrontend en single-spa | **Resuelto.** |
| G4 | Guardas de ruta reales | **Pendiente.** Las de comisiones no sirven de ejemplo: están sin implementar. Deben escribirse desde cero en este módulo. |
| G5 | Roles del dominio contractual en el token | **Pendiente de verificar** con el usuario de prueba, una vez tenga los cuatro roles asignados. |
| G6 | Filtro de roles del Core | **Resuelto.** La variable que compara contra la lista de roles académicos no se usa; el permiso es siempre verdadero y, además, el Core y los microfrontends hijos ocupan contenedores independientes. |
| G7 | El flujo implícito de OAuth está en desuso | **Pendiente**, fuera del alcance de esta pasantía. Es una decisión de la oficina sobre el Core. |
| G8 | Acceso de pruebas al servicio de contratos | **Pendiente.** Sin él no se pueden listar los contratos de un contratista, que es el punto de entrada del flujo. |
| G9 | Rama de integración de `cumplidos_mid` sin funcionar | **Reportado a la oficina.** Un cambio de diciembre de 2025 eliminó el registro de rutas; la rama no responde a ninguna petición. Producción no está afectada porque se despliega desde otra rama. |
| G10 | Identificadores de estado inconsistentes | **Resuelto por convención.** Los identificadores numéricos de la base de pruebas no coinciden con los de las migraciones. El código nunca debe usarlos: siempre se resuelve por el código de abreviación. |

---

## 8. Resumen

1. **Autenticación**: el Core escribe la sesión en `localStorage` y el módulo la
   lee. No hay props ni bus de mensajes para esto.

2. **Identidad visual**: se define por completo desde el Root. El Core no se
   modifica.

3. **Ambiente**: la separación de pruebas y producción no existe en las URL de
   las APIs. Se resuelve ejecutando las dos APIs del módulo localmente, con la
   base de pruebas detrás.

4. **Convenciones**: este módulo se aparta deliberadamente de los
   microfrontends de comisiones en todo lo relativo a interfaz. La referencia es
   el prototipo validado.

5. **Lo que sigue bloqueado**: el acceso de pruebas al servicio de contratos. Sin
   él funcionan el informe de gestión, el historial de estados y la consulta de
   documentos, pero no las tres bandejas que sirven de punto de entrada.

---

## 9. Menú institucional — configuración del servicio de configuración

El menú lateral que el Core renderiza se obtiene en tiempo real del endpoint:

```
GET {configuracion_crud_api}/v1/menu_opcion_padre/ArbolMenus/{rol}/{appMenu}
```

La clave `appMenu` que usa el Root es **`CUMPLIDOS_MF`** (campo `appMenu` en
`cumplidos_root_mf/src/environments/environment.ts`). La clave que usa el
sistema legado (`cumplidos_cliente`) es **`contratistas`**.

**Estado al 2026-11-22:**
- Aplicación `CUMPLIDOS_MF` creada → **Id 144**, Alias `cumplidos`,
  Dominio `https://cumplidos.portaloas.udistrital.edu.co`.
- Árbol de opciones registrado (ver tabla abajo). Faltan las asignaciones de
  perfil/rol — `ArbolMenus/{ROL}/CUMPLIDOS_MF` sigue devolviendo `[]` hasta que
  se configuren manualmente en la herramienta web del servicio.

> **Regla de operación:** consultar el servicio de configuración es libre.
> Crear, modificar o eliminar aplicaciones, opciones de menú o perfiles
> requiere petición explícita del responsable del proyecto para un cambio
> concreto.

---

### Menú del sistema legado — clave `contratistas`

Estos son los ítems activos obtenidos directamente de la API con token
(verificados el 2026-11-21). Las URLs son relativas a la raíz de la aplicación.

| Id | Nombre de la opción | URL configurada | Rol que la ve | Padre | Id padre |
|---|---|---|---|---|---|
| 188 | Seguimiento y Control | *(sin URL — es categoría)* | todos | *(raíz)* | — |
| 191 | Seguimiento Técnico | *(sin URL — es categoría)* | todos | Seguimiento y Control | 188 |
| 236 | Carga soportes | `seguimientoycontrol/tecnico/carga_documentos_contratista` | CONTRATISTA | Seguimiento Técnico | 191 |
| 241 | Aprobación Informe | `seguimientoycontrol/tecnico/aprobacion_supervisor` | SUPERVISOR | Seguimiento Técnico | 191 |
| 945 | Parametrización fechas | `seguimientoycontrol/supervisor/parametrizacion_fechas` | SUPERVISOR | Seguimiento Técnico | 191 |
| 1226 | Estado e historico de cumplidos | `seguimientoycontrol/tecnico/historico_pagos` | SUPERVISOR, ORDENADOR_DEL_GASTO | Seguimiento Técnico | 191 |
| 242 | Aprobación pago contratistas | `seguimientoycontrol/tecnico/aprobacion_ordenador` | ORDENADOR_DEL_GASTO | Seguimiento Técnico | 191 |
| 1086 | Revisión y Reversión | *(sin URL — es categoría)* | ORDENADOR_DEL_GASTO | Seguimiento Técnico | 191 |
| 1087 | Consulta contratos aprobados | `seguimientoycontrol/tecnico/reversion_cumplidos_aprobados` | ORDENADOR_DEL_GASTO | Revisión y Reversión | 1086 |

---

### Opciones registradas bajo `CUMPLIDOS_MF` (2026-11-22)

Árbol completo. Las asignaciones de perfil/rol pendientes — hacerlas en la
herramienta web. Hasta entonces `ArbolMenus/{ROL}/CUMPLIDOS_MF` devuelve `[]`.

| Id opción | Id padre | Nombre | URL | Descripción |
|---|---|---|---|---|
| **1668** | *(raíz)* | Seguimiento y Control | *(ninguna)* | Modulo para el seguimiento y control de cumplidos |
| **1669** | 1668 | Seguimiento Técnico | *(ninguna)* | Submódulo que permite realizar la gestión sobre el seguimiento y el control financiero de contratos |
| **1670** | 1669 | Solicitud de cumplidos | `gestion-contratista/contratos` | Consulta de contratos y radicación de soportes para la solicitud del cumplido mensual |
| **1671** | 1669 | Aprobación Informe | `gestion-supervisor/bandeja` | Aprobación o rechazo de las solicitudes de cumplido radicadas por los contratistas |
| **1672** | 1669 | Aprobación pago contratistas | `gestion-ordenador/bandeja` | Aprobación o rechazo final de los cumplidos avalados por el supervisor |
| **1673** | 1669 | Consulta contratos aprobados | `gestion-ordenador/reversion` | Opcion para consultar y revertir cumplidos aprobados |
| **1674** | 1669 | Parametrización fechas | `parametrizacion-fechas` | parametrizacion de fechas carga cumplidos |
| **1675** | 1669 | Estado e historico de cumplidos | `historico` | Menu para consultar el estado y el historico de las solicitudes de pagos teniendo en cuenta varios filtros |
| **1676** | 1669 | Cumplidos aprobados por ordenador del gasto | `cumplidos-aprobados` | Opcion para ver los cumplidos aprobados |

Ids `menu_opcion_padre` (relaciones): 1352–1359.

Para deshacer: `DELETE /v1/menu_opcion/{Id}` y `DELETE /v1/menu_opcion_padre/{Id}`
para cada fila, en orden inverso (hijos primero, contenedores al final).

Para asignar perfiles: usar la herramienta web — sección "Perfiles" >
"Opciones de menú" > seleccionar rol y marcar las opciones que debe ver.

Verificar con la API (una vez asignados los perfiles):
```bash
curl -H "Authorization: Bearer {token}" \
  "https://autenticacion.portaloas.udistrital.edu.co/apioas/configuracion_crud_api/v1/menu_opcion_padre/ArbolMenus/CONTRATISTA/CUMPLIDOS_MF"
```
