# CLAUDE.md

Microfrontend Angular 20 + Single-SPA para la gestión de cumplidos de contratistas
en Universidad Distrital (registro, revisión y aprobación de documentos mensuales de
pago). Reemplaza `cumplidos_cliente` (AngularJS 1.7).

Sistema de dominio: **contractual/compras** — distinto del dominio académico (SGA).
Roles de negocio: `CONTRATISTA`, `SUPERVISOR`, `ORDENADOR_DEL_GASTO`, `CONTROL_INTERNO`.

> **Estado**: proyecto nuevo, en fase de planificación. Ver documentos de análisis abajo.

---

## Documentos relacionados

Cada vez que se genere un archivo `.md` nuevo de hallazgos o análisis en este repo,
agregar una entrada en esta tabla.

| Archivo | Qué contiene | Cuándo consultarlo |
|---|---|---|
| `MIGRATION_MAP.md` | Inventario completo del legacy AngularJS: controladores, servicios, rutas, mapa de dependencias Bower→Angular, patrones a abstraer y decisiones de arquitectura (sección 6, con varios puntos ya resueltos). | Antes de implementar cualquier componente; es la fuente de verdad del dominio de negocio. |
| `INTEGRACION.md` | Análisis del ecosistema Single-SPA: mecanismo de auth vía localStorage, contrato del Core, estructura del Root, qué necesita este MF para registrarse, y gaps/blockers identificados (sección 7). | Antes de tocar single-spa, guards, auth, comunicación entre MFs, o configuración del Root. |
| `DIAGNOSTICO_ARQUITECTURA.md` | Diagnóstico del legacy, arquitectura objetivo por capas (estructura de carpetas, convenciones, servicios), flujo operativo de los 6 trámites (máquina de estados incluida), contrato de integración con el Core, decisiones pendientes, e **inventario de interfaces** (§ 6): tabla de correspondencia 9 vistas legacy → 11 páginas nuevas con las decisiones de fusión/división y los dos casos resueltos (`informe` como sub-página propia; `cumplidos-aprobados` como página nueva). | Punto de partida de cualquier sesión de implementación o diseño de UI; consolida MIGRATION_MAP e INTEGRACION en un único documento de referencia rápida. |

---

## Referencias de patrones

Los MFs hermanos de la misma oficina son la fuente canónica de convenciones reales.
Sus `CLAUDE.md` documentan las decisiones de arquitectura ya tomadas y las reglas
que Claude debe seguir al trabajar en proyectos de esta oficina.

### `../seguimiento-comision/CLAUDE.md` — referencia principal ⭐

El más completo (501 líneas). Cubre en detalle:

- **Estructura de carpetas** y separación `pages/` / `shared/` / `services/` / `managers/`
- **Patrón HTTP**: `RequestManager` con `setPath('SERVICE_KEY')` — nunca `HttpClient`
  directo; nunca `request.client(...)`
- **Auth**: `auth.util.ts` → `getToken()`, `getRolesUsuario()`, `getDocumento()`,
  `getCorreoSesion()`; roles leídos de `localStorage['user']` (base64 JSON escrito por
  el Core); `roles.model.ts → resolverRolEfectivo()` para el rol de mayor prioridad
- **i18n**: `@ngx-translate/core@15`; archivos `src/assets/i18n/{es,en}.json`;
  idioma vía cookie `lang` + `CustomEvent('lang')`
- **Styling**: Tailwind CSS + Angular Material MDC v3; no `::ng-deep`; overrides
  globales solo en `_sga-global.scss`
- **Entry point** Single-SPA: `src/main.single-spa.ts` → `bootstrap/mount/unmount`;
  selector raíz `<mf1 />`; `EmptyRouteComponent` para catch-all
- **Guards**: patrón `AuthGuard` / `RoleGuard` (con advertencia: en este repo tienen
  `// TODO` sin implementar — ver `MIGRATION_MAP.md` § 5.8)
- **Testing**, **errores HTTP**, **convenciones de commits**

### `../solicitud-comision/CLAUDE.md` — referencia secundaria

Similar a seguimiento-comision (423 líneas, fase 1 del mismo sistema de comisiones).
Útil para contrastar patrones y verificar consistencia entre fases. Si algo no está
claro en seguimiento-comision, consultar aquí como segunda opinión.
