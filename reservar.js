/* Imperio Barber Estudio — Página pública de reservas.
   Funciona offline con localStorage, pero está preparada para conectarse
   a un servicio en la nube (Formspree, Netlify Forms, o backend propio).
   El admin ve las reservas que vienen del cliente. */

(function () {
  "use strict";
  const DB_KEY = "imperio_barber_publico_v1";
  const RES_KEY = "imperio_barber_reservas_v1";
  const CHANNEL = "imperio-barber-publico";
  const SERVER = location.protocol === "http:" || location.protocol === "https:";
  const CONFIG_DEFAULT = { nombre_local: "Imperio Barber Estudio", apertura: "09:00", cierre: "21:00", intervalo_min: 30 };
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const mins = (t) => { const a = String(t || "00:00").split(":").map(Number); return (a[0] || 0) * 60 + (a[1] || 0); };
  const hhmm = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const money = (v) => "$ " + (Number(v) || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });
  const longDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(y, m - 1, d)); };
  const uid = (p) => p + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  const toast = (msg) => {
    const r = $("#toast-root");
    r.innerHTML = '<div class="toast">' + h(msg) + "</div>";
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { r.innerHTML = ""; }, 4000);
  };
  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;

  let db = { Configuracion: [], Barbero: [], Servicio: [], Cliente: [], Turno: [] };
  let reservas = [];
  let state = { servicioId: "", barberoId: "", fecha: fmt(new Date()), hora: "", slots: [] };

  // =============================
  // CONFIGURATION & HELPERS
  // =============================
  function config() { return db.Configuracion && db.Configuracion[0] ? db.Configuracion[0] : CONFIG_DEFAULT; }
  function servicios() { return (db.Servicio || []).filter((s) => s.activo !== false); }
  function barberos() { return (db.Barbero || []).filter((b) => b.activo !== false); }

  function slotList() {
    const c = config();
    const a = mins(c.apertura || "09:00"), b = mins(c.cierre || "21:00"), step = Math.max(15, Number(c.intervalo_min) || 30);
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
    const dur = srv ? (Number(srv.duracion_min) || 30) : 30;
    return slotList().map((hora) => ({ hora, libre: !isBusy(hora, dur, state.barberoId, state.fecha) }));
  }

  // =============================
  // RENDER FUNCTIONS
  // =============================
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

  // =============================
  // LOAD & SYNC
  // =============================
  function readLocal() {
    try { reservas = JSON.parse(localStorage.getItem(RES_KEY) || "[]"); } catch (e) { reservas = []; }
    try {
      const stored = localStorage.getItem(DB_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        db.Configuracion = parsed.Configuracion || [];
        db.Barbero = parsed.Barbero || [];
        db.Servicio = parsed.Servicio || [];
        db.Cliente = parsed.Cliente || [];
        db.Turno = parsed.Turno || [];
      }
    } catch (e) {}
  }

  function saveReservaLocal(r) {
    reservas = reservas.filter((x) => x.id !== r.id).concat([r]);
    try { localStorage.setItem(RES_KEY, JSON.stringify(reservas)); } catch (e) {}
    if (bc) bc.postMessage({ type: "reserva-nueva", reserva: r });
  }

  // =============================
  // EVENT LISTENERS
  // =============================
  document.addEventListener("click", (ev) => {
    const sBtn = ev.target.closest("[data-servicio]");
    if (sBtn) { state.servicioId = sBtn.getAttribute("data-servicio"); refreshSlots(); return; }
    const bBtn = ev.target.closest("[data-barbero]");
    if (bBtn) { state.barberoId = bBtn.getAttribute("data-barbero"); refreshSlots(); return; }
    const hBtn = ev.target.closest("[data-hora]");
    if (hBtn && !hBtn.disabled) { state.hora = hBtn.getAttribute("data-hora"); renderSlots(); return; }

    if (ev.target.id === "btn-otra") {
      $("#confirmacion").classList.add("hidden");
      $("#form-reserva").classList.remove("hidden");
      state.hora = "";
      $("#form-reserva").reset();
      refreshSlots();
      window.scrollTo(0, 0);
    }
  });

  document.addEventListener("change", (ev) => {
    if (ev.target.id === "fecha") { state.fecha = ev.target.value; refreshSlots(); }
  });

  document.addEventListener("input", (ev) => {
    if (ev.target.id === "whatsapp") {
      ev.target.value = ev.target.value.replace(/[^\d\s()+-]/g, "");
    }
  });

  // Form submission - THE KEY PART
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
    if (nombre.length < 2) { err.textContent = "Ingresá tu nombre y apellido."; err.classList.remove("hidden"); $("#nombre").focus(); return; }
    if (wa.length < 8 || wa.length > 15) { err.textContent = "Ingresá un número de WhatsApp válido con código de país."; err.classList.remove("hidden"); $("#whatsapp").focus(); return; }
    if (!srv) { err.textContent = "Elegí un servicio."; err.classList.remove("hidden"); return; }
    if (!state.fecha) { err.textContent = "Elegí una fecha."; err.classList.remove("hidden"); return; }
    if (!state.hora) { err.textContent = "Elegí un horario disponible."; err.classList.remove("hidden"); return; }

    // Check availability
    if (isBusy(state.hora, Number(srv.duracion_min) || 30, state.barberoId, state.fecha)) {
      err.textContent = "Ese horario recién se ocupó. Elegí otro, por favor.";
      err.classList.remove("hidden"); await refreshSlots(); return;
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
      estado: "Pendiente", // Wait for admin to approve
      creado: new Date().toISOString(),
      desdeAdmin: false
    };

    const btn = $("#btn-enviar");
    btn.disabled = true;
    btn.textContent = "Enviando...";

    try {
      // --- IMPORTANTE: AQUÍ ES DONDE SE PUBLICA ---
      // Opción A: Guardar solo en localStorage (funciona offline)
      saveReservaLocal(reserva);
      
      // Opción B: DESCOMENTAR y configurar tu URL de Formspree a continuación
      /* 
      if (SERVER) {
        const fr = await fetch("https://formspree.io/f/TU_FORMSPREE_ID", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reserva)
        });
        const fo = await fr.json();
        if (!fr.ok) throw new Error(fo.error || "Error en Formspree");
        // Formspree ya envió el email/guardó la reserva
      }
      */

      // Show confirmation (mismo código de siempre)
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
        ? "Error de conexión. Tu reserva se guardó localmente, pero el admin no la recibió." + (e.message || "")
        : "No se pudo guardar el pedido: " + (e.message || "error");
      err.classList.remove("hidden");
      saveReservaLocal(reserva); // Fallback: guardar localmenteaunque falle el envío
    } finally {
      btn.disabled = false;
      btn.textContent = "Solicitar turno";
    }
  });

  // Helper
  const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : "";

  // Init
  readLocal();
  $("#fecha").value = state.fecha;
  $("#fecha").min = state.fecha;

  (async function () {
    if (!state.servicioId && servicios().length) state.servicioId = servicios()[0].id;
    await refreshSlots();
    render();
  })();

  // Broadcast listener for admin panel
  if (bc) bc.onmessage = (e) => {
    if (e.data && e.data.type === "reserva-nueva") {
      console.log("Nueva reserva pública:", e.data.reserva);
    }
  };

})();