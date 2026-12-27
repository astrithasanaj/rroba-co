import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type DiagnosticEvent = "mount" | "unmount" | "viewport" | "native-autoscroll-requested" | "native-bridge-error" | "pointerdown" | "pointerup" | "pointercancel" | "touchstart" | "touchend" | "mousedown" | "click" | "focusin" | "focusout" | "submit" | "submit-blocked" | "session" | "request" | "response" | "reconciliation" | "acknowledged" | "rendered" | "send-error";
export type ChatDiagnosticRecorder = (event: DiagnosticEvent, values?: Record<string, number | boolean>) => void;
const BUILD = "chat-ios-viewport-v2";

/** Explicitly enabled only in a development/temporary diagnostic build AND by
 * a URL fragment. No contents, IDs, URLs, tokens or raw errors are accepted. */
export function useChatDiagnostics(pageRef: RefObject<HTMLDivElement | null>) {
  const [enabled, setEnabled] = useState(false);
  const [report, setReport] = useState("");
  const enabledRef = useRef(false);
  const entries = useRef<string[]>([]);
  const taps = useRef({ count: 0, last: 0 });
  const enableFromHeader = useCallback(() => {
    if (!(import.meta.env.DEV || import.meta.env["VITE_CHAT_DIAGNOSTICS"] === "true")) return;
    const now = performance.now();
    taps.current.count = now - taps.current.last < 2000 ? taps.current.count + 1 : 1;
    taps.current.last = now;
    if (taps.current.count < 5) return;
    taps.current.count = 0;
    enabledRef.current = true;
    setEnabled(true);
    const url = new URL(window.location.href);
    url.hash = "chat-diagnostics";
    window.history.replaceState(window.history.state, "", url);
  }, []);
  const record = useCallback<ChatDiagnosticRecorder>((event, values = {}) => {
    if (!enabledRef.current) return;
    entries.current.push(JSON.stringify({ ms: Math.round(performance.now()), event, ...values }));
    if (entries.current.length > 160) entries.current.shift();
  }, []);
  const refresh = useCallback(() => {
    const result = `${BUILD}\n${entries.current.join("\n")}`;
    setReport(result);
    return result;
  }, []);
  useEffect(() => {
    const enable = () => {
      enabledRef.current = (import.meta.env.DEV || import.meta.env["VITE_CHAT_DIAGNOSTICS"] === "true") && window.location.hash === "#chat-diagnostics";
      setEnabled(enabledRef.current);
      if (!enabledRef.current) { entries.current = []; setReport(""); }
    };
    enable();
    window.addEventListener("hashchange", enable);
    const page = pageRef.current;
    const capture = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest(".messages-send, .messages-text-input")) return;
      record(event.type as DiagnosticEvent, { sendButton: !!target.closest(".messages-send"), inputFocused: document.activeElement?.id === "thread-composer", prevented: event.defaultPrevented });
    };
    const events = ["pointerdown", "pointerup", "pointercancel", "touchstart", "touchend", "mousedown", "click", "focusin", "focusout"] as const;
    for (const event of events) page?.addEventListener(event, capture, true);
    record("mount");
    return () => {
      record("unmount");
      window.removeEventListener("hashchange", enable);
      for (const event of events) page?.removeEventListener(event, capture, true);
    };
  }, [pageRef, record]);
  return { enabled, record, report, refresh, enableFromHeader };
}