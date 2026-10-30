# DIAGNOSTICO_ARQUITECTURA.md

Diagnóstico técnico y arquitectura objetivo para `cumplidos_mf`.

Construido a partir de `MIGRATION_MAP.md` e `INTEGRACION.md`, del prototipo
validado en `propuestas-interfaz`, y de la verificación directa contra el código
y los datos reales de los backends durante las semanas 9 a 12.

> **Estado del documento**: actualizado en la semana 12. La sección 2
> (arquitectura objetivo) se reescribió por completo: la versión anterior
> proponía heredar las convenciones de los microfrontends de comisiones, y el
> prototipo que se validó con las áreas usuarias sigue un camino distinto que fue
> aprobado. La sección 5 ya no tiene bloqueantes abiertos de diseño.

---

## 1. Diagnóstico del sistema actual

### Qué hace el módulo

`cumplidos_cliente` (AngularJS 1.7) gestiona los cumplidos mensuales de los
contratistas: el contratista carga sus soportes de pago, el supervisor los revisa
y da el visto bueno, y el ordenador del gasto aprueba el pago. El sistema también
permite revertir aprobaciones, consultar el histórico y parametrizar las ventanas
de carga por dependencia.

### Pila tecnológica

| Componente | Tecnología | Estado |
|---|---|---|
| Marco de trabajo | AngularJS 1.7.9 con enrutamiento clásico | Sin soporte desde 2021 |
| Interfaz | Bootstrap 3.2, Angular Material 1.1, Font Awesome 4.7 | Obsoleto |
| Tablas | `ui-grid` 4.6 | Sin mantenimiento |
| Construcción | Grunt y Bower | Reemplazados por la herramienta de línea de comandos de Angular |
| Documentos PDF | Derivación interna de `pdfmake` | No publicada |
| Autenticación | Flujo implícito manual | En desuso en la especificación vigente |

### Inventario funcional

Nueve vistas de negocio:

| Controlador | Rol | Función |
|---|---|---|
| Carga de documentos | Contratista | Lista contratos, crea el pago mensual y sube los soportes |
| Informe y certificado | Contratista | Formulario del informe de gestión y generación del certificado |
| Aprobación del supervisor | Supervisor | Revisa, aprueba o rechaza; genera la certificación en lote |
| Parametrización de fechas | Supervisor | Define las ventanas de carga por mes, año y dependencia |
| Aprobación del ordenador | Ordenador del gasto | Aprueba de forma individual o masiva; rechaza |
| Reversión de aprobados | Ordenador del gasto | Revierte aprobaciones recientes |
| Histórico | Supervisor, ordenador, control interno | Búsqueda con filtros, línea de tiempo y descarga comprimida |
| Cumplidos aprobados | Todos | Consulta de solo lectura de los pagos aprobados |
| Pantallas de shell | Todos | Inicio, información y notificaciones |

### Limitaciones estructurales

1. **Capa de servicios duplicada**: quince servicios son copias del mismo
   envoltorio con distinta URL base. Cualquier cambio en la autenticación o en el
   manejo de errores obliga a editar los quince.

2. **Autenticación como objeto monolítico**: un solo servicio mezcla el parseo de
   la URL, el temporizador de expiración, las llamadas al servicio de
   autenticación y la escritura en el almacenamiento del navegador.

3. **Manipulación directa del documento con jQuery**, incompatible con la
   detección de cambios de Angular moderno.

4. **Guardas de ruta casi inexistentes**: ocho de nueve rutas controlan el acceso
   con lógica dentro del propio controlador.

5. **Particularidades del backend que el frontend absorbe**:
   - La respuesta sin resultados llega como un arreglo con un objeto vacío, no
     como nulo ni como arreglo vacío.
   - Los campos de cargo y documento del ejecutor se recortan a 69 caracteres por
     una restricción del esquema.
   - Los identificadores numéricos de los estados no son estables entre
     ambientes (ver sección 5).

---

## 2. Arquitectura objetivo

### Principio de partida

El prototipo de `propuestas-interfaz` es la especificación funcional y visual de
`cumplidos_mf`. Fue validado con la Oficina de Contratación y con el liderazgo de
funcionamiento, y las correcciones que surgieron ya están incorporadas. Lo que se
traslada al proyecto de producción es ese prototipo, pantalla por pantalla,
conforme cada una se conecta a datos reales.

