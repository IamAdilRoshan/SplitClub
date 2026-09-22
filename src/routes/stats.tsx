import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SpendStatisticsPage } from "@/components/spend-statistics-page";

export const Route = createFileRoute("/stats")({
  head: () => ({
    meta: [
      { title: "Statistics & Spend Tracker — SplitClub" },
      {
        name: "description",
        content: "View fluid spline velocity charts, top category spending breakdown, and export CSV spend reports.",
      },
    ],
  }),
  component: StatsRouteComponent,
});

function StatsRouteComponent() {
  const navigate = useNavigate();

  return (
    <SpendStatisticsPage onBack={() => navigate({ to: "/" })} />
  );
}
