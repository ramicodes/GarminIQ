"use client";

import { useMemo, useState } from "react";
import { Activity, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RecentActivityItem } from "@/components/dashboard/recent-activity";

const PAGE_SIZE = 100;

export function ActivityBrowser({ activities, timeZone }: { activities: RecentActivityItem[]; timeZone: string }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const types = useMemo(
    () => [...new Set(activities.map((activity) => activity.activityType))].sort(),
    [activities],
  );
  const filtered = useMemo(() => activities.filter((activity) => {
    const matchesType = type === "all" || activity.activityType === type;
    const matchesQuery = !query || activity.activityType.toLowerCase().includes(query.toLowerCase());
    return matchesType && matchesQuery;
  }), [activities, query, type]);

  return (
    <div>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-card sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search activities</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setLimit(PAGE_SIZE); }}
            placeholder="Search activity type"
            className="h-10 w-full rounded-lg border border-line bg-white pl-9 pr-3 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal/20"
          />
        </label>
        <label className="text-sm font-medium">
          <span className="sr-only">Filter by activity type</span>
          <select
            value={type}
            onChange={(event) => { setType(event.target.value); setLimit(PAGE_SIZE); }}
            className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal/20 sm:min-w-44"
          >
            <option value="all">All activity types</option>
            {types.map((activityType) => <option key={activityType} value={activityType}>{activityType}</option>)}
          </select>
        </label>
      </div>

      <p className="mt-4 text-xs text-muted" aria-live="polite">
        Showing {Math.min(limit, filtered.length)} of {filtered.length} {filtered.length === 1 ? "activity" : "activities"}
      </p>
      {filtered.length ? (
        <div className="mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-card">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr] gap-4 border-b border-line bg-canvas px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted sm:grid">
            <span>Activity</span><span>Distance</span><span>Duration</span><span>Avg. heart rate</span>
          </div>
          <ul className="divide-y divide-line">
            {filtered.slice(0, limit).map((activity) => (
              <li key={activity.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1.5fr)_1fr_1fr_1fr] sm:items-center sm:gap-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-soft text-teal"><Activity size={17} /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{activity.activityType}</span>
                    <time className="mt-1 block text-xs text-muted" dateTime={activity.startedAt.toISOString()}>
                      {activity.startedAt.toLocaleDateString("en", { weekday: "short", year: "numeric", month: "short", day: "numeric", timeZone })}
                    </time>
                  </span>
                </div>
                <span className="flex justify-between text-sm sm:block">
                  <span className="text-xs text-muted sm:hidden">Distance</span>
                  {activity.distanceMeters == null ? "—" : `${(activity.distanceMeters / 1000).toFixed(2)} km`}
                </span>
                <span className="flex justify-between text-sm sm:block">
                  <span className="text-xs text-muted sm:hidden">Duration</span>
                  {Math.floor(activity.durationSeconds / 60)} min
                </span>
                <span className="flex justify-between text-sm sm:block">
                  <span className="text-xs text-muted sm:hidden">Avg. heart rate</span>
                  {activity.averageHeartRateBpm == null ? "—" : `${activity.averageHeartRateBpm} bpm`}
                </span>
              </li>
            ))}
          </ul>
          {filtered.length > limit && (
            <div className="border-t border-line p-4 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit(limit + PAGE_SIZE)}>Show more</Button>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-2 rounded-xl border border-line bg-white px-6 py-14 text-center">
          <Activity size={25} className="mx-auto text-teal" />
          <h2 className="mt-3 text-sm font-semibold">{activities.length ? "No matching activities" : "No activities recorded yet"}</h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted">
            {activities.length ? "Try another search or activity type." : "Connect Garmin or load the sample dataset to see your training history here."}
          </p>
        </div>
      )}
    </div>
  );
}