No se traslada en bloque. Cada pantalla pasa cuando su backend está disponible y
verificado.

### Convenciones

Aprobadas por la directora de pasantía. Se apartan de las de los microfrontends
de comisiones, y esa diferencia es deliberada (ver `INTEGRACION.md`, sección 5).

- **Componentes autónomos**, sin módulos. Cada componente declara lo que importa.
- **Señales** como mecanismo de estado local, en lugar de flujos observables.
- **Tailwind** como único sistema de estilos. Sin Angular Material, sin Bootstrap.
- **Componentes propios** para tabla, chip de estado, diálogo de confirmación,
  desplegables, panel de soportes y estado vacío, todos ya construidos y
  validados en el prototipo.
- **Paleta institucional** del subsistema, con el color primario del módulo
  reservado para botones de acción y el indicador de pestaña activa.
- **Sin encabezado propio de página**: el Core aporta el encabezado con el nombre
  del sistema y los datos del usuario. Las pantallas empiezan directamente en su
  contenido.
- **Sin traducciones**: el sistema actual es monolingüe y no se solicitó.

### Estructura de carpetas

```
src/
├── app/
│   ├── _guards/            auth.guard.ts, role.guard.ts
│   ├── empty-route/        componente vacío para la ruta comodín
│   ├── gestion-contratista/
│   │   ├── contratos/
│   │   ├── solicitudes/
│   │   ├── detalle-soporte/
│   │   └── informe/
│   ├── gestion-supervisor/
│   │   └── bandeja/
│   ├── gestion-ordenador/
│   │   ├── bandeja/
│   │   └── reversion/
│   ├── historico/
│   ├── cumplidos-aprobados/
│   ├── parametrizacion-fechas/
│   ├── landing/
│   ├── services/           cumplidos-mid, cumplidos-crud y los que se añadan
│   ├── shared/             componentes y constantes compartidas
│   ├── models/             tipos del dominio
│   └── utils/              auth.util, api.util, interceptor
├── environments/
└── main.single-spa.ts
```

Los servicios se añaden cuando una pantalla los necesita, no por adelantado. Cada
servicio expone solo los métodos que se usan.

### Capas

| Capa | Dónde vive | Responsabilidad |
|---|---|---|
| Presentación | Carpetas de pantalla y `shared/` | Componentes, plantillas y estilos |
| Aplicación | `_guards/`, servicios de diálogo | Control de acceso y realimentación al usuario |
| Dominio | `models/`, `utils/auth.util.ts` | Tipos, máquina de estados, lectura de sesión |
| Infraestructura | `services/`, `utils/api.util.ts`, interceptor | Comunicación con los backends y normalización de respuestas |

### Inventario de pantallas

Once pantallas, todas construidas y validadas en el prototipo:

| Pantalla | Ruta | Roles |
|---|---|---|
| Selector de rol | `landing` (raíz) | Todos |
| Listado de contratos | `gestion-contratista/contratos` | Contratista |
| Solicitudes de un contrato | `gestion-contratista/contratos/:numeroContrato/solicitudes` | Contratista |
| Detalle y carga de soportes | `gestion-contratista/detalle-soporte/:pagoMensualId` | Contratista |
| Informe de gestión | `gestion-contratista/informe/:pagoMensualId` | Contratista |
| Revisión de cumplidos | `gestion-supervisor/bandeja` | Supervisor, ordenador |
| Bandeja del ordenador | `gestion-ordenador/bandeja` | Ordenador |
| Reversión de aprobación | `gestion-ordenador/reversion` | Ordenador |
| Histórico | `historico` | Supervisor, ordenador, control interno |
| Cumplidos aprobados | `cumplidos-aprobados` | Ordenador, control interno |
| Parametrización de fechas | `parametrizacion-fechas` | Supervisor, ordenador |

El reparto por rol es el de la pantalla selectora del prototipo, y es el mismo
que se registró en el menú institucional.

### Diferencias respecto al sistema actual

Las decisiones de estructura que se apartan del sistema actual, todas validadas:

- La carga de documentos, que en el sistema actual es una sola ruta con paneles
  que se alternan, se divide en tres pantallas encadenadas: contratos,
  solicitudes y detalle.
