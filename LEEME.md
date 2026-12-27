# Imperio Barber Estudio — Copia local

## Cómo abrirla
Hacé doble clic en **`index.html`**. Funciona sin internet (tipografías, logo, estilos y lógica están guardados en esta carpeta).

Al abrirla aparece la pantalla de inicio de sesión original. Ingresá cualquier email y contraseña (o tocá **Cargar datos de demostración y entrar**) para usar la app local.

## Qué incluye
- **Dashboard**, **Agenda** (día por barbero y semana), **Clientes**, **Servicios y Ofertas**, **Cierre de caja** y **Configuración**.
- Alta, edición y eliminación de turnos, clientes, servicios y barberos; control de superposición de horarios; registro de cobros y medios de pago; actualización de `fecha_ultimo_corte`.
- Datos guardados en `localStorage` de este navegador, con **Exportar JSON** e **Importar JSON** para respaldar o trasladar la información.
- Botón **Cargar demo** con datos de ejemplo claramente identificados como reconstrucción (no son los datos privados del local).

## Archivos principales
| Archivo | Contenido |
|---|---|
| `index.html` | Punto de entrada |
| `estilo.css` | Tema oscuro/claro y estilos (tokens originales) |
| `app.js` | Lógica de la aplicación recreada |
| `datos/datos.js` | Esquema, catálogos, valores por defecto y datos de demostración |
| `datos/esquema-datos.json` | Esquema completo de las 5 entidades + catálogos + paleta |
| `datos/datos-iniciales.json` | Estado público real observado (colecciones vacías) |
| `ANALISIS.md` | Informe técnico completo de la página original |
| `assets/` | Los 55 bundles JS originales + CSS original de Base44 |
| `imagenes/logo.png` | Logo original |
| `fuentes/` | Tipografías Outfit, Inter y JetBrains Mono (archivos locales) |
| `login.html` | HTML original del login servido por Base44 |

## Datos reales de tu cuenta
La base de datos de la app online está protegida por login: sin credenciales las colecciones devuelven vacías (`[]`). Si querés pasar tus datos reales a esta copia local, iniciá sesión en la app online, ejecutá el fragmento del punto 6 de `ANALISIS.md` en la consola del navegador, guardá el JSON resultante y cargalo acá con **Importar JSON**.
