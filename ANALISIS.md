# Análisis completo — Imperio Barber Estudio (Base44)

**URL analizada:** `https://hopeful-imperio-barber-flow.base44.app/login?returnTo=%2F&from_url=%2F`
**App ID de Base44:** `6b049afbfb17c9d70fe09f9a`
**Fecha del análisis:** 27/12/2026

---

## 1. Identidad y metadatos

| Campo | Valor |
|---|---|
| Título | `Imperio Barber Estudio` |
| Descripción | `Gestión de agenda, clientes y servicios de Imperio Barber Estudio.` |
| Idioma | `es` (Español, Río de la Plata — `es-AR` para monedas y fechas) |
| Tema | `dark` por defecto (soporta `light`/`dark`/`system` vía `localStorage.theme`) |
| Theme color | `#FFFFFF` |
| Logo / favicon | `media.base44.com/images/public/6b049afbfb17c9d70fe09f9a/143399cff8803c945bb021e292f03cc6_logo.png` (guardado en `imagenes/logo.png`) |
| Tipografías | Outfit 600/700/800 (títulos), Inter 400/500/600/700 (cuerpo), JetBrains Mono 500/600 (números) |
| Stack | React + Vite + TanStack Router + TanStack Query + Tailwind CSS + Radix UI + Framer Motion + SDK `@base44/sdk` |

## 2. Paleta de colores (tokens CSS exactos)

Modo oscuro (`.dark`, activo por defecto):
- Fondo: `hsl(228 16% 6%)` ≈ `#0E1014`
- Card: `hsl(225 15% 10%)` ≈ `#15181D`
- Popover: `hsl(225 15% 15%)`
- Foreground: `#FFFFFF`
- Muted foreground: `hsl(218 12% 74%)`
- Border / Input: `hsl(225 15% 21%)`
- Primary (dorado ámbar): `hsl(38 92% 50%)` ≈ `#F59E0B`
- Destructive: `hsl(0 84% 60%)` ≈ `#EF4444`
- Radio: `0.5rem`

Modo claro (`:root`): fondo `#FFFFFF`, foreground `hsl(228 16% 8%)`, border `hsl(220 13% 91%)`, primary igual (`hsl(38 92% 50%)`).

Gráficos: chart-1 `38 92% 50%`, chart-2 `217 91% 60%`, chart-3 `160 84% 39%`, chart-4 `258 90% 66%`, chart-5 `0 84% 60%`.

## 3. Rutas y pantallas

| Ruta | Pantalla | Descripción |
|---|---|---|
| `/login` | Inicio de sesión | Welcome back / Log in to your account; Email, Password, Forgot password?, Log in, Continue with Google, Create one, MFA |
| `/register` | Registro | Crear cuenta con email y contraseña + verificación OTP |
| `/forgot-password` | Recuperar contraseña | Envío de enlace de reseteo |
| `/reset-password` | Restablecer contraseña | Nueva contraseña con `resetToken` |
| `/` | Dashboard | Resumen operativo del local |
| `/agenda` | Agenda | Vista día por barbero / vista semana, turnos, cobros, cliente del día |
| `/clientes` | Clientes | Base de clientes, búsqueda, teléfono, notas, último corte |
| `/servicios` | Servicios y Ofertas | Precios, duraciones, ofertas, activar/desactivar |
| `/caja` | Cierre de caja | Total recaudado, cortes, ticket promedio, pendientes, rendimiento por barbero y por medio de pago |
| `/configuracion` | Configuración | Datos del local, horarios, intervalo, equipo de barberos, eliminar cuenta |

Navegación: sidebar fija de 220 px en escritorio (`IMPERIO / Barber Estudio`), barra inferior de 6 botones en móvil (`Inicio, Agenda, Clientes, Servicios, Caja, Ajustes`).

## 4. Modelo de datos (entidades de Base44)

