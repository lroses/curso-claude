# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Resttek: plataforma de gestión de restaurantes. Monorepo con **npm workspaces** (`packages/*`): una API (`api`: Express 5 + TypeScript + SQLite) y tres apps Angular 21 (`web-admin`, `web-empleados`, `web-clientes`) más la librería `web-shared`. Node 22+. La documentación del proyecto está en español; los docs detallados están en `docs/arquitectura/` y `docs/dominio/`.

## Comandos

Todo se ejecuta desde la raíz:

```bash
npm install                 # instala todos los workspaces
npm run seed                # datos de prueba (idempotente, INSERT OR IGNORE); imprime credenciales
npm run dev:api             # API en :3000 (tsx watch); healthcheck: GET /health
npm run dev:admin           # :4200
npm run dev:empleados       # :4201
npm run dev:clientes        # :4202
npm test                    # solo tests de la API (vitest run)
```

- Test individual / watch (dentro de `packages/api`): `npx vitest run src/services/order.service.test.ts`, `npm run test:watch`; filtrar por nombre con `-t "texto"`.
- Los frontends solo tienen `ng build` (`npm run build -w @resttek/web-admin`); no hay tests ni linter configurados en ellos.
- Los frontends hacen proxy de `/api` a `localhost:3000` (`proxy.conf.json`). Login de prueba: la contraseña de cada usuario seed es su propio email (p. ej. `admin@resttek.com`).
- `web-shared` se consume desde el fuente (`main: src/index.ts`, sin build): tras cambiarlo hay que reiniciar el dev server del frontend.

## Arquitectura de la API (`packages/api`)

**Conviven dos estilos; hay que saber cuál aplica antes de tocar código:**

1. **Hexagonal + DDD** solo en `src/contexts/employee` (domain / application / infrastructure). `Employee` es la única entidad de dominio real (constructor privado + `create()`), con casos de uso de un solo método `execute()` y puertos con prefijo `I` (`IEmployeeRepository`). `src/contexts/shared` contiene `Email`, middlewares (`authenticate`, `authorize`) y `errorHandler`.
2. **Por capas** para `restaurant`, `dish`, `ingredient`, `order`, `table`: `models/` (interfaces planas + `normalizeX()`), `repositories/` (interfaz sin prefijo `I` + implementación Sqlite en el mismo fichero), `services/` (un servicio con varios métodos), `controllers/`, `routes/`. No hay entidades con comportamiento; la validación vive en servicios/modelos.

Detalles que requieren leer varios ficheros:

- **La composición de dependencias se hace en el propio fichero de rutas** (excepto `employee`, que usa `contexts/employee/infrastructure/http/dependencies.ts`). Los routers anidados bajo `/restaurants/:restaurantId/...` necesitan `Router({ mergeParams: true })`.
- Todas las rutas cuelgan de `/api/v1`, salvo `/health`. Hay rutas públicas (`/auth/*`, `/public/restaurants...`) para la app de clientes.
- **Los clientes son `Employee`** con `role='cliente'` y `restaurant_id=null`; no hay tabla de clientes. Roles: admin, manager, camarero, cocinero, cliente.
- **Pedidos:** una cantidad N se expande en N filas `order_items` con `quantity: 1` (estado por unidad). Las rutas de pedidos no usan `authorize()`.
- **Mesas:** `restaurant_tables` (estados `libre|ocupada|reservada`, código de reserva `RT-NNNN`). No hay `DELETE`. Rutas con `authenticate` → `authorize` → `restrictToOwnRestaurant` (admin y cliente pasan; manager y camarero solo su restaurante, si no `403 { error: 'Forbidden: Restaurant mismatch' }`); el cocinero no accede. `occupy` es atómico (`occupyIfStatus`). Ids del seed: `table-<restaurantId>-<número>`. Los pedidos aceptan `tableId` y devuelven `tableNumber`. Con `DB_PATH` se cambia el fichero de BD (no en `NODE_ENV=test`).
- **Errores:** `AppError` → errores en `errors/DomainErrors.ts`. El `errorHandler` deduce el HTTP por `error.name` (404 para los `*NotFoundError` listados allí y `InvalidReservationCodeError`, 409 `DuplicatedTableNumberError`/`TableNotAvailableError`, 401 `InvalidCredentialsError`, 400 el resto de `AppError`; cuerpo `{ error, message }`, mientras que los middlewares responden solo `{ error }` sin `message`). Un error nuevo de tipo "not found" debe añadirse a esa lista (`OrderNotFoundError` no está y `OrderController` hace su propio try/catch sin `next(error)`). `authenticate`/`authorize` responden directamente.
- **Path aliases** (`@config`, `@errors`, `@shared`, `@employee`, `@models`, `@repositories`, `@services`, `@controllers`, `@routes`, `@scripts`) en `tsconfig.json`; resueltos por `tsx` y `vite-tsconfig-paths` en tests. Los imports relativos/alias **llevan extensión `.js`** (ESM, `module: nodenext`). El tsconfig es muy estricto (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`).
- **BD:** `config/database.ts` exporta una instancia única `dbConfig` (wrapper promisificado de sqlite3). Las tablas se crean al arrancar (`CREATE TABLE IF NOT EXISTS`). Fichero `packages/api/resttek.db`; con `NODE_ENV=test` usa `:memory:`. Los repositorios mapean snake_case→camelCase con alias en el SQL.
- **Tests:** Vitest con `globals: true`, ficheros `*.test.ts` junto al código; mocks de repositorio en carpetas `mocks/`.

## Arquitectura del frontend

Angular 21: standalone components, signals, zoneless, guards/interceptors funcionales, lazy loading por rutas, iconos `lucide-angular`.

- `web-admin` (también `features/tables/`: CRUD de mesas sin borrado, solo admin) y `web-empleados` (mesas para camarero y gerente, no cocinero): por feature (`features/<f>/{pages,services,store,models}`). Patrón **Store**: servicio `providedIn: 'root'` con signals privadas (`_x`) expuestas con `asReadonly()`, que envuelve el service HTTP con `firstValueFrom` y gestiona `loading`/`error`; los componentes solo hablan con el store. `web-empleados` hace polling de pedidos cada 30 s (`OrderStore`).
- `web-clientes` **no sigue ese patrón**: modelos/servicios en `core/`, componentes sueltos que usan `.subscribe()` directamente y polling con `setInterval` (10 s / 5 s). El único store es `CartStore` (local).
- `@resttek/web-shared` (`packages/web-shared`): `API_URL` token, `AuthService`/`AuthStore`/`authGuard`, interceptors (Bearer y 401→login), componentes login/register, `styles/base.css` (design system) e imágenes.
- El filtrado por rol en `web-empleados` es solo de navegación; la autorización real está en `authorize()` de la API.

## Otros

- `scripts/seed-issues.sh` crea issues de GitHub desde `scripts/issues.json` (requiere `gh` y `jq`; ver `scripts/README.md`).
