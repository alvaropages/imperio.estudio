/* Datos reconstruidos de Imperio Barber Estudio (Base44 app 6b049afbfb17c9d70fe09f9a).
   Estado público: colecciones vacías. Los datos de demostración son etiquetados y opcionales. */
(function () {
  const CONFIG_DEFAULT = {
    nombre_local: "Imperio Barber Estudio",
    apertura: "09:00",
    cierre: "21:00",
    intervalo_min: 30
  };
  const ESTADOS = ["Agendado", "En atención", "Realizado y Cobrado", "Cancelado / No asistió"];
  const MEDIOS = ["Efectivo", "Tarjeta", "Transferencia", "Mercado Pago"];
  const COLORES = ["#3B82F6", "#10B981", "#8B5CF6", "#F59E0B", "#EC4899", "#06B6D4"];
  const ESTILOS_ESTADO = {
    "Agendado": { short: "Agendado", color: "#3B82F6" },
    "En atención": { short: "En atención", color: "#EAB308" },
    "Realizado y Cobrado": { short: "Realizado", color: "#22C55E" },
    "Cancelado / No asistió": { short: "Cancelado", color: "#EF4444" }
  };

  const vacio = function () {
    return { Configuracion: [], Barbero: [], Servicio: [], Cliente: [], Turno: [] };
  };

  const fmt = function (d) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  };
  const addDays = function (dateStr, n) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d + n);
    return fmt(dt);
  };

  const demo = function () {
    const hoy = fmt(new Date());
    const cfg = Object.assign({ id: "cfg-1" }, CONFIG_DEFAULT);
    const barberos = [
      { id: "bar-1", nombre: "Mateo", color_identificador: COLORES[0], activo: true, created_date: new Date().toISOString() },
      { id: "bar-2", nombre: "Lucas", color_identificador: COLORES[1], activo: true, created_date: new Date().toISOString() },
      { id: "bar-3", nombre: "Sofía", color_identificador: COLORES[2], activo: true, created_date: new Date().toISOString() }
    ];
    const servicios = [
      { id: "srv-1", nombre: "Corte clásico", precio: 12000, duracion_min: 30, activo: true, es_oferta: false, precio_oferta: 0 },
      { id: "srv-2", nombre: "Corte + barba", precio: 18000, duracion_min: 60, activo: true, es_oferta: true, precio_oferta: 15000 },
      { id: "srv-3", nombre: "Barba", precio: 8000, duracion_min: 30, activo: true, es_oferta: false, precio_oferta: 0 },
      { id: "srv-4", nombre: "Corte infantil", precio: 10000, duracion_min: 30, activo: true, es_oferta: false, precio_oferta: 0 },
      { id: "srv-5", nombre: "Fade + diseño", precio: 15000, duracion_min: 45, activo: true, es_oferta: false, precio_oferta: 0 },
      { id: "srv-6", nombre: "Combo completo", precio: 22000, duracion_min: 75, activo: true, es_oferta: true, precio_oferta: 19000 }
    ];
    const clientes = [
      { id: "cli-1", nombre: "Martín García", telefono: "11 5555-5555", tipo: "Habitual", notas: "Tijera, lateral bajo", fecha_ultimo_corte: addDays(hoy, -14) },
      { id: "cli-2", nombre: "Julián Pérez", telefono: "11 4444-2222", tipo: "Habitual", notas: "Fade + barba con toalla caliente", fecha_ultimo_corte: addDays(hoy, -21) },
      { id: "cli-3", nombre: "Diego López", telefono: "", tipo: "Cliente del día", notas: "", fecha_ultimo_corte: "" },
      { id: "cli-4", nombre: "Facundo Ruiz", telefono: "11 6123-4567", tipo: "Habitual", notas: "No usar perfume", fecha_ultimo_corte: addDays(hoy, -9) },
      { id: "cli-5", nombre: "Tomás Fernández", telefono: "11 5987-6543", tipo: "Habitual", notas: "Corte 15 mm arriba", fecha_ultimo_corte: addDays(hoy, -30) },
      { id: "cli-6", nombre: "Nicolás Romero", telefono: "", tipo: "Cliente del día", notas: "", fecha_ultimo_corte: "" }
    ];
    const T = function (id, barbero_id, cliente, servicio, fecha, hora, duracion, estado, origen, monto, medio) {
      return {
        id: id, barbero_id: barbero_id,
        cliente_id: cliente && cliente.id ? cliente.id : null,
        cliente_nombre: cliente ? cliente.nombre : "Sin nombre",
        cliente_telefono: "", nuevo_cliente: false,
        servicio_nombre: servicio.nombre,
        fecha: fecha, hora_fijada: hora, duracion_min: duracion,
        origen: origen, estado: estado,
        monto_cobrado: monto || 0, medio_pago: medio || ""
      };
    };
    const turnos = [
      T("t-1", "bar-1", clientes[0], servicios[1], hoy, "09:00", 60, "Realizado y Cobrado", "Agendado", 15000, "Efectivo"),
      T("t-2", "bar-2", clientes[1], servicios[0], hoy, "09:30", 30, "Realizado y Cobrado", "Agendado", 12000, "Mercado Pago"),
      T("t-3", "bar-1", clientes[3], servicios[2], hoy, "10:30", 30, "En atención", "Cliente del día", 0, ""),
      T("t-4", "bar-3", clientes[4], servicios[4], hoy, "11:00", 45, "Agendado", "Agendado", 0, ""),
      T("t-5", "bar-2", clientes[5], servicios[0], hoy, "11:30", 30, "En atención", "Cliente del día", 0, ""),
      T("t-6", "bar-1", clientes[1], servicios[5], hoy, "13:00", 75, "Agendado", "Agendado", 0, ""),
      T("t-7", "bar-3", clientes[0], servicios[3], hoy, "14:30", 30, "Cancelado / No asistió", "Agendado", 0, ""),
      T("t-8", "bar-2", clientes[3], servicios[1], hoy, "16:00", 60, "Agendado", "Agendado", 0, ""),
      T("t-9", "bar-1", clientes[4], servicios[0], addDays(hoy, 1), "10:00", 30, "Agendado", "Agendado", 0, ""),
      T("t-10", "bar-3", clientes[0], servicios[4], addDays(hoy, 2), "15:00", 45, "Agendado", "Agendado", 0, ""),
      T("t-11", "bar-2", clientes[1], servicios[5], addDays(hoy, -1), "17:00", 75, "Realizado y Cobrado", "Agendado", 19000, "Transferencia")
    ];
    return { Configuracion: [cfg], Barbero: barberos, Servicio: servicios, Cliente: clientes, Turno: turnos };
  };

  window.IBD = {
    CONFIG_DEFAULT: CONFIG_DEFAULT,
    ESTADOS: ESTADOS,
    MEDIOS: MEDIOS,
    COLORES: COLORES,
    ESTILOS_ESTADO: ESTILOS_ESTADO,
    vacio: vacio,
    demo: demo,
    fmt: fmt,
    addDays: addDays
  };
})();