API: `/api/apps/6b049afbfb17c9d70fe09f9a/entities/<Entidad>` (métodos `list`, `filter`, `get`, `create`, `update`, `delete`, `count`).

### `Configuracion`
| Campo | Tipo | Valor por defecto en código |
|---|---|---|
| `nombre_local` | string | `Imperio Barber Estudio` |
| `apertura` | time | `09:00` |
| `cierre` | time | `21:00` |
| `intervalo_min` | number | `30` (mín 15, paso 15) |

### `Barbero`
| Campo | Tipo | Detalle |
|---|---|---|
| `nombre` | string | Ej. `Barbero 1` |
| `color_identificador` | string | Paleta: `#3B82F6`, `#10B981`, `#8B5CF6`, `#F59E0B`, `#EC4899`, `#06B6D4` |
| `activo` | boolean | `true` = aparece en agenda |
| `created_date` | date | Orden de listado |

### `Servicio`
| Campo | Tipo | Detalle |
|---|---|---|
| `nombre` | string | Ej. `Corte clásico` |
| `precio` | number | ARS, formato `$ 1.234` (`es-AR`, sin decimales) |
| `duracion_min` | number | Por defecto `30` |
| `es_oferta` | boolean | Se destaca en agenda |
| `precio_oferta` | number | Precio promocional |
| `activo` | boolean | Los inactivos no se ofrecen al agendar |

### `Cliente`
| Campo | Tipo | Detalle |
|---|---|---|
| `nombre` | string | Nombre y apellido / alias |
| `telefono` | string | Ej. `11 5555-5555` (enlace `tel:`) |
| `tipo` | enum | `Habitual` \| `Cliente del día` |
| `notas` | string | Preferencias, máquina, productos... |
| `fecha_ultimo_corte` | date | Se actualiza al marcar turno como `Realizado y Cobrado` |

### `Turno`
| Campo | Tipo | Detalle |
|---|---|---|
| `barbero_id` | string | Referencia a `Barbero` (o vacío = `Sin asignar`) |
| `cliente_id` | string \| null | Referencia a `Cliente` (null si es cliente del día / nuevo) |
| `cliente_nombre` | string | Nombre snapshot del cliente |
| `cliente_telefono` | string | Teléfono para cliente nuevo |
| `nuevo_cliente` | boolean | Si se creó un `Cliente` al agendar |
| `servicio_nombre` | string | Nombre snapshot del servicio |
| `fecha` | date | `yyyy-MM-dd` |
| `hora_fijada` | time | `HH:mm` |
| `duracion_min` | number | Por defecto `30`, paso 15 |
| `origen` | enum | `Agendado` \| `Cliente del día` |
| `estado` | enum | `Agendado` \| `En atención` \| `Realizado y Cobrado` \| `Cancelado / No asistió` |
| `monto_cobrado` | number | Monto final cobrado |
| `medio_pago` | enum | `Efectivo` \| `Tarjeta` \| `Transferencia` \| `Mercado Pago` |

### `User` (gestión de cuentas)
Requiere autenticación (`401 Authentication required to list users`). Soporta `me`, `updateMe`, `loginViaEmailPassword`, `register`, `verifyOtp`, `resendOtp`, `resetPasswordRequest`, `resetPassword`, `logout`, MFA (authenticator app / SMS), SSO (Google, Microsoft, Facebook, Apple).

## 5. Reglas de negocio extraídas del código

- **Estados y colores:**
  - `Agendado` → azul (`bg-blue-500`, badge `border-blue-500/40 bg-blue-500/15 text-blue-300`), corto `Agendado`
  - `En atención` → amarillo (`bg-yellow-500`), corto `En atención`
  - `Realizado y Cobrado` → verde (`bg-green-500`), corto `Realizado`
  - `Cancelado / No asistió` → rojo (`bg-red-500`), corto `Cancelado`
