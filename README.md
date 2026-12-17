# Mi dashboard

Versión Next.js del artefacto "Mi dashboard": finanzas, tarjetas en cuotas, presupuesto mensual, sueldo, compras y deseos, y modo Enfoque (tareas y pomodoro).

- **Next.js 16** (App Router) + React 19 + TypeScript
- **Postgres en Neon**, conectado desde el Marketplace de Vercel (es el reemplazo oficial de "Vercel Postgres")
- **Drizzle ORM** con tablas normalizadas y migraciones SQL versionadas en `drizzle/`
- **Auth.js v5** con inicio de sesión de Google; cada consulta filtra por el usuario de la sesión
- La interfaz y el CSS son los del artefacto, portados a componentes de React

## Estructura

```
src/
  app/
    page.tsx              Página principal: exige sesión y carga los datos del usuario
    login/page.tsx        Pantalla de acceso con Google
    actions.ts            Acciones del servidor (validadas con zod): todo lo que guarda o borra
    api/auth/[...nextauth] Rutas de Auth.js
    globals.css           Estilos (glassmorphism) del artefacto
  auth.ts                 Configuración de Auth.js + requireUserId()
  db/schema.ts            Esquema de tablas (Drizzle)
  db/index.ts             Cliente de Neon (driver HTTP serverless)
  lib/load-state.ts       Lee las tablas y arma el estado de la interfaz
  lib/calc.ts             Cálculos y formatos (cuotas, sueldo, presupuesto, tema)
  components/             Dashboard, Finanzas, Sueldo, Lista, Enfoque, Ajustes, FormModal, store
drizzle/                  Migraciones SQL generadas
```

### Tablas

| Tabla | Contenido |
|---|---|
| `user`, `account`, `session`, `verificationToken` | Auth.js |
| `user_settings` | Cotización, moneda del resumen, jornada semanal, duraciones del pomodoro, contador del día y colores del tema |
| `bank_account` | Cuentas bancarias y billeteras |
| `credit_card` → `card_purchase` | Tarjetas y sus consumos en cuotas |
| `debt`, `crypto_holding` | Deudas y cripto |
| `budget` → `budget_item` | Un presupuesto por mes (`AAAA-MM`) y sus costos |
| `salary` → `salary_extra` | Sueldos mensuales y sus ingresos extra |
| `wishlist_item` | Compras y deseos |
| `task` → `subtask` | Tareas del modo Enfoque |

Todas las tablas del dashboard tienen `user_id` con borrado en cascada. Los montos son `numeric` (exactos en la base) y se leen como `number` en JS.

## Puesta en marcha

### 1. Subir el código a GitHub

```bash
git init && git add . && git commit -m "Mi dashboard en Next.js"
git remote add origin git@github.com:TU_USUARIO/mi-dashboard.git
git push -u origin main
```

### 2. Crear el proyecto en Vercel

1. En [vercel.com/new](https://vercel.com/new) importá el repositorio. Vercel detecta Next.js solo.
2. Antes del primer deploy (o después, y redeployás): en el proyecto entrá a **Storage → Create Database → Neon**, elegí la región más cercana (por ejemplo `sa-east-1`, San Pablo) y conectala al proyecto. Esto agrega `DATABASE_URL` a las variables de entorno.

### 3. Crear las credenciales de Google

1. En [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Crear credenciales → ID de cliente de OAuth** → tipo **Aplicación web**.
2. **Orígenes de JavaScript autorizados**: `https://TU-PROYECTO.vercel.app` y `http://localhost:3000`.
3. **URI de redireccionamiento autorizados**:
   - `https://TU-PROYECTO.vercel.app/api/auth/callback/google`
   - `http://localhost:3000/api/auth/callback/google`
4. Si la pantalla de consentimiento queda en modo "Prueba", agregá tu correo como usuario de prueba.

### 4. Variables de entorno en Vercel

En **Settings → Environment Variables** cargá:

| Variable | Valor |
|---|---|
| `AUTH_SECRET` | Generalo con `npx auth secret` (o `openssl rand -base64 32`) |
| `AUTH_GOOGLE_ID` | El ID de cliente de Google |
| `AUTH_GOOGLE_SECRET` | El secreto de cliente de Google |
| `ALLOWED_EMAILS` | Tu correo (separá varios con coma). **Recomendado**: sin esto, cualquiera con una cuenta de Google podría crear su propio dashboard en tu instancia (no vería tus datos, pero usaría tu base). |
| `DATABASE_URL` | La pone la integración de Neon |

### 5. Deploy

Cada deploy ejecuta `vercel-build` = `drizzle-kit migrate && next build`: aplica las migraciones pendientes en Neon y después compila. No hace falta correr nada a mano.

## Desarrollo local

```bash
npm install
npx vercel link            # vincula la carpeta con el proyecto de Vercel
npx vercel env pull .env.local   # baja DATABASE_URL y las demás variables
npm run db:migrate         # crea las tablas (solo la primera vez o con migraciones nuevas)
npm run dev                # http://localhost:3000
```

Sin la CLI de Vercel: copiá `.env.example` a `.env.local` y completalo.

## Cambiar el esquema

1. Editá `src/db/schema.ts`.
2. `npm run db:generate -- --name descripcion_del_cambio` → crea un SQL nuevo en `drizzle/`.
3. Revisalo, commitealo y hacé push: el deploy lo aplica.

`npm run db:studio` abre Drizzle Studio para ver y editar los datos. También podés consultarlos desde el dashboard de Vercel (Storage → tu base de Neon).

## Cómo se guardan los cambios

La interfaz aplica cada cambio al instante (actualización optimista) y lo envía a una acción del servidor de `src/app/actions.ts`. Cada acción:

1. obtiene el usuario de la sesión (`requireUserId`), o falla si no hay sesión;
2. valida los datos con zod (montos, meses `AAAA-MM`, fechas, enlaces solo `http(s)`, neto ≤ bruto…);
3. escribe filtrando por `user_id`. Para consumos y subtareas, además verifica que la tarjeta o la tarea sean del usuario.

Los ids son UUID generados en el navegador, así la pantalla no espera al servidor. Si una acción falla, el texto de estado lo avisa y recargar la página muestra lo que quedó guardado.

## Diferencias con el artefacto

- Ya no hay modo de ejemplo ni `localStorage`: los datos viven en Postgres y se ven igual en la PC y en el celular.
- Los colores de **Ajustes** ahora se guardan en tu cuenta (antes quedaban en el navegador).
- El login con Google es real (Auth.js) en vez del botón de Google Identity del artefacto.
- Inicio, Panel y Calendario siguen vacíos, como en el original.

## API de la app Android

| Ruta | Para qué |
|---|---|
| `GET /conectar?challenge&state` | Pantalla que abre la app en el navegador para vincularse. Sin parámetros, lista los teléfonos conectados y permite desconectarlos |
| `POST /api/movil/autorizar` | Confirma la vinculación y vuelve a la app (`midashboard://conectar`) con un código que dura 2 minutos |
| `POST /api/movil/token` | Canjea `{ code, verifier }` por el token |
| `DELETE /api/movil/token` | Cierra la sesión de la app |
| `GET /api/movil/vencimientos` | Costos del presupuesto sin pagar y con fecha de vencimiento |
| `GET /api/movil/web` | Abre el dashboard dentro de la app con la sesión ya iniciada |

Las tres últimas usan `Authorization: Bearer <token>`. La vinculación usa PKCE: `challenge` es el SHA-256 en base64url del `verifier`. Cada pedido con token vuelve a comprobar `ALLOWED_EMAILS`. La tabla `mobile_device` solo guarda hashes.
