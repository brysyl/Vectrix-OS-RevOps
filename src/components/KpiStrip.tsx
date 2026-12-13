import { computeKpis } from "../lib/metrics";
import { useVectrix } from "../store/useVectrix";
import { MetricCard, Skeleton } from "./ui";

export function KpiStrip() {
  const runs = useVectrix((state) => state.runs);
  const hydrated = useVectrix((state) => state.hydrated);

  if (!hydrated) {
    return (
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-[92px]" />
        ))}
      </div>
    );
  }

  const kpis = computeKpis(runs);

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
      {kpis.map((kpi) => (
        <MetricCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}
