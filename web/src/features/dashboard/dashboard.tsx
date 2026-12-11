import { Link } from "react-router-dom";
import { Owl } from "../../design/owl";
import { Icon } from "../../design/icons";
import { fa } from "../../design/persian";
import { SessionCompare } from "./compare";
import { HealthPanel } from "./health";
import { HistoryList } from "./history";
import { AdvicePanel, InsightsPanel, useInsights } from "./insights";
import { QuotaPanel } from "./quota";
import "./dashboard.css";

export default function DashboardPage() {
  const insights = useInsights();
  // recentSessions is the last five of any date: empty only before the first session ever
  if (insights.summary?.recentSessions.length === 0) {
    return (
      <main className="page dash">
        <section className="card dash-empty">
          <Owl size={88} mood="peek" />
          <h2>هنوز با هم ننشستیم</h2>
          <p className="muted">
            یه جلسه‌ی {fa(20)} دقیقه‌ای کافیه! بعدش اینجا می‌بینی چقدر صاف نشستی و سر چی بیشتر صدات کردم
          </p>
          <Link to="/monitor" className="btn btn-primary btn-lg btn-ring">
            <Icon name="camera" size={22} live />
            شروع اولین جلسه
          </Link>
        </section>
        <QuotaPanel />
      </main>
    );
  }
  return (
    <main className="page dash">
      <header className="dash-head">
        <Owl size={56} />
        <div className="dash-head-title">
          <h1>داشبورد</h1>
          <p className="muted">این چند وقت چطور نشستی</p>
        </div>
        <Link to="/monitor" className="btn btn-primary">
          <Icon name="watch" size={20} live />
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
