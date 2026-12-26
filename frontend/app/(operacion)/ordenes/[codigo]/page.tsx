"use client";

import { useParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ConfirmacionIncidencia } from "@/components/incidencias/ConfirmacionIncidencia";
import { Boton } from "@/components/interfaz/Boton";
import { Contenido } from "@/components/interfaz/Contenido";
import { Aviso, Bloque, Encabezado, EtiquetaPrioridad, Pasos } from "@/components/interfaz/Elementos";
import { enviar, leerMensajeError } from "@/lib/servicios/api";
import { useConsulta, usePerfil } from "@/lib/servicios/consultas";
import { etiquetar } from "@/lib/utilidades/etiquetas";
import { formatearFecha, formatearMonto } from "@/lib/utilidades/formato";
import { useBorrador } from "@/lib/utilidades/borrador";
import type { Analisis } from "@/types/gestion";
import type { Orden } from "@/types/operacion";

/** Pares de nombre y valor. */
function ListaValores({ valores }: { valores: [string, ReactNode][] }) {
  return (
    <dl className="space-y-2">
      {valores.map(([nombre, valor]) => (
        <div key={nombre} className="flex justify-between gap-4">
          <dt className="text-tinta-suave">{nombre}</dt>
          <dd className="text-right font-medium">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Registros de una orden: pagos, entrega e historia. */
function DetalleOrden({ orden }: { orden: Orden }) {
  const { entrega } = orden;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Bloque titulo="Orden">
        <ListaValores
          valores={[
            ["Pedido", orden.resumenPedido],
            ["Total", formatearMonto(orden.montoTotal, orden.moneda)],
            ["Creada", formatearFecha(orden.fechaCreacion)],
            ["Comercio", orden.comercio.nombreComercio],
            ["Ubicación", `${orden.comercio.ciudad}, ${orden.comercio.pais}`],
          ]}
        />
      </Bloque>
      <Bloque titulo="Registro de pagos">
        {orden.pagos.length === 0 && <p className="text-tinta-suave">No hay transacciones registradas.</p>}
        {orden.pagos.map((pago) => (
          <ListaValores
            key={pago.referenciaTransaccion}
            valores={[
              ["Transacción", pago.referenciaTransaccion],
              ["Estado", etiquetar(pago.estadoPago)],
              ["Monto", formatearMonto(pago.monto, pago.moneda)],
              ["Confirmación", formatearFecha(pago.fechaConfirmacion)],
              ["Estado en la orden", etiquetar(orden.estadoPago)],
            ]}
          />
        ))}
      </Bloque>
      <Bloque titulo="Entrega">
        {entrega ? (
          <ListaValores
            valores={[
              ["Estado", etiquetar(entrega.estadoEntrega)],
              ["Repartidor", entrega.repartidorReferencia ?? "Sin asignar"],
              ["Hora estimada", formatearFecha(entrega.fechaEstimada)],
              ["Entregada", formatearFecha(entrega.fechaEntrega)],
              ["Última actualización", formatearFecha(entrega.ultimaActualizacion)],
            ]}
          />
        ) : (
          <p className="text-tinta-suave">No hay una entrega registrada.</p>
        )}
      </Bloque>
      <Bloque titulo="Historia">
        <ol className="space-y-3">
          {orden.eventos.map((evento) => (
            <li key={`${evento.ocurridoEn}${evento.tipoEvento}`}>
              <p>{evento.descripcion}</p>
              <p className="text-sm text-tinta-suave">
                {etiquetar(evento.actor)}, {formatearFecha(evento.ocurridoEn)}
              </p>
            </li>
          ))}
        </ol>
      </Bloque>
    </div>
  );
}

const etapas = ["creada", "en_preparacion", "lista", "en_camino", "completada"];
const nombresEtapas = ["Creada", "Prepara", "Lista", "En ruta", "Entregada"];

/** En qué punto va la orden. Una orden cancelada no tiene avance. */
function AvanceOrden({ estado }: { estado: string }) {
  const actual = etapas.indexOf(estado);
  return actual < 0 ? <Aviso tono="atencion">Estado: {etiquetar(estado)}</Aviso> : <Pasos pasos={nombresEtapas} actual={actual} />;
}

/** Detalle de una orden, con la opción de pedir un análisis. */
export default function PaginaOrden() {
  const { codigo } = useParams<{ codigo: string }>();
  const { data: perfil } = usePerfil();
  const consulta = useConsulta<Orden>(`/api/ordenes/${encodeURIComponent(codigo)}`);
  const [analisis, setAnalisis] = useBorrador<Analisis | null>(`orden.${codigo}.analisis`, null);
  const [ocupado, setOcupado] = useState(false);
  const [mensajeError, setMensajeError] = useState("");

  async function analizar() {
    setOcupado(true);
    setMensajeError("");
    try {
      setAnalisis(await enviar<Analisis>("/api/agente/analizar", { codigoOrden: codigo }));
    } catch (error) {
      setMensajeError(leerMensajeError(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Contenido consulta={consulta}>
      {(orden) => (
        <>
          <Encabezado
            volver={{ ruta: "/ordenes", texto: "Órdenes" }}
            titulo={orden.codigoOrden}
            detalle={`${orden.comercio.nombreComercio} · ${formatearMonto(orden.montoTotal, orden.moneda)}`}
            accion={
              perfil?.rol === "analista" &&
              !analisis && (
                <Boton ocupado={ocupado} onClick={analizar}>
                  {ocupado ? "Analizando…" : "Analizar orden"}
                </Boton>
              )
            }
          />
          <div className="space-y-4">
            <AvanceOrden estado={orden.estadoOrden} />
            {mensajeError && <Aviso tono="error">{mensajeError}</Aviso>}
            {orden.alertas.map((alerta) => (
              <div key={alerta.tipoIncidencia} className="flex items-start gap-3 rounded-3xl bg-superficie p-5">
                <EtiquetaPrioridad nivel={alerta.nivelPrioridad} />
                <p>{alerta.descripcion}</p>
              </div>
            ))}
            {analisis && <ConfirmacionIncidencia analisis={analisis} />}
            <DetalleOrden orden={orden} />
          </div>
        </>
      )}
    </Contenido>
  );
}
