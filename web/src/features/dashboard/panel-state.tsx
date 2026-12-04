import { Owl } from "../../design/owl";

export function PanelLoading() {
  return (
    <p className="card dash-loading" role="status">
      <span className="spinner" aria-hidden /> یه لحظه…
    </p>
  );
}

export function PanelError({ message }: { message: string }) {
  return (
    <div className="banner dash-error" role="alert">
      <Owl size={32} mood="shy" />
      <p>{message}</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        دوباره
      </button>
    </div>
  );
}
