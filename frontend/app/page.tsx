import { redirect } from "next/navigation";

/** La raíz lleva al panel; si no hay sesión, el panel lleva al acceso. */
export default function PaginaRaiz() {
  redirect("/inicio");
}
