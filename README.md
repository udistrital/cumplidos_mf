# cumplidos_mf

Cliente para la gestión, registro, actualización y consulta de novedades. Este proyecto está desarrollado con Angular.

## Especificaciones Técnicas


### Variables de Entorno
```bash
# Does not apply
```

## Ejecución del Proyecto

Este proyecto es parte de una infraestructura de microfrontend implementada con la librería Single-SPA. Para ejecutarlo correctamente, es necesario levantar dos aplicaciones independientes: el **Root** y el **Core**.

### Root

El Root contiene la lógica de Argo

### Pasos para la Ejecución del Root

1. Clonar el repositorio del Root:

   ```bash
   git clone https://github.com/udistrital/gestion_contractual_root_mf
   ```

2. Acceder al directorio del repositorio clonado:

   ```bash
   cd gestion_contractual_root_mf
   ```

3. Instalar las dependencias:

   ```bash
   npm install
   ```

4. Iniciar el Root:
   ```bash
   npm start
   ```

### Core

El Core contiene componentes generales que construyen el layout y administran aspectos como la autenticación.

### Pasos para la Ejecución del Core

1. Clonar el repositorio del Core:

   ```bash
   git clone https://github.com/udistrital/core_mf_cliente
   ```

2. Acceder al directorio del repositorio clonado:

   ```bash
   cd core_mf_cliente
   ```

3. Instalar las dependencias:

   ```bash
   npm install
   ```

4. Iniciar el Core:

   ```bash
   npm start
   ```

### novedades_mf

Microcliente de gestion de novedades

### Pasos para la Ejecución de novedades_mf

1. Clonar el repositorio:

   ```bash
   git clone https://github.com/udistrital/cumplidos_mf
   ```

2. Acceder al directorio del repositorio clonado:

   ```bash
   cd cumplidos_mf
   ```

3. Instalar las dependencias:

   ```bash
   npm install
   ```

4. Iniciar usuario_mf:

   ```bash
   npm start
   ```

Con estos pasos, se tendrán las partes mínimas necesarias para ejecutar el proyecto en un entorno local.

## Ejecución Dockerfile

```bash
# Does not apply
```

## Ejecución docker-compose

```bash
# Does not apply
```

## Ejecución Pruebas

```bash
# Developing
```

## Estado CI

```bash
# Developing
```
|
## Entorno local de desarrollo (Angular 21 + single-spa)

Puerto: `4210`. Requiere backends locales:
- `cumplidos_crud` en `:8100`
- `cumplidos_mid` en `:8101`

### Modos de ejecución

| Comando | Entry point | Cuándo usarlo |
|---|---|---|
| `npm start` | `src/main.ts` | Desarrollo suelto — abre `http://localhost:4210` directamente en el browser, sin Root ni single-spa |
| `npm run serve:single-spa` | `src/main.single-spa.ts` | Integrado en el Root — el MF expone `bootstrap/mount/unmount` y es orquestado por `cumplidos_root_mf` |

```bash
npm install

# Modo suelto (desarrollo normal)
npm start
# Abrir: http://localhost:4210/gestion-contratista/contratos

# Modo single-spa (integración con Root)
npm run serve:single-spa
# Luego levantar cumplidos_root_mf en :4200 y registrar el MF con import map override
```

Para probar integrado en el Root (`cumplidos_root_mf` en `:4200`), registrar el MF con deployUrl `http://localhost:4210/` e import map override `@udistrital/cumplidos-mf → http://localhost:4210/main.js`.

## Licencia

[This file is part of cumplidos_mf](LICENSE)

cumplidos_mf is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (atSara Sampaio your option) any later version.

auditoria_plan_mejoramiento_usuario_mf is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with novedades_mf. If not, see https://www.gnu.org/licenses/.