- **Cambio a `Realizado y Cobrado`:** abre diálogo `Registrar cobro` (monto + medio de pago) y actualiza `Cliente.fecha_ultimo_corte = Turno.fecha` si existe `cliente_id`.
- **Cliente del día:** registro rápido sin turno previo; toma fecha y hora actuales automáticamente, `origen: "Cliente del día"`, `estado: "En atención"`, `cliente_id: null`.
- **Detección de superposición:** dos turnos del mismo barbero, fecha y estado ≠ `Cancelado / No asistió` se solapan si `inicio < otro_inicio + otra_duracion` y `otro_inicio < inicio + duracion`. Bloquea el guardado mostrando la hora y cliente en conflicto.
- **Vista semana:** inicia lunes (`weekStartsOn: 1`), 7 días, distribución en "carriles" (`Qe`) para turnos simultáneos.
- **Cierre de caja (`j()`):**
  - `total` = suma de `monto_cobrado` de turnos `Realizado y Cobrado`
  - `cortes` = cantidad de `Realizado y Cobrado`
  - `ticket` = `Math.round(total / cortes)`
  - `porMedio` = agrupación por `medio_pago` (si falta → `Sin especificar`)
  - `porBarbero` = cortes/total/enAtención/agendados/cancelados/promedio, ordenado por total desc.; barbero eliminado → `Barbero eliminado`, sin id → `Sin asignar`, color fallback `#9CA3AF`
  - `pendientes` = `Agendado` o `En atención`
- **Dashboard:** `Turnos hoy`, `En atención`, `Cobrado hoy`, `Clientes` (count total), más `Ticket promedio de hoy` y lista de próximos turnos (`Agendado`, hasta 5).
- **Moneda:** `$ ${Number(v).toLocaleString('es-AR', {maximumFractionDigits: 0})}`.
- **Fechas:** `EEEE, d 'de' MMMM 'de' y`, `d 'de' MMMM 'de' y`, `dd/MM/y`, locale `es`.

## 6. Estado de los datos en vivo (importante)

Se consultaron las 5 entidades de datos sin autenticación:

| Entidad | Respuesta |
|---|---|
| `Servicio` | `200 []` |
| `Barbero` | `200 []` |
| `Cliente` | `200 []` |
| `Turno` | `200 []` |
| `Configuracion` | `200 []` |
| `User` | `401 Authentication required to list users` |

**Conclusión:** la base de datos del local está protegida por login y las colecciones devuelven vacías a visitantes no autenticados (o aún no tienen registros cargados). No hay registros privados de clientes, turnos ni precios accesibles públicamente. Lo que sí se pudo reconstruir íntegramente es el **esquema, catálogos, valores por defecto, textos, estilos y lógica de negocio** de la aplicación, además de todos los archivos originales del frontend.

Para volcar los datos reales de tu cuenta más adelante, iniciá sesión en la app online y exportá desde la consola del navegador, por ejemplo:

```js
const appId = '6b049afbfb17c9d70fe09f9a';
const entities = ['Configuracion','Barbero','Servicio','Cliente','Turno'];
const out = {};
for (const e of entities) out[e] = (await (await fetch(`/api/apps/${appId}/entities/${e}?limit=1000`)).json()).items;
console.log(JSON.stringify(out, null, 2));
```

Ese JSON se puede importar en la recreación local con el botón **Importar JSON**.

## 7. Archivos guardados en esta carpeta

- `index.html`, `estilo.css`, `app.js`: recreación local interactiva y offline (abre `index.html` con doble clic).
- `datos/esquema-datos.json`, `datos/datos-iniciales.json`, `datos/datos.js`: esquema y datos reconstruidos.
- `ANALISIS.md`: este documento.
- `LEEME.md`: instrucciones rápidas.
- `assets/`: los 55 bundles JS originales + CSS original (`index-Gqyzb5TC.css`).
- `imagenes/logo.png`: logo original.
- `fuentes/`: CSS y archivos `.woff2` de Outfit, Inter y JetBrains Mono.
- `login.html`: HTML original servido por Base44 para `/login`.