- El informe de gestión es una pantalla propia con su parámetro de ruta, igual
  que en el sistema actual, pero con el formulario reorganizado en dos niveles de
  acordeón.
- La revisión del supervisor y la aprobación del ordenador resuelven el detalle
  en un panel lateral, no en una pantalla aparte, porque el trabajo de esos roles
  es de revisión en serie y navegar a otra ruta por cada registro rompe el ritmo.
- La consulta de cumplidos aprobados es una pantalla independiente del histórico,
  por tener audiencia, filtros y origen de datos distintos.

---

## 3. Flujo operativo

### Máquina de estados

```
CD  (creado por el contratista)
 └──► PRS  (pendiente de revisión del supervisor)
        ├──► AS  (aprobado por el supervisor)
        │      ├──► AP  (aprobado para pago)
        │      │      └──► RO  (revertido por el ordenador)
        │      └──► RO  (rechazado por el ordenador)
        └──► RS  (rechazado por el supervisor)
               └──► PRS  (el contratista corrige y reenvía)
```

Toda transición sigue tres pasos: consultar el estado destino por su código de
abreviación, componer el cuerpo con los datos de auditoría del ejecutor, y
actualizar el pago mensual. Los campos de cargo y documento del ejecutor se
recortan a 69 caracteres.

**Regla de implementación**: nunca se usa el identificador numérico del estado.
Siempre se resuelve por su código. En la base de pruebas los identificadores no
coinciden con los de las migraciones, y el sistema actual tiene al menos un sitio
donde el identificador está fijo en el código, lo que constituye una falla latente.

### Trámite 1 — Carga de soportes (contratista)

1. Se obtiene el documento del usuario de la sesión.
2. Se consultan sus contratos vigentes.
3. Si no existe un pago mensual para ese contrato y mes, se crea en estado inicial.
4. Por cada soporte: se convierte el archivo, se sube al gestor documental y se
   registra como soporte del pago.
5. Opcionalmente se completa el informe de gestión y se genera el certificado.
6. Se envía a revisión, lo que cambia el estado y notifica al supervisor.

### Trámite 2 — Revisión del supervisor

1. Se consultan los cumplidos pendientes de su revisión.
2. Se abre el detalle: documentos adjuntos e informe de gestión.
3. Aprueba o rechaza, con observación obligatoria en el rechazo.
4. Aparte, puede emitir la certificación en lote por dependencia y rubro, y
   parametrizar las ventanas de carga.

### Trámite 3 — Aprobación del ordenador

1. Se consultan los cumplidos aprobados por el supervisor, con paginación.
2. Aprueba de forma individual o masiva, o rechaza.
3. La aprobación masiva tiene un endpoint propio en la API de orquestación; el
   sistema actual no lo usa y llama directamente a la API de datos.

### Trámite 4 — Reversión

Se consultan los aprobados recientes revertibles y se revierte el seleccionado.
La restricción temporal la aplica el backend; el frontend solo la informa.

### Trámite 5 — Histórico

Búsqueda con filtros combinables, línea de tiempo de estados y descarga
comprimida de los soportes. El origen de las dependencias disponibles depende del
rol.

### Trámite 6 — Parametrización de fechas

Operaciones directas sobre las ventanas de carga por dependencia, mes y año. La
dependencia se resuelve automáticamente a partir del supervisor. Se añadió la
hora de apertura y cierre, que el modelo de datos admite porque las columnas
guardan fecha y hora.

---

## 4. Integración y autenticación

`cumplidos_mf` no implementa ningún flujo de autenticación. El Core lo gestiona
por completo y el módulo consume la sesión desde el almacenamiento del navegador.
El detalle está en `INTEGRACION.md`, secciones 2 y 3.

### Lo que aporta el Core

| Qué | Cómo se consume |
|---|---|
| Token | Se inyecta automáticamente en cada petición mediante el interceptor |
| Roles | Determinan el rol efectivo y el acceso a cada pantalla |
| Documento del usuario | Es el parámetro de la mayoría de los endpoints |
| Correo | Para las notificaciones |
| Encabezado, menú y pie | Los dibuja el Core; el módulo no los incluye |

### Guardas de ruta

