import type { ComponentChildren } from "preact";
import "./guest-lock.css";

export function GuestNotice(p: { onLogin: () => void; className?: string }) {
  return (
    <aside class={`guest-notice no-print ${p.className ?? ""}`} aria-label="Просмотр без входа">
      <p><b>Режим просмотра.</b> Войдите или зарегистрируйтесь, чтобы пользоваться функциями.</p>
      <button type="button" class="btn primary" onClick={p.onLogin}>Войти или зарегистрироваться</button>
    </aside>
  );
}

// A disabled fieldset handles native controls. Capture also blocks links,
// custom canvas gestures, file drops and keyboard handlers on the same screens.
export function blockGuestAction(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

export function GuestLock(p: { children: ComponentChildren }) {
  return (
    <fieldset class="guest-lock" disabled aria-label="Рабочие действия недоступны до входа"
      onClickCapture={blockGuestAction} onAuxClickCapture={blockGuestAction} onContextMenuCapture={blockGuestAction}
      onPointerDownCapture={blockGuestAction} onDragOverCapture={blockGuestAction} onDropCapture={blockGuestAction}
      onKeyDownCapture={(e) => { if (e.key === "Enter" || e.key === " ") blockGuestAction(e); }}>
      {p.children}
    </fieldset>
  );
}
