import { AppAnchor } from "@/components/dashboard/app-link";
import { Activity, ArrowUpRight, Clock3, Footprints } from "lucide-react";

export interface RecentActivityItem {
  id: string;
  activityType: string;
  startedAt: Date;
  durationSeconds: number;
  distanceMeters: number | null;
  averageHeartRateBpm: number | null;
}

export function RecentActivity({ activities, timeZone }: { activities: RecentActivityItem[]; timeZone: string }) {
  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-medium text-muted">TRAINING LOG</div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">Recent activity</h2>
        </div>
        <AppAnchor href="/dashboard/activities" className="grid size-9 place-items-center rounded-control border border-line text-muted transition-colors hover:bg-primary-soft hover:text-primary" aria-label="View all activities">
          <ArrowUpRight size={16} />
        </AppAnchor>
      </div>
      <div className="mt-4 divide-y divide-line">
        {activities.length ? activities.map((activity) => (
          <div key={activity.id} className="flex items-center gap-3 py-3.5 first:pt-1">
            <div className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary">
              <Activity size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{activity.activityType}</div>
              <div className="mt-1 text-[11px] text-muted">
                {activity.startedAt.toLocaleDateString("en", { month: "short", day: "numeric", timeZone })}
                {activity.averageHeartRateBpm ? ` · ${activity.averageHeartRateBpm} bpm avg` : ""}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold">
                {activity.distanceMeters == null ? "—" : `${(activity.distanceMeters / 1000).toFixed(1)} km`}
              </div>
              <div className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted">
                <Clock3 size={11} /> {Math.round(activity.durationSeconds / 60)} min
              </div>
            </div>
          </div>
        )) : (
          <div className="py-10 text-center">
            <Footprints size={22} className="mx-auto text-muted" />
            <p className="mt-3 text-sm font-medium">No activities yet</p>
            <p className="mt-1 text-xs text-muted">Your workouts will appear here after syncing.</p>
          </div>
        )}
      </div>
    </section>
  );
}
