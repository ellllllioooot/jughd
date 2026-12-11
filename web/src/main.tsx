import { createRoot } from "react-dom/client";
import "./design/tokens.css";
import { App } from "./app/app";
import { track } from "./lib/track";

// "it won't open" reports come with no console: send uncaught errors to the funnel log
let reported = 0;
const report = (msg: unknown, src: unknown) => {
  if (reported++ < 5) track("js_error", { msg: String(msg).slice(0, 64), src: String(src ?? "").slice(-64) });
};
addEventListener("error", (e) => report(e.message, `${e.filename}:${e.lineno}`));
addEventListener("unhandledrejection", (e) => report((e.reason as Error)?.message ?? e.reason, "promise"));

createRoot(document.getElementById("root")!).render(<App />);
