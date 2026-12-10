import { Link } from "react-router-dom";
import { Owl } from "../../design/owl";
import { SessionCompare } from "./compare";
import { HealthPanel } from "./health";
import { HistoryList } from "./history";
import { AdvicePanel, InsightsPanel, useInsights } from "./insights";
import { QuotaPanel } from "./quota";
import "./dashboard.css";

export default function DashboardPage() {
  const insights = useInsights();
  return (
    <main className="page dash">
      <header className="dash-head">
        <Owl size={56} />
        <div className="dash-head-title">
          <h1>داشبورد</h1>
          <p className="muted">این چند وقت چطور نشستی.</p>
        </div>
        <Link to="/monitor" className="btn btn-primary">
          شروع جلسه
        </Link>
      </header>
      <SessionCompare />
      <QuotaPanel />
      <InsightsPanel summary={insights.summary} error={insights.error} />
      <HealthPanel />
      <HistoryList />
      <AdvicePanel mix={insights.mix} />
    </main>
  );
}
