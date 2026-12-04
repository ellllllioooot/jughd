// Admin-only diagnostics upload (spec 002 §3): batches engine rows and sends them every
// 30 s and when the engine stops. Best effort: a lost batch only costs debug data.
import type { DiagRow } from "../engine/diag";
import { apiPath } from "./api";

const FLUSH_MS = 30_000;

export function diagUploader(): (row: DiagRow) => void {
  const run = crypto.randomUUID(); // groups one camera run's rows in the log
  let rows: DiagRow[] = [];
  const flush = () => {
    if (!rows.length) return;
    const body = JSON.stringify({ run, rows });
    rows = [];
    // keepalive: the last batch still goes out while the page unloads
    void fetch(apiPath("/diag"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  };
  const timer = window.setInterval(flush, FLUSH_MS);
  return (row) => {
    rows.push(row);
    if (row.kind === "end") {
      window.clearInterval(timer);
      flush();
    }
  };
}