Deben escribirse desde cero. Las de los microfrontends de comisiones están sin
implementar y no sirven de ejemplo.

- La guarda de sesión verifica que exista un token y que no haya expirado.
- La guarda de rol compara el rol efectivo con los que declare la ruta.

Mientras el acceso por rol no esté implementado, cualquier ruta es alcanzable
escribiendo su dirección. Es una limitación conocida del prototipo que debe
cerrarse antes de desplegar.

### Qué dependencias tiene cada pantalla

La API de orquestación resuelve por su cuenta casi todos los datos externos. Esto
simplifica el frontend respecto al sistema actual, que consulta varios backends
directamente. Tres mejoras concretas disponibles:

- Las dependencias de supervisor y de ordenador llegan en una sola consulta.
- El informe de gestión se crea y actualiza a través de la API de orquestación,
  que mantiene la cascada de actividades.
- La aprobación masiva tiene su propio endpoint.

Lo que el frontend sigue llamando por separado: la subida y el borrado de
documentos en el gestor documental, y la consulta de observaciones de documentos.

---

## 5. Asuntos abiertos

### 5.1 Acceso de pruebas al servicio de contratos

Es el único bloqueo activo. Sin él no se pueden listar los contratos de un
contratista, que es el punto de entrada de las tres bandejas. Está solicitado a
la oficina.

Mientras tanto funcionan con datos reales: el informe de gestión, el historial de
estados, la consulta de documentos de un pago, la validación de periodo de carga
y la aprobación masiva.

### 5.2 Preguntas al área funcional

De las siete preguntas que se plantearon en la versión anterior, la posición
acordada con la directora de pasantía es no intervenir el comportamiento heredado
que nadie puede explicar hoy, para no eliminar algo cuyo propósito se desconoce.
El alcance de la pasantía es el frontend; las APIs no se modifican.

| Pregunta | Posición |
|---|---|
| Clave de navegación por contrato | Se mantiene la combinación de disponibilidad y vigencia que usa el sistema actual |
| Informe de gestión: ¿documento o formulario? | Formulario, como el código vigente |
| Ventana de reversión | La controla el backend; el frontend solo informa |
| Significado del estado final | Sin resolver; no afecta la implementación |
| Tipo de contrato fijo en el código | Se replica el comportamiento actual, señalado con un comentario |
| Estado heredado del flujo de docentes | Existe en la base pero no pertenece a este flujo; se ignora |
| Edición del informe según el estado | Editable solo en creado y rechazado, como se validó en el prototipo |

### 5.3 Identificadores de estado

Los identificadores numéricos de los estados difieren entre las migraciones y la
base de pruebas. El código del módulo nunca debe usarlos: siempre resuelve por el
código de abreviación. Queda como regla permanente.

### 5.4 Guardas de acceso

Pendientes de implementar. Ver sección 4.

### 5.5 Publicación del Root

El Root del módulo existe solo en el entorno local. Su publicación depende de que
la oficina facilite un repositorio institucional. Además hereda archivos de
configuración de despliegue del Root que se usó como plantilla, que hay que
revisar antes de publicarlo.

---

## 6. Correspondencia entre el sistema actual y el nuevo

| Vista actual | Pantalla nueva | Decisión |
|---|---|---|
| Carga de documentos | Contratos, solicitudes y detalle de soporte | Dividida en tres |
| Informe y certificado | Informe de gestión | Pantalla propia |
| Aprobación del supervisor | Revisión de cumplidos | Una pantalla con panel lateral |
| Parametrización de fechas | Parametrización de fechas | Equivalente |
| Aprobación del ordenador | Bandeja del ordenador | Una pantalla con panel lateral |
| Reversión de aprobados | Reversión de aprobación | Equivalente |
| Histórico | Histórico | Equivalente |
| Cumplidos aprobados | Cumplidos aprobados | Equivalente |
| Pantallas de shell | — | Eliminadas; las aporta el Core |
| — | Selector de rol | Nueva; facilita la demostración y las pruebas |

La pantalla selectora de rol es una ayuda del prototipo. Cuando el acceso por rol
esté implementado y el menú institucional en funcionamiento, hay que decidir si
se conserva: el menú ya muestra a cada usuario lo que le corresponde, y tener dos
formas de navegar puede confundir.
