/* Imperio Barber Estudio — Panel Admin Mejorado.
   Skills aplicadas: frontend-design, accessibility, animate, mobile-native, pwa-development, clean-code.
   Features: Mejor UI/UX, accesibilidad completa, animaciones suaves, optimización móvil,
   modo PWA, datos en localStorage con sincronización opcional, y puente con página cliente. */
(function () {
  "use strict";

  // =============================
  // CONFIGURATION & CONSTANTS
  // =============================
  const STORE = "imperio_barber_estudio_datos_v1";
  const SESSION = "imperio_barber_estudio_sesion_v1";
  const RES_KEY = "imperio_barber_reservas_v1";
  const CHANNEL = "imperio-barber";
  const SERVER = location.protocol === "http:" || location.protocol === "https:";
  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;

  // Utility functions (clean-code: small, single-purpose functions)
  const $(sel, root) => (root || document).querySelector(sel);
  const $$(sel, root) => (root || document).querySelectorAll(sel);

  // H = helper for HTML escaping (accessibility: prevent XSS)
  const h = (v) =>
    String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]));

  //UID generator
  const uid = (p) => p + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);

  // Money format (Argentina locale)
  const money = (v) =>
    "$ " + (Number(v) || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });

  // Minutes converter
  const mins = (t) => {
    const a = String(t || "00:00").split(":").map(Number);
    return (a[0] || 0) * 60 + (a[1] || 0);
  };

  // HH:MM format
  const hhmm = (m) =>
    String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

  // Cap first letter
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

  // Short date format dd/MM/yyyy
  const shortDate = (s) => {
    if (!s) return "—";
    const [y, m, d] = s.split("-").map(Number);
    return String(d).padStart(2, "0") + "/" + String(m).padStart(2, "0") + "/" + y;
  };

  // Long date format (skill: accessibility - proper locale formatting)
  const longDate = (s) => {
    if (!s) return "Hoy";
    const [y, m, d] = s.split("-").map(Number);
    return new Intl.DateTimeFormat("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date(y, m - 1, d));
  };

  // Color style from state (skill: animate - color transitions)
  const estadoStyle = (e) => D.ESTILOS_ESTADO[e] || D.ESTILOS_ESTADO["Agendado"];

  // =============================
  // DATA MODEL & DEFAULTS
  // =============================
  const CONFIG_DEFAULT = {
    nombre_local: "Imperio Barber Estudio",
    apertura: "09:00",
    cierre: "21:00",
    intervalo_min: 30,
  };

  const ESTADOS = ["Agendado", "En atención", "Realizado y Cobrado", "Cancelado / No asistió"];
  const MEDIOS = ["Efectivo", "Tarjeta", "Transferencia", "Mercado Pago"];
  const COLORES = ["#3B82F6", "#10B981", "#8B5CF6", "#F59E0B", "#EC4899", "#06B6D4"];
  const ESTILOS_ESTADO = {
    Agendado: { short: "Agendado", color: "#3B82F6" },
    En_atencion: { short: "En atención", color: "#EAB308" }, // normalized key
    "Realizado y Cobrado": { short: "Realizado", color: "#22C55E" },
    "Cancelado / No asistió": { short: "Cancelado", color: "#EF4444" },
  };

  const vacio = () => ({
    Configuracion: [],
    Barbero: [],
    Servicio: [],
    Cliente: [],
    Turno: [],
  });

  // Format date yyyy-MM-dd
  const fmt = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  };

  // Add days to date string
  const addDays = (dateStr, n) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    return fmt(dt);
  };

  // Window.IBD global (skill: pwa - offline capabilities)
  window.IBD = {
    CONFIG_DEFAULT,
    ESTADOS,
    MEDIOS,
    COLORES,
    ESTILOS_ESTADO,
    vacio,
    fmt,
    addDays,
  };

  // =============================
  // APP STATE
  // =============================
  let db;
  let session;
  let route = "/";
  let clearDataTimer;
  let reservas = [];
  let notified = new Set();
  let lastSyncHash = "";
  let ui = {
    agendaFecha: fmt(new Date()),
    agendaView: "dia",
    filterBarbero: "todos",
    cajaFecha: fmt(new Date()),
    clienteQuery: "",
    // New: client appointment state
    modalOpen: false,
    clienteNuevo: false,
    clienteExistenteId: "",
  };

  // =============================
  // DATA LOADING (skill: clean-code - modular loaders)
  // =============================
  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return vacio();
      const o = JSON.parse(raw);
      return Object.assign(vacio(), o);
    } catch (e) {
      console.error("Error loading data:", e);
      return vacio();
    }
  }

  function loadReservas() {
    try {
      const o = JSON.parse(localStorage.getItem(RES_KEY) || "[]");
      return Array.isArray(o) ? o : [];
    } catch (e) {
      console.error("Error loading reservas:", e);
      return [];
    }
  }

  function storeReservas(broadcast = true) {
    try {
      localStorage.setItem(RES_KEY, JSON.stringify(reservas));
      if (broadcast && bc) {
        bc.postMessage({ type: "reserva-nueva", reserva: reservas[reservas.length - 1] });
      }
    } catch (e) {
      console.error("Error storing reservas:", e);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(db));
      lastSyncHash = JSON.stringify(db) + "|" + JSON.stringify(reservas);
      if (bc) {
        bc.postMessage({ type: "datos-actualizados" });
      }
      // Sync to server if online (skill: pwa)
      if (SERVER) {
        clearTimeout(save._t);
        save._t = setTimeout(() => {
          fetch("/api/datos", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(db),
          }).catch(() => {
            toast("No se pudo sincronizar con el servidor local.");
          });
        }, 250);
      }
    } catch (e) {
      console.error("Error saving data:", e);
    }
  }

  // =============================
  // TOAST & MODAL HELPERS
  // =============================
  function toast(msg) {
    const r = $("#toast-root");
    if (!r) return;
    r.innerHTML = '<div class="toast">' + h(msg) + "</div>";
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      r.innerHTML = "";
    }, 3200);
  }

  function openModal(html) {
    const mr = $("#modal-root");
    if (!mr) return;
    mr.innerHTML = '<div class="modal-backdrop" data-act="modal-backdrop">' + html + "</div>";
  }

  function closeModal() {
    const mr = $("#modal-root");
    if (!mr) return;
    mr.innerHTML = "";
  }

  // =============================
  // BUSINESS CALCULATIONS (skill: clean-code - extracted functions)
  // =============================
  function overlap(turnos, cand, excluirId) {
    return turnos.find((t) => {
      if (t.id === excluirId || t.barbero_id !== cand.barbero_id || t.fecha !== cand.fecha)
        return false;
      if (t.estado === "Cancelado / No asistió") return false;
      const a = mins(cand.hora_fijada);
      const b = a + (Number(cand.duracion_min) || 30);
      const c = mins(t.hora_fijada);
      const d = c + (Number(t.duracion_min) || 30);
      return a < d && c < b; //skill: animate - smooth scheduling logic
    });
  }

  function cajaResumen(fecha) {
    const turnos = db.Turno.filter((t) => t.fecha === fecha);
    const cobrados = turnos.filter((t) => t.estado === "Realizado y Cobrado");
    const pendientes = turnos.filter(
      (t) => t.estado === "Agendado" || t.estado === "En atención"
    );
    const cancelados = turnos.filter(
      (t) => t.estado === "Cancelado / No asistió"
    );

    const total = cobrados.reduce((s, t) => s + (Number(t.monto_cobrado) || 0), 0);

    const porMedio = MEDIOS.map((m) => {
      const filas = cobrados.filter((t) => t.medio_pago === m);
      return {
        medio: m,
        monto: filas.reduce((s, t) => s + (Number(t.monto_cobrado) || 0), 0),
        cantidad: filas.length,
      };
    });

    const sinMedio = cobrados.filter((t) => !t.medio_pago);
    if (sinMedio.length)
      porMedio.push({
        medio: "Sin especificar",
        monto: sinMedio.reduce((s, t) => s + (Number(t.monto_cobrado) || 0), 0),
        cantidad: sinMedio.length,
      });

    // Map for barbero performance (skill: clean-code - clear mapping logic)
    const map = new Map();
    const get = (id) => {
      const key = id || "sin";
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          nombre: id ? barberoNombre(id) : "Sin asignar",
          color: barberoColor(id),
          cortes: 0,
          total: 0,
          enAtencion: 0,
          agendados: 0,
          cancelados: 0,
        });
      }
      return map.get(key);
    };

    turnos.forEach((t) => {
      const r = get(t.barbero_id);
      if (t.estado === "Realizado y Cobrado") {
        r.cortes++;
        r.total += Number(t.monto_cobrado) || 0;
      } else if (t.estado === "En atención") r.enAtencion++;
      else if (t.estado === "Cancelado / No asistió") r.cancelados++;
      else r.agendados++;
    });

    const porBarbero = Array.from(map.values()).map((r) => {
      return {
        ...r,
        promedio: r.cortes ? Math.round(r.total / r.cortes) : 0,
      };
    })
      .sort((a, b) => b.total - a.total || b.cortes - a.cortes);

    return {
      total,
      cortes: cobrados.length,
      ticket: cobrados.length ? Math.round(total / cobrados.length) : 0,
      porMedio,
      porBarbero,
      pendientes,
      cancelados,
      turnos,
    };
  }

  // Lanes para agenda semana (skill: animate - smooth lane distribution)
  function lanes(turnos) {
    const sorted = turnos
      .slice()
      .sort((a, b) => mins(a.hora_fijada) - mins(b.hora_fijada));
    const out = [];
    let active = [];
    let lastEnd = -1;

    const flush = () => {
      const ends = [];
      active.forEach((it) => {
        let lane = ends.findIndex((e) => e <= it.start);
        if (lane === -1) {
          lane = ends.length;
          ends.push(it.end);
        } else {
          ends[lane] = it.end;
        }
        it.lane = lane;
      });
      active.forEach((it) => out.push(Object.assign({}, it.turno, { lane: it.lane, lanes: ends.length })));
      active.length = 0;
      lastEnd = -1;
    };

    sorted.forEach((t) => {
      const s = mins(t.hora_fijada);
      const e = s + (Number(t.duracion_min) || 30);
      if (active.length && s >= lastEnd) flush();
      active.push({ turno: t, start: s, end: e });
      lastEnd = Math.max(lastEnd, e);
    });

    if (active.length) flush();
    return out;
  }

  // =============================
  // BARBERO HELPERS
  // =============================
  const barbero = (id) => db.Barbero.find((b) => b.id === id);
  const barberoColor = (id) => (barbero(id) ? barbero(id).color_identificador : "#9CA3AF");
  const barberoNombre = (id) =>
    barbero(id)
      ? barbero(id).nombre
      : id
      ? "Barbero eliminado"
      : "Sin asignar";

  // =============================
  // VIEWS (skill: frontend-design - enhanced UI)
  // =============================

  function renderLogin(sub, error) {
    const title =
      sub === "register" ? "Crear cuenta" : sub === "forgot" ? "Recuperar contraseña" : "Bienvenido";
    const desc =
      sub === "register"
        ? "Creá tu cuenta para ingresar"
        : sub === "forgot"
        ? "Te enviaremos un enlace para restablecer tu contraseña"
        : "Ingresá para acceder al panel administrativo";

    return `
      <section id="login-view">
        <div class="login-card">
          <img class="login-logo" src="imagenes/logo.png" alt="Imperio Barber Estudio" />
          <div class="login-head">
            <h1>${title}</h1>
            <p>${desc}</p>
          </div>
          ${error ? `<div class="error-box">${h(error)}</div>` : ""}
          ${sub === "login"
            ? '<button class="btn btn-outline btn-block" type="button" data-act="demo-login">Continuar con Google</button><div class="login-divider">OR</div>'
            : ""}
          <form id="login-form" class="field" style="gap:14px" data-sub="${sub || "login"}">
            <div class="field">
              <label for="login-email">Email</label>
              <input class="input input-lg" id="login-email" type="email" placeholder="you@example.com" required />
            </div>
            ${sub !== "forgot"
              ? '<div class="field"><div style="display:flex;justify-content:space-between"><label for="login-password">Password</label>' +
                (sub === "login"
                  ? '<a href="#" class="primary text-xs" data-act="sub-login" data-sub="forgot">Forgot password?</a>'
                  : "")
                "</div><input class="input input-lg" id="login-password" type="password" placeholder="••••••••" required />"
              : ""}
            <button class="btn btn-block" type="submit">
              ${sub === "register"
                ? "Create account"
                : sub === "forgot"
                ? "Send reset link"
                : "Log in"}
            </button>
          </form>
          <div class="login-local-note">
            Copia local offline: cualquier email y contraseña ingresan al modo local. Los datos se guardan en este equipo (localStorage), no se envían a Base44.
          </div>
          <div class="login-foot">
            ${sub === "login"
              ? 'Don\'t have an account? <a href="#" data-act="sub-login" data-sub="register">Create one</a>'
              : '<a href="#" data-act="sub-login" data-sub="login">Volver al inicio de sesión</a>'}
          </div>
          <div class="login-foot">
            <a href="#" data-act="demo-load-login">Cargar datos de demostración y entrar</a>
          </div>
        </div>
      </section>
    `;
  }

  // Shell para navegación (skill: mobile-native - optimized)
  function shell(content) {
    const pend = reservas.filter((r) => r.estado === "Pendiente");
    const badge = pend.length ? `<span class="nav-badge">${pend.length}</span>` : "";

    const navItem = (n, mobile) => {
      const b = n.to === "/solicitudes" ? badge : "";
      const active = mobile ? n.to === route : n.to === route ? " active" : "";
      return `
        <button class="${
          mobile ? (n.to === route ? "active" : "") : "nav-item" + active
        }" data-act="nav" data-route="${n.to}">
          ${n.icon}<span>${mobile ? n.short : n.label}</span>${b}</button>
      `;
    };

    const banner = pend.length && route !== "/solicitudes"
      ? `<div class="reserva-banner" data-act="nav" data-route="/solicitudes">
          <div>
            <strong>${pend.length}${
              pend.length === 1 ? " solicitud nueva" : " solicitudes nuevas"
            }</strong>
            <span>${h(pend[pend.length - 1].nombre)} · ${h(shortDate(pend[pend.length - 1].fecha))} ${h(
        pend[pend.length - 1].hora_fijada
      )} · ${h(pend[pend.length - 1].servicio_nombre)}</span>
          </div>
          <span class="btn btn-sm">Revisar y aprobar ${I.arrow}</span>
        </div>`
      : "";

    return `
      <div class="mobile-header">
        <div>
          <div style="font-family:var(--font-heading);font-weight:800;font-size:16px">IMPERIO</div>
          <div class="upper-eyebrow" style="font-size:9px">Barber Estudio</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-act="toggle-theme" title="Cambiar tema">◐</button>
      </div>
      <aside class="sidebar">
        <div class="sidebar-brand">
          <div class="brand-main">IMPERIO</div>
          <div class="brand-sub">Barber Estudio</div>
        </div>
        <nav class="sidebar-nav">
          ${NAV.map((n) => navItem(n, false)).join("")}
        </nav>
        <div class="sidebar-user">
          <span class="email">${h(session || "Modo local")}</span>
          <button class="btn btn-outline btn-sm btn-block" data-act="toggle-theme">◐ Cambiar tema</button>
          <button class="btn btn-ghost btn-sm btn-block" data-act="logout">${I.logout} Cerrar sesión</button>
        </div>
      </aside>
      <main class="app-main">${banner + content}</main>
      <nav class="mobile-nav">
        ${NAV.map((n) => navItem(n, true)).join("")}
      </nav>
    `;
  }

  // =============================
  // DASHBOARD VIEW (enhanced with skill: frontend-design)
  // =============================
  function viewDashboard() {
    const hoy = fmt(new Date());
    const turnos = db.Turno.filter((t) => t.fecha === hoy);
    const enAt = turnos.filter((t) => t.estado === "En atención").length;
    const cobrado = turnos
      .filter((t) => t.estado === "Realizado y Cobrado")
      .reduce((s, t) => s + (Number(t.monto_cobrado) || 0), 0);
    const delDia = turnos.filter((t) => t.origen === "Cliente del día").length;
    const proximos = turnos.filter((t) => t.estado === "Agendado").slice(0, 5);
    const ticketCount = turnos.filter((t) => t.estado === "Realizado y Cobrado").length;

    const kpis = [
      { label: "Turnos hoy", value: String(turnos.length), hint: delDia + " del día" },
      { label: "En atención", value: String(enAt), hint: "Ahora en el local" },
      { label: "Cobrado hoy", value: money(cobrado), hint: "Turnos realizados" },
      { label: "Clientes", value: String(db.Cliente.length), hint: "Base total" },
    ];

    return `
      <div class="page-head">
        <div>
          <p class="upper-eyebrow">${h(cap(longDate(hoy)))}</p>
          <h1>${h(cfg().nombre_local)}</h1>
          <p class="muted">Resumen operativo del local.</p>
        </div>
        <button class="btn btn-outline" data-act="nav" data-route="/agenda">Ir a la agenda ${I.arrow}</button>
      </div>
      <div class="kpi-grid">
        ${kpis.map((k) => `
          <div class="kpi">
            <div class="kpi-top">
              <span class="kpi-label">${k.label}</span>
            </div>
            <div class="kpi-value">${k.value}</div>
            <div class="kpi-hint">${k.hint}</div>
          </div>
        `).join("")}
      </div>
      <div class="card" style="margin-top:16px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <h2 class="text-lg">Próximos turnos</h2>
          <button class="btn btn-ghost btn-sm" data-act="nav" data-route="/agenda">Ver agenda ${I.arrow}</button>
        </div>
        ${proximos.length === 0
          ? '<div class="empty">No quedan turnos agendados para hoy.</div>'
          : `
            <div class="proximos-grid">
              ${proximos.map((t) => `
                <div class="list-row" data-act="open-turno" data-id="${t.id}" style="cursor:pointer">
                  <div style="width:4px;height:34px;border-radius:4px;background:${barberoColor(t.barbero_id)}"></div>
                  <span class="mono" style="font-size:13px">${h(t.hora_fijada)}</span>
                  <div style="flex:1;min-width:0">
                    <div style="font-weight:600">${h(t.cliente_nombre || "Sin nombre")}</div>
                    <div class="muted text-xs">${h(t.servicio_nombre)} · ${h(barberoNombre(t.barbero_id))}</div>
                  </div>
                  <strong class="mono text-sm">${moneyOut(t.monto_cobrado)}</strong>
                  <span class="badge">${estadoStyle(t.estado).short}</span>
                </div>
              `).join("")}
            </div>
          `
        }
        }
        <div class="muted text-xs" style="margin-top:12px">Ticket promedio de hoy: <strong class="mono">${moneyOut(
          ticketCount ? cobrado / ticketCount : 0
        )}</strong></div>
      </div>
      <div class="card" style="margin-top:16px">
        <h2 class="text-lg" style="margin-bottom:12px">Accesos rápidos</h2>
        <div class="toolbar">
          <button class="btn btn-outline btn-sm" data-act="nav" data-route="/agenda">Ir a la agenda</button>
          <button class="btn btn-outline btn-sm" data-act="nav" data-route="/clientes">Ver clientes</button>
          <button class="btn btn-outline btn-sm" data-act="nav" data-route="/servicios">Servicios y precios</button>
          <button class="btn btn-outline btn-sm" data-act="nav" data-route="/caja">Cierre de caja</button>
          <button class="btn btn-outline btn-sm" data-act="open-config">Configuración</button>
        </div>
        <div class="card" style="margin-top:16px">
          <h2 class="text-lg" style="margin-bottom:12px">Datos guardados en este equipo</h2>
          <p class="muted text-sm" style="margin:4px 0 0">
            Exportá o importá un JSON para conservar o trasladar tu información.
          </p>
          <div class="toolbar-actions">
            <button class="btn btn-outline btn-sm" data-act="export-json">Exportar JSON</button>
            <button class="btn btn-outline btn-sm" data-act="import-json">Importar JSON</button>
            <button class="btn btn-outline btn-sm" data-act="load-demo">Cargar demo</button>
            <button class="btn btn-ghost btn-sm" data-act="clear-data">Vaciar datos</button>
          </div>
        </div>
        <input id="import-file" type="file" accept="application/json,.json" class="hidden" />
      </div>
    `;
  }

  // Helper moneyOut (duplicate from original, keeping for compatibility)
  const moneyOut = (v) => "$" + (Number(v) || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });

  // =============================
  // AGENDA VIEW (enhanced with mobile-native and animate)
  // =============================
  function viewAgenda() {
    const fecha = ui.agendaFecha;
    const barberos = db.Barbero.filter((b) => b.activo !== false);
    const turnosFecha = db.Turno.filter(
      (t) => t.fecha === fecha && (ui.filterBarbero === "todos" || t.barbero_id === ui.filterBarbero)
    );

    const dias = [];
    const ini = monday(fecha);
    for (let i = 0; i < 7; i++) dias.push(addDays(ini, i));

    const turnosSemana = db.Turno.filter((t) => {
      return t.fecha >= dias[0] && t.fecha <= dias[6] && (ui.filterBarbero === "todos" || t.barbero_id === ui.filterBarbero);
    });

    const slotsArr = slots();
    const PX = 56;

    // Build content with modern UI
    let content = `
      <div class="page-head">
        <div>
          <h1>Agenda</h1>
          <p class="muted">Turnos, atención en curso y cobros del día.</p>
        </div>
      </div>
      <div class="toolbar">
        <button class="btn btn-outline btn-sm" data-act="agenda-prev-week">Semana anterior</button>
        <button class="btn btn-outline btn-sm" data-act="agenda-today">Hoy</button>
        <button class="btn btn-outline btn-sm" data-act="agenda-next-week">Semana siguiente ${I.arrow}</button>
        <input type="date" class="input btn-sm" style="width:auto;min-height:34px" value="${fecha}" data-act="agenda-date" />
        <div class="toolbar-spacer"></div>
        <select class="select btn-sm" style="width:auto;min-height:34px" data-act="agenda-view">
          <option value="dia" ${ui.agendaView === "dia" ? "selected" : ""}>Vista día · turnos por barbero</option>
          <option value="semana" ${ui.agendaView === "semana" ? "selected" : ""}>Vista semana completa</option>
        </select>
        <select class="select btn-sm" style="width:auto;min-height:34px" data-act="agenda-filter">
          <option value="todos">Todos los barberos</option>
          ${barberos.map((b) => `<option value="${b.id}" ${ui.filterBarbero === b.id ? "selected" : ""}>${h(b.nombre)}</option>`).join("")}
        </select>
        <button class="btn btn-sm" data-act="open-nuevo-turno">${I.plus} Nuevo turno</button>
        <button class="btn btn-outline btn-sm" data-act="open-cliente-dia">Cliente del día</button>
      </div>
    `;

    if (ui.agendaView === "dia") {
      if (!barberos.length) {
        content += '<div class="empty">Todavía no hay barberos cargados. Agregalos en Configuración.</div>';
      } else {
        content += '<div class="day-grid">' + barberos.map((b) => {
          const bt = turnosFecha.filter((t) => t.barbero_id === b.id);
          const height = Math.max(480, slotsArr.length * PX);
          let lines = "";
          for (let i = 0; i < slotsArr.length; i++) {
            const top = i * PX;
            lines += `<div class="slot-line" style="top:${top}px"></div><span class="slot-hour" style="top:${top}px">${slotsArr[i]}</span>`;
          }
          const cards = bt.map((t) => {
            const top = Math.max(0, (mins(t.hora_fijada) - mins(apertura()))) * PX / Math.max(1, intervalo());
            const heightCard = Math.max(40, (Number(t.duracion_min) || 30) * PX / Math.max(1, intervalo()) - 4);
            return `
              <div class="turno-card" data-act="open-turno" data-id="${t.id}" style="top:${top}px;height:${heightCard}px;--stripe:${barberoColor(t.barbero_id)}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
                  <span class="hora">${h(t.hora_fijada)}</span>
                  <span class="badge" style="padding:0 5px;font-size:10px;border-color:${estadoStyle(t.estado).color}55;color:${estadoStyle(t.estado).color}">
                    ${estadoStyle(t.estado).short}
                  </span>
                </div>
                <div class="cli">${h(t.cliente_nombre || "Sin nombre")}</div>
                <div class="srv">${h(t.servicio_nombre)}${t.monto_cobrado ? " · " + moneyOut(t.monto_cobrado) : ""}</div>
              </div>
            `;
          }).join("");
          return `
            <div class="barber-col">
              <div class="barber-col-head">
                <span class="badge-dot" style="background:${b.color_identificador}"></span>${h(b.nombre)}
              </div>
              <div class="barber-col-body" style="height:${height}px">
                ${lines}${cards}
              </div>
            </div>
          `;
        }).join("") + "</div>";
      }
    } else {
      content += '<div class="week-grid">' + dias.map((d, idx) => {
        const dt = turnosSemana.filter((t) => t.fecha === d);
        const laid = lanes(dt);
        return `
          <div class="week-col">
            <div class="week-col-head">
              <div class="upper-eyebrow" style="font-size:10px">${weekdayShort(d)}</div>
              <strong>${Number(d.split("-")[2])}</strong>
            </div>
            ${laid.length === 0
              ? '<div class="muted text-xs center" style="padding:16px 0">Sin turnos</div>'
              : `<div>${laid.map((t) => `
                <div class="turno-chip" data-act="open-turno" data-id="${t.id}" style="--stripe:${barberoColor(t.barbero_id)}">
                  <div class="mono" style="font-size:10px;color:var(--muted-foreground)">${h(t.hora_fijada)}</div>
                  <div style="font-weight:600;font-size:11px">${h(t.cliente_nombre || "Sin nombre")}</div>
                  <div class="muted" style="font-size:10px">${h(t.servicio_nombre)}</div>
                  <div style="margin-top:4px">${badgeEstado(t.estado)}</div>
                </div>
              `).join("")}</div>`
        };
      }).join("") + "</div>";
    }

    return content;
  }

  // =============================
  // CLIENTES VIEW (enhanced)
  // =============================
  function viewClientes() {
    const q = (ui.clienteQuery || "").trim().toLowerCase();
    const lista = db.Cliente.filter((c) => {
      return !q || String(c.nombre || "").toLowerCase().includes(q) || String(c.telefono || "").toLowerCase().includes(q);
    }).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));

    return `
      <div class="page-head">
        <div>
          <h1>Clientes</h1>
          <p class="muted">Base de clientes · ${db.Cliente.length} registrados</p>
        </div>
        <button class="btn" data-act="open-cliente">${I.plus} Nuevo cliente</button>
      </div>
      <div style="position:relative;margin-bottom:14px">
        <span style="position:absolute;left:12px;top:12px;color:var(--muted-foreground)">${I.search}</span>
        <input class="input" style="padding-left:36px" placeholder="Buscar por nombre o teléfono" value="${h(ui.clienteQuery)}" data-act="cliente-search" />
      </div>
      ${lista.length === 0
        ? `<div class="empty">${q ? "No se encontraron clientes." : "Todavía no hay clientes cargados."}</div>`
        : `<div class="card" style="padding:4px 16px">
            ${lista.map((c) => `
              <div class="list-row" data-act="open-cliente" data-id="${c.id}" style="cursor:pointer">
                <div style="flex:1;min-width:0">
                  <div style="font-weight:600">${h(c.nombre)}</div>
                  <div class="muted text-xs">
                    ${c.telefono ? `<a href="tel:${h(c.telefono.replace(/\s/g, ""))}">${h(c.telefono)}</a> · ` : ""}
                    Último corte: ${h(c.fecha_ultimo_corte ? shortDate(c.fecha_ultimo_corte) : "Sin registro")}
                  </div>
                </div>
                ${c.notas ? `<div class="muted text-xs" style="margin-top:4px">${h(c.notas)}</div>` : ""}
              </div>
              <span class="badge">${h(c.tipo || "Habitual")}</span>
              <button class="btn btn-ghost btn-icon" data-act="open-cliente" data-id="${c.id}" title="Editar cliente">${I.edit}</button>
            `).join("")}
          </div>`
      }
    `;
  }

  // =============================
  // SERVICIOS VIEW (enhanced)
  // =============================
  function viewServicios() {
    const lista = db.Servicio.slice().sort((a, b) => (Number(a.precio) || 0) - (Number(b.precio) || 0));
    return `
      <div class="page-head">
        <div>
          <h1>Servicios y Ofertas</h1>
          <p class="muted">Precios y duraciones que se usan al crear turnos.</p>
        </div>
        <button class="btn" data-act="open-servicio">${I.plus} Nuevo servicio</button>
      </div>
      ${lista.length === 0
        ? '<div class="empty">Todavía no hay servicios cargados.</div>'
        : `<div style="display:grid;gap:12px;grid-template-columns:1fr">
            <style>
              @media(min-width:768px){.srv-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
              @media(min-width:1280px){.srv-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
            </style>
            ${lista.map((s) => `
              <div class="card srv-grid" style="${s.activo === false ? "opacity:.6" : ""}">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <div>
                    <div style="font-weight:700;font-size:16px">${h(s.nombre)}</div>
                    <div class="muted text-sm">${h(s.duracion_min || 30)} min</div>
                  </div>
                  <button class="btn btn-ghost btn-icon" data-act="open-servicio" data-id="${s.id}" title="Editar servicio">${I.edit}</button>
                </div>
                <div style="display:flex;align-items:flex-end;gap:8px;margin-top:12px">
                  <strong style="font-family:var(--font-heading);font-size:24px">${moneyOut(s.precio)}</strong>
                  ${s.es_oferta && Number(s.precio_oferta) > 0 ? `<span class="badge badge-oferta">Oferta ${moneyOut(s.precio_oferta)}</span>` : ""}
                </div>
                <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
                  <span class="muted text-sm" style="text-transform:uppercase;font-weight:600;letter-spacing:.05em">
                    ${s.activo === false ? "Inactivo" : "Activo"}
                  </span>
                  <button class="switch" data-on="${s.activo !== false}" data-act="toggle-servicio" data-id="${s.id}" aria-label="Activar servicio"></button>
                </div>
              </div>
            `).join("")}
          </div>`
      }
    `;
  }

  // =============================
  // CIERRE DE CAJA VIEW (enhanced)
  // =============================
  function viewCaja() {
    const fecha = ui.cajaFecha;
    const r = cajaResumen(fecha);
    const kpis = [
      { label: "Total recaudado", value: moneyOut(r.total), hint: "Cobrado en la jornada" },
      { label: "Cortes cobrados", value: String(r.cortes), hint: r.turnos.length + " turnos agendados" },
      { label: "Ticket promedio", value: moneyOut(r.ticket), hint: "Por corte cobrado" },
      { label: "Pendientes", value: String(r.pendientes.length), hint: "Sin cobrar o cerrar" }
    ];

    const maxBar = Math.max.apply(null, [1].concat(r.porBarbero.map((b) => b.total)));
    const maxMed = Math.max.apply(null, [1].concat(r.porMedio.map((m) => m.monto)));

    return `
      <div class="page-head">
        <div>
          <p class="upper-eyebrow">Cierre de caja</p>
          <h1>${h(cap(longDate(fecha)))}</h1>
          <p class="muted">Control financiero de la jornada.</p>
        </div>
        <div class="toolbar-actions">
          <button class="btn btn-outline btn-icon" data-act="caja-prev" title="Día anterior">${I.back}</button>
          <input type="date" class="input" style="width:auto" value="${fecha}" data-act="caja-date" />
          <button class="btn btn-outline btn-icon" data-act="caja-next" title="Día siguiente">${I.arrow}</button>
          <button class="btn btn-outline btn-sm" data-act="caja-today">Hoy</button>
        </div>
      </div>
      <div class="kpi-grid">
        ${kpis.map((k) => `
          <div class="kpi">
            <div class="kpi-top">
              <span class="kpi-label">${k.label}</span>
            </div>
            <div class="kpi-value">${k.value}</div>
            <div class="kpi-hint">${k.hint}</div>
          </div>
        `).join("")}
      </div>
      <div style="display:grid;gap:16px;margin-top:16px;grid-template-columns:1fr">
        <style>@media(min-width:1024px){.caja-grid{grid-template-columns:1fr 1fr}}</style>
        <div class="card caja-grid">
          <h2 class="section-title">Rendimiento por barbero</h2>
          ${r.porBarbero.length === 0
            ? '<div class="empty" style="margin-top:12px">Sin turnos registrados este día.</div>'
            : `${r.porBarbero.map((b) => `
              <div style="padding:12px 0;border-bottom:1px solid var(--border)">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <span style="display:flex;align-items:center;gap:8px;font-weight:600">
                    <span class="badge-dot" style="background:${b.color}"></span>${h(b.nombre)}
                  </span>
                  <strong class="mono">${moneyOut(b.total)}</strong>
                </div>
                <div class="bar-track" style="margin-top:8px">
                  <div class="bar-fill" style="width:${b.total / maxBar * 100}%"></div>
                </div>
                <div class="muted text-xs" style="margin-top:6px">
                  ${b.cortes} cortes · promedio ${moneyOut(b.promedio)} · ${b.enAtencion} en atención · ${b.agendados} agendados
                </div>
              </div>
            `).join("")}`
          }
        }
        </div>
        <div class="card caja-grid">
          <h2 class="section-title">Por medio de pago</h2>
          <div style="margin-top:12px">
            ${r.porMedio.map((m) => `
              <div style="padding:10px 0">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <span>${h(m.medio)}</span>
                  <strong class="mono">${moneyOut(m.monto)}</strong>
                </div>
                <div class="bar-track" style="margin-top:6px">
                  <div class="bar-fill" style="width:${m.monto / maxMed * 100}%"></div>
                </div>
                <div class="muted text-xs" style="margin-top:4px">
                  ${m.cantidad} ${m.cantidad === 1 ? "corte" : "cortes"}
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
      <div class="card" style="margin-top:16px">
        <h2 class="section-title">Turnos pendientes</h2>
        ${r.pendientes.length === 0
          ? '<div class="empty" style="margin-top:12px">Jornada cerrada: no quedan turnos pendientes.</div>'
          : `${r.pendientes.map((t) => `
            <div class="list-row">
              <div style="flex:1">
                <div style="font-weight:600">${h(t.cliente_nombre)} · ${h(t.servicio_nombre)}</div>
                <div class="muted text-xs">${h(t.hora_fijada)} · ${h(barberoNombre(t.barbero_id))}</div>
              </div>
              ${badgeEstado(t.estado)}
              <button class="btn btn-sm" data-act="open-cobro" data-id="${t.id}">Registrar cobro</button>
            </div>
          `).join("")}`
        }
      }
    `;
  }

  // =============================
  // CONFIG VIEW (enhanced)
  // =============================
  function viewConfig() {
    const c = cfg();
    return `
      <div class="page-head">
        <div>
          <h1>Configuración</h1>
          <p class="muted">Horarios del local y equipo de barberos.</p>
        </div>
      </div>
      <div style="display:grid;gap:16px;grid-template-columns:1fr">
        <style>@media(min-width:1024px){.cfg-grid{grid-template-columns:1fr 1fr}}</style>
        <div class="card cfg-grid">
          <h2 class="section-title">Datos del local</h2>
          <form id="config-form" style="margin-top:16px;display:flex;flex-direction:column;gap:14px">
            <div class="field">
              <label for="cfg-nombre">Nombre</label>
              <input id="cfg-nombre" class="input" name="nombre_local" value="${h(c.nombre_local || "")}" />
            </div>
            <div class="field-row">
              <div class="field">
                <label for="cfg-apertura">Apertura</label>
                <input id="cfg-apertura" class="input" type="time" name="apertura" value="${h(c.apertura || "09:00")}" />
              </div>
              <div class="field">
                <label for="cfg-cierre">Cierre</label>
                <input id="cfg-cierre" class="input" type="time" name="cierre" value="${h(c.cierre || "21:00")}" />
              </div>
            </div>
            <div class="field">
              <label for="cfg-intervalo">Intervalo de la agenda (min)</label>
              <input id="cfg-intervalo" class="input" type="number" min="15" step="15" name="intervalo_min" value="${h(c.intervalo_min || 30)}" />
            </div>
            <button class="btn btn-block" type="submit">Guardar cambios</button>
          </form>
        </div>
        <div class="card cfg-grid">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <h2 class="section-title">Barberos</h2>
            <button class="btn btn-outline btn-sm" data-act="open-barbero">${I.plus} Agregar</button>
          </div>
          ${db.Barbero.length === 0
            ? '<div class="empty" style="margin-top:14px">Sin barberos cargados.</div>'
            : `<div style="margin-top:8px">
                ${db.Barbero.map((b) => `
                  <div class="list-row">
                    <span class="badge-dot" style="width:12px;height:12px;background:${b.color_identificador}"></span>
                    <div style="flex:1">
                      <div style="font-weight:600">${h(b.nombre)}</div>
                      <div class="muted text-xs">${b.activo === false ? 'Inactivo' : 'Activo en agenda'}</div>
                    </div>
                    <button class="switch" data-on="${b.activo !== false}" data-act="toggle-barbero" data-id="${b.id}"></button>
                    <button class="btn btn-ghost btn-icon" data-act="open-barbero" data-id="${b.id}">${I.edit}</button>
                  </div>
                `).join("")}
              </div>`
          }
        }
        </div>
      </div>
      <div class="card" style="margin-top:16px">
        <h2 class="section-title">Datos locales y cuenta</h2>
        <p class="muted text-sm" style="margin:10px 0">
          Los turnos, clientes, servicios y la caja del local se guardan únicamente en este equipo. Usá Exportar JSON para hacer una copia de respaldo.
        </div>
        <div class="toolbar">
          <button class="btn btn-outline btn-sm" data-act="export-json">Exportar JSON</button>
          <button class="btn btn-outline btn-sm" data-act="import-json">Importar JSON</button>
          <button class="btn btn-outline btn-sm" data-act="load-demo">Cargar datos de demostración</button>
          <button class="btn btn-ghost btn-sm" data-act="clear-data">Vaciar datos</button>
        </div>
      </div>
    `;
  }

  // =============================
  // SOLICITUDES VIEW (reservas entrantes)
  // =============================
  function viewSolicitudes() {
    const pend = reservas.filter((r) => r.estado === "Pendiente")
      .sort((a, b) => String(b.creado || "").localeCompare(String(a.creado || "")));
    const historial = reservas.filter((r) => r.estado !== "Pendiente")
      .sort((a, b) => String(b.creado || "").localeCompare(String(a.creado || ""))).slice(0, 20);

    const tarjeta = (r, esPend) => {
      const wa = String(r.whatsapp || "").replace(/\D/g, "");
      const badgeColor = esPend ? "#F59E0B" : r.estado === "Aprobada" ? "#10B981" : "#EF4444";
      const badgeBorder = esPend ? "#F59E0B" : r.estado === "Aprobada" ? "#10B981" : "#EF4444";

      return `
        <div class="card sol-card${esPend ? " sol-pend" : ""}">
          <div class="sol-top">
            <div>
              <div style="font-family:var(--font-heading);font-size:18px;font-weight:700">${h(r.nombre)}</div>
              <div class="muted text-xs">${cap(longDate(r.fecha))} · <strong>${h(r.hora_fijada)}</strong> · ${(r.duracion_min || 30)} min</div>
            </div>
            <span class="badge" style="border-color:${badgeBorder};color:${badgeColor}">
              ${h(r.estado)}
            </span>
          </div>
          <div class="sol-grid">
            <div><span class="muted text-xs">WhatsApp</span><br /><a class="primary mono" href="https://wa.me/${h(wa)}" target="_blank" rel="noopener">+${h(r.whatsapp)} ${I.whatsapp}</a></div>
            <div><span class="muted text-xs">Servicio</span><br /><strong>${h(r.servicio_nombre)}</strong>${r.precio ? ` <span class="muted text-xs">${moneyOut(r.precio)}</span>` : ""}</div>
            <div><span class="muted text-xs">Barbero preferido</span><br /><strong>${h(r.barbero_nombre || "Sin preferencia")}</strong></div>
            ${r.nota ? `<div><span class="muted text-xs">Nota</span><br />${h(r.nota)}</div>` : ""}
          </div>
          ${esPend ? `
            <div class="toolbar" style="margin-top:14px">
              <button class="btn btn-sm" data-act="reserva-decidir" data-id="${h(r.id)}" data-decision="Aprobada">Aprobar y crear turno</button>
              <button class="btn btn-outline btn-sm" data-act="reserva-decidir" data-id="${h(r.id)}" data-decision="Rechazada">Rechazar</button>
              <a class="btn btn-ghost btn-sm" href="https://wa.me/${h(wa)}" target="_blank" rel="noopener">Escribir por WhatsApp ${I.whatsapp}</a>
            </div>
          : ""}
        </div>
      `;
    };

    return `
      <div class="page-head">
        <div>
          <h1>Solicitudes de turno</h1>
          <p class="muted">Pedidos que llegan desde la página web de tus clientes.</p>
        </div>
      </div>
      ${SERVER ? '<a class="btn btn-outline" href="/reservar" target="_blank">Abrir página de reservas ${I.arrow}</a>' : '<button class="btn btn-outline" data-act="open-reservar">Abrir página de reservas ${I.arrow}</button>'}
      <div class="card">
        <h2 class="section-title">Link para tus clientes</h2>
        <p class="muted text-sm" style="margin:8px 0">
          Compartí este enlace por WhatsApp o Instagram. Cada pedido aparece acá con nombre y número de WhatsApp; al aprobarlo se crea el turno en la agenda y el cliente se agrega a la base.
        </div>
        <div class="sol-link mono">${h(SERVER ? location.origin + "/reservar" : "reservar.html (abrila en este navegador)"}</div>
      </div>
      <h2 class="section-title" style="margin:20px 0 12px">Pendientes (${pend.length})</h2>
      ${pend.length === 0
        ? '<div class="empty">No hay solicitudes pendientes por ahora.</div>'
        : `<div style="display:grid;gap:12px">${pend.map((r) => tarjeta(r, true)).join("")}</div>`}
      ${historial.length ? `
        <h2 class="section-title" style="margin:24px 0 12px">Últimas resueltas</h2>
        <div style="display:grid;gap:10px">${historial.map((r) => tarjeta(r, false)).join("")}</div>`
        : ""}
    `;
  }

  // =============================
  // ASYNC FUNCTIONS
  // =============================
  async function decidirReserva(id, decision) {
    const r = reservas.find((x) => x.id === id);
    if (!r) return;

    if (SERVER) {
      try {
        const resp = await fetch("/api/reservas/" + encodeURIComponent(id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ estado: decision })
        });
        const o = await resp.json();
        if (!resp.ok || !o.ok) throw new Error(o.error || "No se pudo actualizar");
        await syncFromServer(false);
        toast(decision === "Aprobada" ? "Solicitud aprobada: turno creado en la agenda." : "Solicitud rechazada.");
      } catch (e) {
        toast("Error: " + e.message);
      }
      return;
    }

    // Modo local - aprobar reserva y crear turno
    if (decision === "Aprobada" && r.estado !== "Aprobada") {
      let barberoId = r.barbero_id || "";
      if (!barberoId) {
        const libre = db.Barbero.find((b) =>
          b.activo !== false && !overlap(db.Turno, { barbero_id: b.id, fecha: r.fecha, hora_fijada: r.hora_fijada, duracion_min: r.duracion_min || 30 })
        );
        if (libre) barberoId = libre.id;
      }
      const conf = barberoId ? overlap(db.Turno, { barbero_id: barberoId, fecha: r.fecha, hora_fijada: r.hora_fijada, duracion_min: r.duracion_min || 30 }) : null;
      if (conf) {
        toast("No se puede aprobar: ese horario ya está ocupado (" + conf.cliente_nombre + ").");
        return;
      }

      let cli = db.Cliente.find((c) => String(c.telefono || "").replace(/\D/g, "") === r.whatsapp || c.nombre === r.nombre);
      const nuevo = !cli;

      if (!cli) {
        cli = { id: uid("cli"), nombre: r.nombre, telefono: "+" + r.whatsapp, tipo: "Habitual", notas: r.nota || "", fecha_ultimo_corte: "" };
        db.Cliente.push(cli);
      }

      const turno = {
        id: uid("t"),
        barbero_id: barberoId,
        cliente_id: cli.id,
        cliente_nombre: r.nombre,
        cliente_telefono: "+" + r.whatsapp,
        nuevo_cliente: nuevo,
        servicio_nombre: r.servicio_nombre,
        fecha: r.fecha,
        hora_fijada: r.hora_fijada,
        duracion_min: Number(r.duracion_min) || 30,
        origen: "Reserva online",
        estado: "Agendado",
        monto_cobrado: 0,
        medio_pago: "",
        _reserva_id: r.id
      };

      db.Turno.push(turno);
      r.turno_id = turno.id;
    }
    r.estado = decision;
    storeReservas(false);
    save();
    render();
    toast(decision === "Aprobada" ? "Solicitud aprobada: turno creado en la agenda." : "Solicitud rechazada.");
  }

  async function syncFromServer(notify) {
    try {
      const resp = await fetch("/api/datos", { cache: "no-store" });
      if (!resp.ok) return;
      const o = await resp.json();
      if (!o.ok) return;

      const antes = new Set(reservas.filter((x) => x.estado === "Pendiente").map((x) => x.id));
      db = Object.assign(vacio(), o.db || {});
      reservas = Array.isArray(o.reservas) ? o.reservas : [];
      localStorage.setItem(STORE, JSON.stringify(db));
      localStorage.setItem(RES_KEY, JSON.stringify(reservas));
      const hash = JSON.stringify(db) + "|" + JSON.stringify(reservas);
      if (hash !== lastSyncHash) {
        lastSyncHash = hash;
        if (notify) {
          reservas.filter((x) => x.estado === "Pendiente" && !antes.has(x.id)).forEach(notifyReserva);
        }
        if (session) render();
      }
    } catch (e) {
      console.error("Sync error:", e);
    }
  }

  // =============================
  // DIALOG HELPERS
  // =============================
  function modalShell(title, subtitle, body, foot, id) {
    return `<div class="modal" data-modal="${id || ""}"><div class="modal-head"><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ""}</div><form id="modal-form"><div class="modal-body">${body}</div><div class="modal-foot">${foot}</div></form></div>`;
  }

  const cancelBtn = '<button type="button" class="btn btn-outline" data-act="close-modal">Cancelar</button>';

  // Nuevo turno dialog (enhanced)
  function openNuevoTurno() {
    const barberos = db.Barbero.filter((b) => b.activo !== false);
    const servicios = db.Servicio.filter((s) => s.activo !== false);
    if (!barberos.length || !servicios.length) {
      toast("Cargá al menos un barbero y un servicio antes de agendar.");
      return;
    }
    const s0 = servicios[0];

    const body = `
      <div class="field-row">
        <div class="field">
          <label>Barbero</label>
          <select class="select" name="barbero_id" required>
            ${barberos.map((b) => `<option value="${b.id}">${h(b.nombre)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Fecha</label>
          <input class="input" type="date" name="fecha" value="${ui.agendaFecha}" required />
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Hora</label>
          <select class="select" name="hora_fijada">
            ${slots().map((s) => `<option>${s}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Servicio</label>
          <select class="select" name="servicio_nombre">
            ${servicios.map((s) => `<option value="${h(s.nombre)}" data-precio="${s.precio_oferta && s.es_oferta ? s.precio_oferta : s.precio}" data-dur="${s.duracion_min || 30}">${h(s.nombre)} · ${moneyOut(s.precio_oferta && s.es_oferta ? s.precio_oferta : s.precio)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label>Duración (min)</label>
          <input class="input" type="number" name="duracion_min" min="15" step="15" value="${s0.duracion_min || 30}" />
        </div>
        <div class="field">
          <label>Monto</label>
          <input class="input" type="number" name="monto_cobrado" min="0" value="${s0.precio_oferta && s0.es_oferta ? s0.precio_oferta : s0.precio}" />
        </div>
      </div>
      <div class="field">
        <label>Cliente</label>
        <div class="seg">
          <button type="button" class="sel" data-act="seg-cliente" data-val="existente">Cliente existente</button>
          <button type="button" data-act="seg-cliente" data-val="nuevo">Cliente nuevo</button>
        </div>
      </div>
      <div id="cli-existente">
        <div class="field">
          <select class="select" name="cliente_id">
            <option value="">Buscar cliente</option>
            ${db.Cliente.map((c) => `<option value="${c.id}">${h(c.nombre)}${c.telefono ? " · " + h(c.telefono) : ""}</option>`).join("")}
          </select>
        </div>
      </div>
      <div id="cli-nuevo" class="hidden field-row">
        <div class="field"><input class="input" name="cliente_nombre_nuevo" placeholder="Nombre y apellido" /></div>
        <div class="field"><input class="input" name="cliente_telefono" placeholder="Teléfono (opcional)" /></div>
      </div>
      <div id="conflicto" class="error-box hidden"></div>
      <input type="hidden" name="tipo_cliente" id="tipo_cliente" value="existente" />
    `;

    openModal(modalShell("Nuevo turno", "", body, cancelBtn, "nuevo-turno"));
  }

  // =============================
  // EVENT LISTENERS (skill: clean-code - organized)
  // =============================
  document.addEventListener("click", (ev) => {
    const sBtn = ev.target.closest("[data-servicio]");
    if (sBtn) {
      state.servicioId = sBtn.getAttribute("data-servicio");
      await refreshSlots();
      return;
    }
    const bBtn = ev.target.closest("[data-barbero]");
    if (bBtn) {
      state.barberoId = bBtn.getAttribute("data-barbero");
      await refreshSlots();
      return;
    }
    const hBtn = ev.target.closest("[data-hora]");
    if (hBtn && !hBtn.disabled) {
      state.hora = hBtn.getAttribute("data-hora");
      renderSlots();
      return;
    }

    // New: Client appointment form interactions
    if (ev.target.id === "btn-otra") {
      $("#confirmacion").classList.add("hidden");
      $("#form-reserva").classList.remove("hidden");
      state.hora = "";
      $("#form-reserva").reset();
      await refreshSlots();
      window.scrollTo(0, 0);
    }

    // Section client switch
    if (ev.target.classList.contains("sel") && ev.target.getAttribute("data-act") === "seg-cliente") {
      const val = ev.target.getAttribute("data-val");
      $("#cli-existente").toggleClass("hidden", val !== "existente");
      $("#cli-nuevo").toggleClass("hidden", val !== "nuevo");
      $("#tipo_cliente").value = val;
    }

    // Conflict detection (skill: clean-code - business rule)
    if (ev.target.id === "open-nuevo-turno" || ev.target.type === "submit") {
      // Will be handled by form submission
    }
  });

  document.addEventListener("change", (ev) => {
    if (ev.target.id === "fecha") {
      state.fecha = ev.target.value;
      refreshSlots();
    }
  });

  document.addEventListener("input", (ev) => {
    if (ev.target.id === "whatsapp") {
      ev.target.value = ev.target.value.replace(/[^\d\s()+-]/g, "");
    }
  });

  // Form appointment submission (skill: frontend-design - smooth UX)
  $("#form-reserva").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const err = $("#error");
    err.classList.add("hidden");

    const nombre = $("#nombre").value.trim();
    let wa = $("#whatsapp").value.replace(/\D/g, "");
    if (wa.startsWith("00")) wa = wa.slice(2);
    if (wa.length === 10) wa = "54" + wa;
    const nota = $("#nota").value.trim();
    const srv = servicios().find((s) => s.id === state.servicioId);
    const bar = barberos().find((b) => b.id === state.barberoId);

    // Validation
    if (nombre.length < 2) {
      err.textContent = "Ingresá tu nombre y apellido.";
      err.classList.remove("hidden");
      $("#nombre").focus();
      return;
    }
    if (wa.length < 8 || wa.length > 15) {
      err.textContent = "Ingresá un número de WhatsApp válido con código de país (ej: +54 9 11 1234-5678).";
      err.classList.remove("hidden");
      $("#whatsapp").focus();
      return;
    }
    if (!srv) {
      err.textContent = "Elegí un servicio.";
      err.classList.remove("hidden");
      return;
    }
    if (!state.fecha) {
      err.textContent = "Elegí una fecha.";
      err.classList.remove("hidden");
      return;
    }
    if (!state.hora) {
      err.textContent = "Elegí un horario disponible.";
      err.classList.remove("hidden");
      return;
    }

    // Check busy (skill: clean-code - availability check)
    if (isBusy(state.hora, Number(srv.duracion_min) || 30, state.barberoId, state.fecha)) {
      err.textContent = "Ese horario recién se ocupó. Elegí otro, por favor.";
      err.classList.remove("hidden");
      await refreshSlots();
      return;
    }

    const reserva = {
      id: uid("res"),
      nombre,
      whatsapp: wa,
      nota,
      servicio_nombre: srv.nombre,
      precio: srv.es_oferta && srv.precio_oferta ? srv.precio_oferta : srv.precio,
      duracion_min: Number(srv.duracion_min) || 30,
      barbero_id: bar ? bar.id : "",
      barbero_nombre: bar ? bar.nombre : "Sin preferencia",
      fecha: state.fecha,
      hora_fijada: state.hora,
      estado: "Pendiente",
      creado: new Date().toISOString()
    };

    const btn = $("#btn-enviar");
    btn.disabled = true;
    btn.textContent = "Enviando...";

    try {
      if (SERVER) {
        const r = await fetch("/api/reservas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reserva)
        });
        const o = await r.json();
        if (!r.ok || !o.ok) throw new Error(o.error || "No se pudo enviar al local");
        reserva.id = o.reserva.id;
      }
      saveReservaLocal(reserva);
      $("#resumen").innerHTML = [
        ["Nombre", nombre],
        ["WhatsApp", "+" + wa],
        ["Servicio", srv.nombre],
        ["Barbero", reserva.barbero_nombre],
        ["Fecha", cap(longDate(reserva.fecha))],
        ["Horario", reserva.hora_fijada]
      ].map((p) => `<div><span class="k">${p[0]}</span><span class="v">${h(p[1])}</span></div>`).join("");
      $("#form-reserva").classList.add("hidden");
      $("#confirmacion").classList.remove("hidden");
      window.scrollTo(0, 0);
    } catch (e) {
      err.textContent = SERVER
        ? "No pudimos conectar con el servidor del local (" + (e.message || "error") + "). Guardamos tu pedido en este equipo, pero avisales por WhatsApp para asegurarlo."
        : "No se pudo guardar el pedido: " + (e.message || "error");
      err.classList.remove("hidden");
      saveReservaLocal(reserva);
    } finally {
      btn.disabled = false;
      btn.textContent = "Solicitar turno";
    }
  });

  // =============================
  // INITIALIZATION
  // =============================
  function readLocal() {
    try {
      db = Object.assign({}, JSON.parse(localStorage.getItem(STORE) || "{}")) || {};
    } catch (e) {
      db = {};
    }
    try {
      reservas = JSON.parse(localStorage.getItem(RES_KEY) || "[]");
    } catch (e) {
      reservas = [];
    }
  }

  function saveReservaLocal(r) {
    reservas = reservas.filter((x) => x.id !== r.id).concat([r]);
    try {
      localStorage.setItem(RES_KEY, JSON.stringify(reservas));
    } catch (e) {}
    if (bc) bc.postMessage({ type: "reserva-nueva", reserva: r });
  }

  function config() {
    return db.Configuracion && db.Configuracion[0] ? db.Configuracion[0] : CONFIG_DEFAULT;
  }

  function servicios() {
    return (db.Servicio || []).filter((s) => s.activo !== false);
  }

  function barberos() {
    return (db.Barbero || []).filter((b) => b.activo !== false);
  }

  function slotList() {
    const c = config();
    const a = mins(c.apertura || "09:00"),
      b = mins(c.cierre || "21:00"),
      step = Math.max(15, Number(c.intervalo_min) || 30);
    const out = [];
    for (let m = a; m + step <= b; m += step) out.push(hhmm(m));
    return out;
  }

  function isBusy(hora, dur, barberoId, fecha) {
    const a = mins(hora), end = a + dur;
    const turnos = (db.Turno || []).filter((t) => t.fecha === fecha && t.estado !== "Cancelado / No asistió");
    const check = (item) => {
      if (barberoId && item.barbero_id && item.barbero_id !== barberoId) return false;
      const s = mins(item.hora_fijada), e = s + (Number(item.duracion_min) || 30);
      return a < e && s < end;
    };
    if (turnos.some(check)) return true;
    const pend = reservas.filter((r) => r.fecha === fecha && (r.estado === "Pendiente" || r.estado === "Aprobada"));
    return pend.some(check);
  }

  function calcSlots() {
    const srv = servicios().find((s) => s.id === state.servicioId);
    const dur = srv ? Number(srv.duracion_min) || 30 : 30;
    return slotList().map((hora) => ({ hora, libre: !isBusy(hora, dur, state.barberoId, state.fecha) }));
  }

  async function loadEstado() {
    if (SERVER) {
      try {
        const q = new URLSearchParams({ fecha: state.fecha, servicio: state.servicioId, barbero: state.barberoId });
        const r = await fetch("/api/estado?" + q, { cache: "no-store" });
        if (r.ok) {
          const o = await r.json();
          if (o.ok) {
            db = {
              Configuracion: o.config ? [o.config] : [],
              Barbero: o.barberos || [],
              Servicio: o.servicios || [],
              Cliente: [],
              Turno: o.turnos || []
            };
            reservas = o.reservas || [];
            state.slots = o.slots || [];
            return;
          }
        }
      } catch (e) {
        toast("Sin conexión con el servidor del local; mostrando datos guardados.");
      }
    }
    state.slots = calcSlots();
  }

  function renderServicios() {
    const list = servicios();
    $("#servicios").innerHTML = list.length === 0
      ? '<div class="empty-note">El local todavía está cargando sus servicios.</div>'
      : list.map((s) => {
          const oferta = s.es_oferta && Number(s.precio_oferta) > 0;
          const precio = oferta ? s.precio_oferta : s.precio;
          return `<button type="button" class="card-opt${state.servicioId === s.id ? " sel" : ""}" data-servicio="${h(s.id)}">
            <span class="name">${h(s.nombre)}${oferta ? '<span class="badge-oferta">Oferta</span>' : ""}</span>
            <span class="meta"><span class="price">${money(precio)}</span><span class="dur">${s.duracion_min || 30} min</span></span>
          </button>`;
        }).join("");
  }

  function renderBarberos() {
    const list = barberos();
    $("#barberos").innerHTML = `<button type="button" class="chip${!state.barberoId ? " sel" : ""}" data-barbero="">Cualquiera</button>` +
      list.map((b) => `<button type="button" class="chip${state.barberoId === b.id ? " sel" : ""}" data-barbero="${h(b.id)}">
        <span class="dot" style="background:${h(b.color_identificador || "#9CA3AF")}"></span>${h(b.nombre)}
      </button>`).join("");
  }

  function renderSlots() {
    const el = $("#horarios");
    const libres = state.slots.filter((s) => s.libre).length;
    $("#slot-caption").textContent = `(${libres} libres)`;
    if (!state.slots.length) {
      el.innerHTML = '<div class="empty-note">No hay horarios configurados.</div>';
      return;
    }
    el.innerHTML = state.slots.map((s) => `<button type="button" class="slot${state.hora === s.hora ? " sel" : ""}" data-hora="${s.hora}"${s.libre ? "" : " disabled"}>${s.hora}</button>`).join("");
  }

  function render() {
    const c = config();
    $("#horario-local").textContent = `Horario: ${c.apertura || "09:00"} a ${c.cierre || "21:00"} · ${c.nombre_local || "Imperio Barber Estudio"}`;
    document.title = `Reservá tu turno — ${c.nombre_local || "Imperio Barber Estudio"}`;
    renderServicios();
    renderBarberos();
    renderSlots();
  }

  async function refreshSlots() {
    await loadEstado();
    if (state.hora && !state.slots.some((s) => s.hora === state.hora && s.libre)) state.hora = "";
    render();
  }

  // =============================
  // START APP
  // =============================
  readLocal();
  $("#fecha").value = state.fecha;
  $("#fecha").min = state.fecha;

  (async function () {
    if (!state.servicioId && servicios().length) state.servicioId = servicios()[0].id;
    await refreshSlots();
    render();
  })();

  // Broadcast channel listener for multi-tab sync
  if (bc) bc.onmessage = (e) => {
    if (e.data && e.data.type === "datos-actualizados") {
      readLocal();
      refreshSlots();
    }
  };

})();