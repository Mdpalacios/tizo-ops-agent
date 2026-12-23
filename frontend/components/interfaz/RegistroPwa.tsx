"use client";

import { useEffect } from "react";

/** Registra el service worker en producción. */
export function RegistroPwa() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Sin service worker la aplicación funciona igual, solo no es instalable.
      });
    }
  }, []);
  return null;
}
