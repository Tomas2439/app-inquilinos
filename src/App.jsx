import { useState, useEffect, useCallback } from "react";
import { supabase } from "./supabaseClient";

// ---------- constantes ----------

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const CATEGORIAS = [
  { key: "luz", label: "Luz" },
  { key: "gas", label: "Gas" },
  { key: "inmobiliario", label: "Inmobiliario" },
  { key: "municipal", label: "Municipal" },
  { key: "internet", label: "Internet" },
  { key: "agua", label: "Agua" },
];

const OTROS = [
  { key: "expensas", label: "Expensas" },
  { key: "arreglos", label: "Arreglos" },
];

const TODOS_LOS_CAMPOS = [...CATEGORIAS, ...OTROS];

const money = (n) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  }).format(n || 0);

const uid = () =>
  (crypto.randomUUID && crypto.randomUUID()) ||
  `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const ultimoAlquiler = (facturasOrdenadas) => {
  const conAlquiler = facturasOrdenadas.find((f) => Number(f.alquiler) > 0);
  return conAlquiler ? conAlquiler.alquiler : "";
};

const totalFactura = (f) =>
  (Number(f.alquiler) || 0) +
  TODOS_LOS_CAMPOS.reduce((acc, c) => acc + (Number(f.montos?.[c.key]) || 0), 0);

const facturaVacia = (propiedadId, alquilerSugerido = "") => ({
  id: uid(),
  propiedadId,
  mes: new Date().getMonth(),
  anio: new Date().getFullYear(),
  alquiler: alquilerSugerido,
  montos: Object.fromEntries(TODOS_LOS_CAMPOS.map((c) => [c.key, ""])),
  arreglosDesc: "",
  pagado: false,
  creada: Date.now(),
});

// ---------- mapeo snake_case ↔ camelCase ----------

/** Convierte una fila de Supabase (snake_case) al objeto que usa el componente. */
function filaAPropiedad(row) {
  return {
    id: row.id,
    nombre: row.nombre,
    inquilino: row.inquilino,
    direccion: row.direccion,
    email: row.email ?? "",
  };
}

/** Convierte el objeto del componente al formato de columnas de la tabla `propiedades`. */
function propiedadAFila(p) {
  return {
    nombre: p.nombre,
    inquilino: p.inquilino,
    direccion: p.direccion,
    email: p.email || null,
  };
}

/** Convierte una fila de Supabase (snake_case) al objeto que usa el componente. */
function filaAFactura(row) {
  return {
    id: row.id,
    propiedadId: row.propiedad_id,
    mes: row.mes,
    anio: row.anio,
    alquiler: row.alquiler ?? "",
    montos: row.montos ?? Object.fromEntries(TODOS_LOS_CAMPOS.map((c) => [c.key, ""])),
    arreglosDesc: row.arreglos_desc ?? "",
    pagado: row.pagado ?? false,
    creada: row.creada ? new Date(row.creada).getTime() : Date.now(),
  };
}

/** Convierte el objeto del componente al formato de columnas de la tabla `facturas`. */
function facturaAFila(f) {
  return {
    propiedad_id: f.propiedadId,
    mes: f.mes,
    anio: f.anio,
    alquiler: f.alquiler === "" ? null : Number(f.alquiler),
    montos: f.montos,
    arreglos_desc: f.arreglosDesc || null,
    pagado: f.pagado,
  };
}

// ---------- capa de acceso a datos (Supabase) ----------

async function cargarPropiedades() {
  const { data, error } = await supabase
    .from("propiedades")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(filaAPropiedad);
}

async function cargarFacturas() {
  const { data, error } = await supabase
    .from("facturas")
    .select("*")
    .order("anio", { ascending: false })
    .order("mes", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(filaAFactura);
}

async function insertarPropiedad(propiedad) {
  const { data, error } = await supabase
    .from("propiedades")
    .insert(propiedadAFila(propiedad))
    .select()
    .single();
  if (error) throw error;
  return filaAPropiedad(data);
}

async function actualizarPropiedadDB(id, campos) {
  const { error } = await supabase
    .from("propiedades")
    .update(propiedadAFila(campos))
    .eq("id", id);
  if (error) throw error;
}

async function eliminarPropiedadDB(id) {
  const { error } = await supabase.from("propiedades").delete().eq("id", id);
  if (error) throw error;
}

async function upsertFactura(factura) {
  const { error } = await supabase
    .from("facturas")
    .upsert({ id: factura.id, ...facturaAFila(factura) });
  if (error) throw error;
}

async function eliminarFacturaDB(id) {
  const { error } = await supabase.from("facturas").delete().eq("id", id);
  if (error) throw error;
}

// ---------- app ----------

export default function App() {
  const [cargando, setCargando] = useState(true);
  const [propiedades, setPropiedades] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [propSeleccionada, setPropSeleccionada] = useState(null);
  const [vista, setVista] = useState("lista"); // lista | nueva | detalle
  const [facturaActiva, setFacturaActiva] = useState(null);
  const [mostrarNuevaProp, setMostrarNuevaProp] = useState(false);
  const [editandoProp, setEditandoProp] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState(false);

  // Carga inicial desde Supabase
  useEffect(() => {
    (async () => {
      try {
        const [props, facts] = await Promise.all([cargarPropiedades(), cargarFacturas()]);
        setPropiedades(props);
        setFacturas(facts);
        if (props.length) setPropSeleccionada(props[0].id);
      } catch (e) {
        console.error("Error al cargar datos:", e);
        setErrorGuardado(true);
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  const mostrarError = useCallback(() => {
    setErrorGuardado(true);
    // Oculta el aviso después de 6 segundos
    setTimeout(() => setErrorGuardado(false), 6000);
  }, []);

  // ---- propiedades ----

  const agregarPropiedad = useCallback(async (nombre, inquilino, direccion, email) => {
    const borrador = { id: uid(), nombre, inquilino, direccion, email };
    try {
      const guardada = await insertarPropiedad(borrador);
      setPropiedades((prev) => [...prev, guardada]);
      setPropSeleccionada(guardada.id);
      setMostrarNuevaProp(false);
    } catch (e) {
      console.error("Error al agregar propiedad:", e);
      mostrarError();
    }
  }, [mostrarError]);

  const actualizarPropiedad = useCallback(async (id, nombre, inquilino, direccion, email) => {
    const campos = { nombre, inquilino, direccion, email };
    try {
      await actualizarPropiedadDB(id, campos);
      setPropiedades((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...campos } : p))
      );
      setEditandoProp(false);
    } catch (e) {
      console.error("Error al actualizar propiedad:", e);
      mostrarError();
    }
  }, [mostrarError]);

  const eliminarPropiedad = useCallback(async (id) => {
    try {
      // Las facturas se eliminan en cascada por la FK en Supabase (ON DELETE CASCADE)
      await eliminarPropiedadDB(id);
      setPropiedades((prev) => {
        const restantes = prev.filter((p) => p.id !== id);
        if (propSeleccionada === id) {
          setPropSeleccionada(restantes[0]?.id ?? null);
        }
        return restantes;
      });
      setFacturas((prev) => prev.filter((f) => f.propiedadId !== id));
    } catch (e) {
      console.error("Error al eliminar propiedad:", e);
      mostrarError();
    }
  }, [propSeleccionada, mostrarError]);

  // ---- facturas ----

  const guardarFactura = useCallback(async (factura) => {
    try {
      await upsertFactura(factura);
      setFacturas((prev) => {
        const existe = prev.some((f) => f.id === factura.id);
        return existe
          ? prev.map((f) => (f.id === factura.id ? factura : f))
          : [...prev, factura];
      });
      setVista("lista");
    } catch (e) {
      console.error("Error al guardar factura:", e);
      mostrarError();
    }
  }, [mostrarError]);

  const eliminarFactura = useCallback(async (id) => {
    try {
      await eliminarFacturaDB(id);
      setFacturas((prev) => prev.filter((f) => f.id !== id));
    } catch (e) {
      console.error("Error al eliminar factura:", e);
      mostrarError();
    }
  }, [mostrarError]);

  const togglePagada = useCallback((factura) => {
    guardarFactura({ ...factura, pagado: !factura.pagado });
  }, [guardarFactura]);

  // ---- derivados ----

  const propiedadActual = propiedades.find((p) => p.id === propSeleccionada);
  const facturasDeProp = facturas
    .filter((f) => f.propiedadId === propSeleccionada)
    .sort((a, b) => b.anio - a.anio || b.mes - a.mes);

  if (cargando) {
    return (
      <div style={styles.page}>
        <FontStyles />
        <div style={{ padding: 40, color: "var(--ink-soft)" }}>Cargando registro…</div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <FontStyles />
      <header style={styles.header} className="no-print">
        <div>
          <div style={styles.eyebrow}>Registro de alquileres</div>
          <h1 style={styles.h1}>Cuaderno de facturación</h1>
        </div>
      </header>

      {errorGuardado && (
        <div style={styles.avisoError} className="no-print">
          No se pudo guardar el último cambio. Los datos se mantienen en esta
          sesión, pero podrían no persistir.
        </div>
      )}

      <div style={styles.layout}>
        <aside style={styles.sidebar} className="no-print">
          <div style={styles.sidebarTitulo}>Propiedades</div>
          <ul style={styles.listaProps}>
            {propiedades.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => {
                    setPropSeleccionada(p.id);
                    setVista("lista");
                    setEditandoProp(false);
                  }}
                  style={{
                    ...styles.itemProp,
                    ...(p.id === propSeleccionada ? styles.itemPropActivo : {}),
                  }}
                >
                  <span style={styles.itemPropNombre}>{p.nombre}</span>
                  <span style={styles.itemPropInquilino}>{p.inquilino}</span>
                </button>
              </li>
            ))}
          </ul>

          {mostrarNuevaProp ? (
            <FormPropiedad
              onGuardar={agregarPropiedad}
              onCancelar={() => setMostrarNuevaProp(false)}
            />
          ) : (
            <button
              style={styles.botonSecundario}
              onClick={() => setMostrarNuevaProp(true)}
            >
              + Agregar propiedad
            </button>
          )}
        </aside>

        <main style={styles.main}>
          {!propiedadActual ? (
            <div style={styles.vacio}>
              <p>Todavía no cargaste ninguna propiedad.</p>
              <p style={{ color: "var(--ink-soft)" }}>
                Agregá una desde el panel de la izquierda para empezar a
                registrar facturas.
              </p>
            </div>
          ) : vista === "nueva" ? (
            <FormFactura
              inicial={
                facturaActiva ||
                facturaVacia(propiedadActual.id, ultimoAlquiler(facturasDeProp))
              }
              propiedad={propiedadActual}
              onGuardar={guardarFactura}
              onCancelar={() => setVista("lista")}
            />
          ) : vista === "detalle" && facturaActiva ? (
            <VistaFactura
              factura={facturaActiva}
              propiedad={propiedadActual}
              onVolver={() => setVista("lista")}
              onEditar={() => setVista("nueva")}
            />
          ) : (
            <>
              {editandoProp ? (
                <div style={{ marginBottom: 20 }} className="no-print">
                  <h2 style={styles.h2}>Editar propiedad</h2>
                  <FormPropiedad
                    inicial={propiedadActual}
                    onGuardar={(nombre, inquilino, direccion, email) =>
                      actualizarPropiedad(propiedadActual.id, nombre, inquilino, direccion, email)
                    }
                    onCancelar={() => setEditandoProp(false)}
                  />
                </div>
              ) : (
                <div style={styles.tituloPropiedad} className="no-print">
                  <div>
                    <h2 style={styles.h2}>{propiedadActual.nombre}</h2>
                    <div style={{ color: "var(--ink-soft)" }}>
                      {propiedadActual.inquilino} · {propiedadActual.direccion}
                      {propiedadActual.email ? ` · ${propiedadActual.email}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      style={styles.botonPrimario}
                      onClick={() => {
                        setFacturaActiva(null);
                        setVista("nueva");
                      }}
                    >
                      + Nueva factura
                    </button>
                    <button
                      style={styles.botonEditar}
                      onClick={() => setEditandoProp(true)}
                    >
                      Editar propiedad
                    </button>
                    <button
                      style={styles.botonEliminar}
                      onClick={() => {
                        if (confirm(`¿Eliminar "${propiedadActual.nombre}" y todas sus facturas?`)) {
                          eliminarPropiedad(propiedadActual.id);
                        }
                      }}
                    >
                      Eliminar propiedad
                    </button>
                  </div>
                </div>
              )}

              {facturasDeProp.length === 0 ? (
                <div style={styles.vacio}>
                  Todavía no hay facturas cargadas para esta propiedad.
                </div>
              ) : (
                <table style={styles.tabla} className="no-print">
                  <thead>
                    <tr>
                      <th style={styles.th}>Período</th>
                      <th style={{ ...styles.th, textAlign: "right" }}>Alquiler</th>
                      <th style={{ ...styles.th, textAlign: "right" }}>Total</th>
                      <th style={styles.th}>Estado</th>
                      <th style={styles.th}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {facturasDeProp.map((f) => (
                      <tr key={f.id} style={styles.tr}>
                        <td style={styles.td}>
                          {MESES[f.mes]} {f.anio}
                        </td>
                        <td style={{ ...styles.td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                          {money(f.alquiler)}
                        </td>
                        <td style={{ ...styles.td, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                          {money(totalFactura(f))}
                        </td>
                        <td style={styles.td}>
                          <button
                            onClick={() => togglePagada(f)}
                            style={{
                              ...styles.estadoBadge,
                              ...(f.pagado ? styles.estadoPagado : styles.estadoPendiente),
                            }}
                          >
                            {f.pagado ? "Pagada" : "Pendiente"}
                          </button>
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          <button
                            style={styles.link}
                            onClick={() => {
                              setFacturaActiva(f);
                              setVista("detalle");
                            }}
                          >
                            Ver
                          </button>
                          <button
                            style={styles.link}
                            onClick={() => {
                              setFacturaActiva(f);
                              setVista("nueva");
                            }}
                          >
                            Editar
                          </button>
                          <button
                            style={{ ...styles.link, color: "var(--wine)" }}
                            onClick={() => {
                              if (confirm("¿Eliminar esta factura?")) eliminarFactura(f.id);
                            }}
                          >
                            Borrar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

// ---------- subcomponentes ----------

function FontStyles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Inter:wght@400;500;600&display=swap');
      :root {
        --paper: #F5F1E6;
        --paper-line: #E3DCC8;
        --ink: #2A2C24;
        --ink-soft: #706A58;
        --forest: #2F4B3C;
        --forest-dark: #1F332A;
        --wine: #7C2D3B;
        --gold: #B08A2E;
      }
      @page {
        margin: 15mm;
      }

      @media print {
        .no-print { display: none !important; }

        /* Todo el árbol de contenedores: sin restricciones de ancho ni padding */
        html, body, body * {
          background: white !important;
          color: black !important;
        }

        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          max-width: none !important;
        }

        /* Aplanar todos los divs contenedores que Vite/React genera */
        #root,
        #root > div,
        #root > div > main,
        #root > div > div {
          display: block !important;
          width: 100% !important;
          max-width: none !important;
          padding: 0 !important;
          margin: 0 !important;
          grid-template-columns: none !important;
        }

        /* El recibo ocupa toda la hoja */
        .recibo-print {
          max-width: 100% !important;
          width: 100% !important;
          border: none !important;
          box-shadow: none !important;
          padding: 0 !important;
          background: white !important;
          box-sizing: border-box !important;
        }

        /* Tipografía un poco más grande para que llene bien la hoja */
        .recibo-print * {
          font-size: 13pt !important;
        }

        .recibo-print h2 {
          font-size: 22pt !important;
        }

        .recibo-print td {
          padding: 10px 0 !important;
        }
      }
      button { font-family: inherit; cursor: pointer; }
      input, select { font-family: inherit; }
    `}</style>
  );
}

function FormPropiedad({ inicial, onGuardar, onCancelar }) {
  const [nombre, setNombre] = useState(inicial?.nombre || "");
  const [inquilino, setInquilino] = useState(inicial?.inquilino || "");
  const [direccion, setDireccion] = useState(inicial?.direccion || "");
  const [email, setEmail] = useState(inicial?.email || "");

  return (
    <div style={styles.formPropiedad}>
      <input
        style={styles.input}
        placeholder="Nombre (ej: Depto Centro)"
        value={nombre}
        onChange={(e) => setNombre(e.target.value)}
        autoFocus
      />
      <input
        style={styles.input}
        placeholder="Inquilino"
        value={inquilino}
        onChange={(e) => setInquilino(e.target.value)}
      />
      <input
        style={styles.input}
        placeholder="Dirección del departamento"
        value={direccion}
        onChange={(e) => setDireccion(e.target.value)}
      />
      <input
        style={styles.input}
        type="email"
        placeholder="Email del inquilino"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <button
          style={styles.botonPrimario}
          disabled={!nombre.trim()}
          onClick={() =>
            onGuardar(nombre.trim(), inquilino.trim(), direccion.trim(), email.trim())
          }
        >
          Guardar
        </button>
        <button style={styles.botonSecundario} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function FormFactura({ inicial, propiedad, onGuardar, onCancelar }) {
  const [factura, setFactura] = useState(inicial);

  const setMonto = (key, valor) =>
    setFactura((f) => ({ ...f, montos: { ...f.montos, [key]: valor } }));

  const total = totalFactura(factura);

  return (
    <div style={styles.formFactura}>
      <h2 style={styles.h2}>
        {facturaExiste(inicial) ? "Editar factura" : "Nueva factura"} — {propiedad.nombre}
      </h2>

      <div style={styles.filaCampos}>
        <label style={styles.label}>
          Mes
          <select
            style={styles.input}
            value={factura.mes}
            onChange={(e) => setFactura((f) => ({ ...f, mes: Number(e.target.value) }))}
          >
            {MESES.map((m, i) => (
              <option key={m} value={i}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label style={styles.label}>
          Año
          <input
            style={styles.input}
            type="number"
            value={factura.anio}
            onChange={(e) => setFactura((f) => ({ ...f, anio: Number(e.target.value) }))}
          />
        </label>
      </div>

      <div style={styles.seccionTitulo}>Alquiler</div>
      <label style={styles.label}>
        Monto del alquiler
        <input
          style={styles.input}
          type="number"
          inputMode="decimal"
          placeholder="0"
          value={factura.alquiler}
          onChange={(e) => setFactura((f) => ({ ...f, alquiler: e.target.value }))}
        />
      </label>
      <div style={styles.notaAyuda}>
        Se actualiza cada 3 meses según el ICL (BCRA). El valor se sugiere
        automáticamente a partir de la última factura cargada — revisalo y
        ajustalo cuando corresponda la actualización.
      </div>

      <div style={styles.seccionTitulo}>Servicios a facturar</div>
      <div style={styles.gridMontos}>
        {CATEGORIAS.map((c) => (
          <label key={c.key} style={styles.label}>
            {c.label}
            <input
              style={styles.input}
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={factura.montos[c.key]}
              onChange={(e) => setMonto(c.key, e.target.value)}
            />
          </label>
        ))}
      </div>

      <div style={styles.seccionTitulo}>Otros datos</div>
      <div style={styles.gridMontos}>
        <label style={styles.label}>
          Expensas
          <input
            style={styles.input}
            type="number"
            inputMode="decimal"
            placeholder="0"
            value={factura.montos.expensas}
            onChange={(e) => setMonto("expensas", e.target.value)}
          />
        </label>
        <label style={styles.label}>
          Arreglos
          <input
            style={styles.input}
            type="number"
            inputMode="decimal"
            placeholder="0"
            value={factura.montos.arreglos}
            onChange={(e) => setMonto("arreglos", e.target.value)}
          />
        </label>
      </div>
      <label style={{ ...styles.label, marginTop: 4 }}>
        Descripción del arreglo (opcional)
        <input
          style={styles.input}
          placeholder="Ej: reparación de la canilla del baño"
          value={factura.arreglosDesc}
          onChange={(e) => setFactura((f) => ({ ...f, arreglosDesc: e.target.value }))}
        />
      </label>

      <div style={styles.totalBox}>
        <span>Total del período</span>
        <span style={styles.totalMonto}>{money(total)}</span>
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
        <button style={styles.botonPrimario} onClick={() => onGuardar(factura)}>
          Guardar factura
        </button>
        <button style={styles.botonSecundario} onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function facturaExiste(f) {
  return Object.values(f.montos || {}).some((v) => v !== "" && v !== undefined);
}

function armarMailto(factura, propiedad) {
  const total = totalFactura(factura);
  const asunto = `Factura de alquiler - ${MESES[factura.mes]} ${factura.anio} - ${propiedad.nombre}`;
  const lineas = [
    `Hola ${propiedad.inquilino || ""},`.trim(),
    "",
    `Te comparto el detalle de la factura de ${MESES[factura.mes]} ${factura.anio}:`,
    "",
    Number(factura.alquiler) > 0 ? `- Alquiler: ${money(factura.alquiler)}` : null,
    ...TODOS_LOS_CAMPOS.filter((c) => Number(factura.montos[c.key]) > 0).map(
      (c) => `- ${c.label}: ${money(factura.montos[c.key])}`
    ),
    factura.arreglosDesc ? `  (Arreglos: ${factura.arreglosDesc})` : null,
    "",
    `Total a pagar: ${money(total)}`,
    "",
    "Saludos.",
  ].filter((l) => l !== null);

  const cuerpo = lineas.join("\n");
  return `mailto:${encodeURIComponent(propiedad.email || "")}?subject=${encodeURIComponent(
    asunto
  )}&body=${encodeURIComponent(cuerpo)}`;
}

function VistaFactura({ factura, propiedad, onVolver, onEditar }) {
  const total = totalFactura(factura);
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }} className="no-print">
        <button style={styles.botonSecundario} onClick={onVolver}>
          ← Volver
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={styles.botonEditar} onClick={onEditar}>
            Editar
          </button>
          {propiedad.email && (
            <a
              href={armarMailto(factura, propiedad)}
              style={{ ...styles.botonMail, textDecoration: "none", display: "inline-block" }}
            >
              Enviar por mail
            </a>
          )}
          <button style={styles.botonEliminar} onClick={() => window.print()}>
            Imprimir / PDF
          </button>
        </div>
      </div>

      <div style={styles.recibo} className="recibo-print">
        <div style={styles.reciboHeader}>
          <div style={styles.eyebrow}>Factura de alquiler</div>
          <h2 style={styles.h2}>
            {MESES[factura.mes]} {factura.anio}
          </h2>
        </div>
        <div style={styles.reciboDatos}>
          <div>
            <div style={styles.reciboLabel}>Propiedad</div>
            <div>{propiedad.nombre}</div>
            <div style={{ color: "var(--ink-soft)" }}>{propiedad.direccion}</div>
          </div>
          <div>
            <div style={styles.reciboLabel}>Inquilino</div>
            <div>{propiedad.inquilino}</div>
          </div>
        </div>

        <table style={styles.tablaRecibo}>
          <tbody>
            {Number(factura.alquiler) > 0 && (
              <tr>
                <td style={{ ...styles.tdRecibo, fontWeight: 600 }}>Alquiler</td>
                <td style={{ ...styles.tdRecibo, textAlign: "right", fontWeight: 600 }}>
                  {money(factura.alquiler)}
                </td>
              </tr>
            )}
            {CATEGORIAS.map((c) =>
              Number(factura.montos[c.key]) > 0 ? (
                <tr key={c.key}>
                  <td style={styles.tdRecibo}>{c.label}</td>
                  <td style={{ ...styles.tdRecibo, textAlign: "right" }}>
                    {money(factura.montos[c.key])}
                  </td>
                </tr>
              ) : null
            )}
            {Number(factura.montos.expensas) > 0 && (
              <tr>
                <td style={styles.tdRecibo}>Expensas</td>
                <td style={{ ...styles.tdRecibo, textAlign: "right" }}>
                  {money(factura.montos.expensas)}
                </td>
              </tr>
            )}
            {Number(factura.montos.arreglos) > 0 && (
              <tr>
                <td style={styles.tdRecibo}>
                  Arreglos
                  {factura.arreglosDesc ? (
                    <div style={{ color: "var(--ink-soft)", fontSize: 13 }}>
                      {factura.arreglosDesc}
                    </div>
                  ) : null}
                </td>
                <td style={{ ...styles.tdRecibo, textAlign: "right" }}>
                  {money(factura.montos.arreglos)}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div style={styles.reciboTotal}>
          <span>Total a pagar</span>
          <span style={styles.totalMonto}>{money(total)}</span>
        </div>

        <div style={{ marginTop: 18, color: "var(--ink-soft)", fontSize: 13 }}>
          Estado: {factura.pagado ? "Pagada" : "Pendiente de pago"}
        </div>
      </div>
    </div>
  );
}

// ---------- estilos ----------

const styles = {
  page: {
    minHeight: "100vh",
    background: "var(--paper)",
    color: "var(--ink)",
    fontFamily: "'Inter', system-ui, sans-serif",
    padding: "32px 24px",
  },
  header: {
    maxWidth: 1000,
    margin: "0 auto 28px",
  },
  eyebrow: {
    fontFamily: "'Source Serif 4', serif",
    fontStyle: "italic",
    color: "var(--forest)",
    fontSize: 15,
    marginBottom: 4,
  },
  h1: {
    fontFamily: "'Source Serif 4', serif",
    fontWeight: 600,
    fontSize: 34,
    margin: 0,
  },
  h2: {
    fontFamily: "'Source Serif 4', serif",
    fontWeight: 600,
    fontSize: 22,
    margin: "0 0 4px",
  },
  avisoError: {
    maxWidth: 1000,
    margin: "0 auto 16px",
    padding: "10px 14px",
    background: "#F3E4E1",
    border: "1px solid var(--wine)",
    color: "var(--wine)",
    borderRadius: 4,
    fontSize: 14,
  },
  layout: {
    maxWidth: 1000,
    margin: "0 auto",
    display: "grid",
    gridTemplateColumns: "220px 1fr",
    gap: 32,
  },
  sidebar: {
    borderRight: "1px solid var(--paper-line)",
    paddingRight: 20,
  },
  sidebarTitulo: {
    fontSize: 13,
    color: "var(--ink-soft)",
    marginBottom: 10,
  },
  listaProps: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    marginBottom: 16,
  },
  itemProp: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    width: "100%",
    textAlign: "left",
    background: "none",
    border: "none",
    borderLeft: "3px solid transparent",
    padding: "8px 10px",
    marginBottom: 2,
    borderRadius: 2,
  },
  itemPropActivo: {
    borderLeft: "3px solid var(--forest)",
    background: "rgba(47,75,60,0.08)",
  },
  itemPropNombre: {
    fontWeight: 500,
    fontSize: 14.5,
  },
  itemPropInquilino: {
    fontSize: 12.5,
    color: "var(--ink-soft)",
  },
  main: { minHeight: 300 },
  vacio: {
    color: "var(--ink)",
    padding: "40px 0",
    lineHeight: 1.6,
  },
  tituloPropiedad: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
    borderBottom: "1px solid var(--paper-line)",
    paddingBottom: 16,
  },
  tabla: {
    width: "100%",
    borderCollapse: "collapse",
  },
  th: {
    textAlign: "left",
    fontSize: 12.5,
    color: "var(--ink-soft)",
    fontWeight: 500,
    padding: "6px 8px",
    borderBottom: "1px solid var(--paper-line)",
  },
  tr: {},
  td: {
    padding: "10px 8px",
    borderBottom: "1px solid var(--paper-line)",
    fontSize: 14.5,
  },
  estadoBadge: {
    border: "1px solid transparent",
    borderRadius: 3,
    fontSize: 12.5,
    padding: "3px 9px",
    background: "none",
  },
  estadoPagado: {
    background: "var(--forest)",
    color: "#FCFAF4",
    borderColor: "var(--forest)",
  },
  estadoPendiente: {
    background: "var(--gold)",
    color: "#FCFAF4",
    borderColor: "var(--gold)",
  },
  link: {
    background: "none",
    border: "none",
    color: "var(--forest)",
    fontSize: 13.5,
    padding: "0 6px",
    textDecoration: "underline",
  },
  botonPrimario: {
    background: "var(--forest)",
    color: "#F5F1E6",
    border: "none",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
    fontWeight: 500,
  },
  botonSecundario: {
    background: "none",
    color: "var(--ink)",
    border: "1px solid var(--paper-line)",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
  },
  botonPeligro: {
    background: "none",
    color: "var(--wine)",
    border: "1px solid var(--wine)",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
  },
  botonEditar: {
    background: "var(--gold)",
    color: "#FCFAF4",
    border: "none",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
    fontWeight: 500,
  },
  botonEliminar: {
    background: "var(--wine)",
    color: "#FCFAF4",
    border: "none",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
    fontWeight: 500,
  },
  botonMail: {
    background: "var(--forest)",
    color: "#FCFAF4",
    border: "none",
    borderRadius: 3,
    padding: "9px 16px",
    fontSize: 14,
    fontWeight: 500,
  },
  formPropiedad: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    marginBottom: 16,
    borderTop: "1px solid var(--paper-line)",
    paddingTop: 14,
  },
  formFactura: {
    maxWidth: 560,
  },
  filaCampos: {
    display: "flex",
    gap: 16,
    marginBottom: 6,
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    fontSize: 13,
    color: "var(--ink-soft)",
    flex: 1,
  },
  input: {
    border: "1px solid var(--paper-line)",
    background: "#FCFAF4",
    borderRadius: 3,
    padding: "8px 10px",
    fontSize: 14.5,
    color: "var(--ink)",
  },
  seccionTitulo: {
    fontFamily: "'Source Serif 4', serif",
    fontStyle: "italic",
    color: "var(--forest)",
    fontSize: 15,
    margin: "18px 0 10px",
  },
  notaAyuda: {
    fontSize: 12.5,
    color: "var(--ink-soft)",
    marginTop: 6,
    lineHeight: 1.5,
  },
  gridMontos: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 12,
  },
  totalBox: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 22,
    paddingTop: 14,
    borderTop: "2px solid var(--ink)",
    fontSize: 15,
  },
  totalMonto: {
    fontFamily: "'Source Serif 4', serif",
    fontWeight: 700,
    fontSize: 22,
  },
  recibo: {
    maxWidth: 560,
    background: "#FCFAF4",
    border: "1px solid var(--paper-line)",
    borderRadius: 4,
    padding: "28px 32px",
  },
  reciboHeader: {
    borderBottom: "1px solid var(--paper-line)",
    paddingBottom: 14,
    marginBottom: 18,
  },
  reciboDatos: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 20,
    fontSize: 14.5,
  },
  reciboLabel: {
    fontSize: 12,
    color: "var(--ink-soft)",
    marginBottom: 2,
  },
  tablaRecibo: {
    width: "100%",
    borderCollapse: "collapse",
  },
  tdRecibo: {
    padding: "8px 0",
    borderBottom: "1px solid var(--paper-line)",
    fontSize: 14.5,
    fontVariantNumeric: "tabular-nums",
  },
  reciboTotal: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 16,
    paddingTop: 14,
    borderTop: "2px solid var(--ink)",
    fontSize: 15,
  },
};
