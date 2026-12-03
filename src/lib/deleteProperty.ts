export function deletePropertyConfirmMessage(titulo: string): string {
  return (
    `¿Mover «${titulo}» a la papelera?\n\n` +
    "Se quitará de los canales que tengas conectados (los inactivos no bloquean). " +
    "Queda 6 meses en papelera; después se borra del todo. Puedes restaurarla mientras tanto.\n\n" +
    "Elige el motivo: nos sirve para el seguimiento. Inactivar (sin despublicar) es otra acción."
  );
}

export function deletePropertyConfirmTitle(): string {
  return "Mover a papelera";
}

export function deletePropertyPendingNoticeMessage(variant: "list" | "detail"): string {
  if (variant === "detail") {
    return (
      "Ya está en la papelera. Marketplace puede tardar unos minutos en cerrar el anuncio."
    );
  }
  return (
    "La propiedad ya está en la papelera. Si tenía Marketplace, el cierre del anuncio " +
    "puede tardar unos minutos."
  );
}
