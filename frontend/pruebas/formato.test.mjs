import assert from "node:assert/strict";
import { test } from "node:test";
import { formatearFecha, formatearMonto } from "../lib/utilidades/formato.ts";

test("montos con símbolo y dos decimales", () => {
  assert.equal(formatearMonto("1250", "NIO"), "C$ 1,250.00");
  assert.equal(formatearMonto("385.75", "GTQ"), "Q 385.75");
});

test("fecha vacía", () => {
  assert.equal(formatearFecha(null), "Sin registro");
});
