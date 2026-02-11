"use client";

import type { ProgressSummary } from "@/types/api";
import { KPIStat } from "@backbay/glia";

export function StatsGrid({ data }: { data: ProgressSummary }) {
  return (
    <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full">
      <KPIStat
        title="Days to MCAT"
        value={data.daysToExam}
        suffix=" days"
        className="glass w-full"
      />
      <KPIStat
        title="Weakest Domain"
        value={data.weakestDomain}
        className="glass w-full"
      />
      <KPIStat
        title="Study Streak"
        value={data.streak}
        suffix=" days"
        showTrend={true}
        previousValue={data.streak - 2}
        className="glass w-full"
      />
    </div>
  );
}
