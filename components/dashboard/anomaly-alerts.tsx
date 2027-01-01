import { AppAnchor } from "@/components/dashboard/app-link";
import { AlertCircle, CircleCheck, CircleDashed } from "lucide-react";
import type { AnomalySeverity } from "@prisma/client";
import { AcknowledgeAlertButton } from "@/components/dashboard/acknowledge-alert-button";
import { Badge } from "@/components/ui/badge";
import { formatDateKey } from "@/lib/dates";
import { guideLink, READ_TOGETHER_LINK } from "@/lib/guide";

export interface AnomalyItem {
  id: string;
  type: string;
  title: string;
  detail: string;
  severity: AnomalySeverity;
  date: Date;
}

const severityStyles: Record<AnomalySeverity, string> = {
  LOW: "bg-info-soft text-info",
  MEDIUM: "bg-warning-soft text-warning",
  HIGH: "bg-danger-soft text-danger",
};

/** Guide section that explains each kind of alert. */
const alertGuide: Record<string, string> = {
  SUSTAINED_LOW_HRV: guideLink("hrvMs"),
  SUSTAINED_HIGH_RESTING_HR: guideLink("restingHeartRateBpm"),
  SUSTAINED_SHORT_SLEEP: guideLink("sleepDurationMin"),
  UNUSUAL_NIGHT: READ_TOGETHER_LINK,
};

const VISIBLE_ALERTS = 3;

export function AnomalyAlerts({ alerts, checkedThrough }: { alerts: AnomalyItem[]; checkedThrough: string | null }) {
  const StatusIcon = checkedThrough ? CircleCheck : CircleDashed;
  return (
    <section id="anomaly-alerts" className="panel p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-medium text-muted">KEEP AN EYE ON</div>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">Anomaly alerts</h2>
        </div>
        {alerts.length > 0 && (
          <span className="rounded-full bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted">{alerts.length} open</span>
        )}
      </div>
      <div className="mt-4 space-y-3">
        {alerts.length ? alerts.slice(0, VISIBLE_ALERTS).map((alert) => (
          <AlertItem key={alert.id} alert={alert} />
        )) : (
          <div className="grid min-h-44 place-items-center rounded-control bg-canvas px-5 text-center">
            <div>
              <StatusIcon size={22} className="mx-auto text-muted" />
              <p className="mt-3 text-sm font-medium">{checkedThrough ? "No open alerts" : "Not evaluated yet"}</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {checkedThrough
                  ? `Last checked for ${formatDateKey(checkedThrough)}. Only readings Garmin sent can be checked, and each needs at least 21 earlier ones to compare with.`
                  : "Your readings are checked after the next Garmin sync."}
              </p>
            </div>
          </div>
        )}
      </div>
      {alerts.length > VISIBLE_ALERTS && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs font-semibold text-primary hover:underline">
            Show {alerts.length - VISIBLE_ALERTS} more
          </summary>
          <div className="mt-3 space-y-3">
            {alerts.slice(VISIBLE_ALERTS).map((alert) => <AlertItem key={alert.id} alert={alert} />)}
          </div>
        </details>
      )}
    </section>
  );
}

function AlertItem({ alert }: { alert: AnomalyItem }) {
  return (
    <article className="rounded-control border border-line p-3.5">
      <div className="flex items-start gap-3">
        <AlertCircle size={17} className={`mt-0.5 shrink-0 ${
          alert.severity === "HIGH" ? "text-danger" : alert.severity === "LOW" ? "text-info" : "text-warning"
        }`} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold">{alert.title}</h3>
            <Badge variant="outline" className={`border-transparent px-2 py-0.5 text-[9px] uppercase ${severityStyles[alert.severity]}`}>
              {alert.severity.toLowerCase()}
            </Badge>
          </div>
          <p className="mt-1.5 text-[11px] leading-5 text-muted">
            {alert.detail}
            {alertGuide[alert.type] && <>{" "}<AppAnchor href={alertGuide[alert.type]} className="font-medium text-primary hover:underline">What this can mean</AppAnchor></>}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <time className="text-[11px] text-muted">
              {alert.date.toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" })}
            </time>
            <div className="text-right"><AcknowledgeAlertButton id={alert.id} title={alert.title} /></div>
          </div>
        </div>
      </div>
    </article>
  );
}
