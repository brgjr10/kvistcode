import { Building2, RefreshCw } from "lucide-react";
import { useEffect, useMemo } from "react";
import { PageHeader } from "@/components/PageHeader";
import { RelTime } from "@/components/RelTime";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApprovals, useDepartments } from "@/hooks/useDepartments";
import { useVisibleInterval } from "@/hooks/useVisibleInterval";
import type { TaskAssignment } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDepartmentStore } from "@/store/departmentStore";
import { useUi } from "@/store/ui";
import {
  ColorChip,
  CompanyError,
  StatusPill,
  departmentStatusTone,
  leadOf,
} from "./shared";

const ACTIVE_TASK_STATUSES = new Set<TaskAssignment["status"]>([
  "queued",
  "breaking_down",
  "in_progress",
  "awaiting_approval",
  "approved",
]);

export function BossDashboard({
  projectId,
  onSelectDepartment,
}: {
  projectId?: string;
  onSelectDepartment?: (departmentId: string) => void;
} = {}) {
  const { departments, loading, error, refresh } = useDepartments(projectId);
  const { approvals, refresh: refreshApprovals } = useApprovals();
  const tasksByDepartment = useDepartmentStore((s) => s.tasksByDepartment);
  const membersByDepartment = useDepartmentStore((s) => s.membersByDepartment);
  const refreshTasks = useDepartmentStore((s) => s.refreshTasks);
  const refreshMembers = useDepartmentStore((s) => s.refreshMembers);
  const openDepartment = useUi((s) => s.openDepartment);

  const selectDepartment = onSelectDepartment ?? ((id: string) => openDepartment(id));

  // Live refresh while the window is visible (spec 5.4): departments and approvals
  // every 15s, pausing automatically while blurred or hidden.
  useVisibleInterval(() => {
    void refresh();
    void refreshApprovals();
  }, 15_000);

  const deptIdsKey = useMemo(() => departments.map((d) => d.id).join("\n"), [departments]);
  useEffect(() => {
    for (const id of deptIdsKey.split("\n").filter(Boolean)) {
      void refreshTasks(id);
      void refreshMembers(id);
    }
  }, [deptIdsKey, refreshTasks, refreshMembers]);

  const stats = useMemo(() => {
    const deptIds = new Set(departments.map((d) => d.id));
    const tasks = Object.entries(tasksByDepartment)
      .filter(([id]) => deptIds.has(id))
      .flatMap(([, list]) => list);
    let blocked = 0;
    for (const dept of departments) {
      const members = membersByDepartment[dept.id] ?? dept.members;
      blocked += members.filter((m) => m.status === "blocked").length;
    }
    return {
      activeDepartments: departments.filter((d) => d.status === "active").length,
      pendingApprovals: approvals.length,
      inProgressTasks: tasks.filter((t) => t.status === "in_progress").length,
      blockedMembers: blocked,
      tasks,
    };
  }, [departments, tasksByDepartment, membersByDepartment, approvals.length]);

  const recent = useMemo(() => {
    const items = [
      ...approvals.map((a) => ({
        kind: "Approval" as const,
        id: a.id,
        title: a.title,
        departmentId: a.departmentId,
        label: a.status,
        ts: a.requestedAt,
      })),
      ...stats.tasks.map((t) => ({
        kind: "Task" as const,
        id: t.id,
        title: t.title,
        departmentId: t.departmentId,
        label: t.status.replaceAll("_", " "),
        ts: t.createdAt,
      })),
    ];
    items.sort((a, b) => b.ts - a.ts);
    return items.slice(0, 8);
  }, [approvals, stats.tasks]);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? id;

  const retry = () => {
    void refresh();
    void refreshApprovals();
  };

  return (
    <div className="@container flex h-full flex-col bg-company-bg text-company-text">
      <PageHeader
        icon={<Building2 />}
        title="Company"
        subtitle={`${stats.activeDepartments} of ${departments.length} departments active · ${stats.pendingApprovals} pending approvals`}
        right={
          <Button size="sm" variant="secondary" onClick={retry} disabled={loading}>
            <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 pb-10 pt-4 @2xl:px-6 @2xl:pt-6">
          {error && <CompanyError error={error} onRetry={retry} />}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Company quick stats">
            <QuickStat label="Active departments" value={stats.activeDepartments} />
            <QuickStat label="Pending approvals" value={stats.pendingApprovals} />
            <QuickStat label="In-progress tasks" value={stats.inProgressTasks} />
            <QuickStat label="Blocked members" value={stats.blockedMembers} />
          </div>

          {loading && departments.length === 0 ? (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading departments" aria-busy>
              {[0, 1, 2].map((i) => (
                <li key={i} className="space-y-2 rounded-xl border border-company-border bg-company-surface p-4">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48 max-w-full" />
                  <Skeleton className="h-3 w-24" />
                </li>
              ))}
            </ul>
          ) : departments.length === 0 ? (
            <div className="rounded-xl border border-company-border bg-company-surface px-4 py-10 text-center">
              <p className="text-body font-medium">No departments yet</p>
              <p className="mt-1 text-small text-company-muted">
                Create one from the Departments tab to start assigning work.
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Departments">
              {departments.map((dept) => {
                const tasks = tasksByDepartment[dept.id] ?? [];
                const activeTasks = tasks.filter((t) => ACTIVE_TASK_STATUSES.has(t.status)).length;
                const pending = approvals.filter((a) => a.departmentId === dept.id).length;
                const subtasks = tasks.flatMap((t) => t.subTasks);
                const doneSubtasks = subtasks.filter((st) => st.status === "completed").length;
                const progress = subtasks.length > 0 ? Math.round((doneSubtasks / subtasks.length) * 100) : null;
                const lead = leadOf(dept);
                return (
                  <li key={dept.id}>
                    <div className="flex h-full flex-col rounded-xl border border-company-border bg-company-surface edge">
                      <button
                        type="button"
                        onClick={() => selectDepartment(dept.id)}
                        className="flex items-start justify-between gap-2 px-4 pt-4 text-left"
                        aria-label={`Open ${dept.name} department`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <ColorChip color={dept.color} />
                          <span className="truncate text-[15px] font-semibold">{dept.name}</span>
                        </span>
                        <StatusPill label={dept.status} tone={departmentStatusTone(dept.status)} />
                      </button>
                      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-2 text-small text-company-muted">
                        <p>
                          {dept.memberCount} {dept.memberCount === 1 ? "member" : "members"} · Lead:{" "}
                          <span className="text-company-text">{lead ?? "Unassigned"}</span>
                        </p>
                        <p>
                          {activeTasks} active {activeTasks === 1 ? "task" : "tasks"} · {pending} pending{" "}
                          {pending === 1 ? "approval" : "approvals"}
                        </p>
                        {progress != null ? (
                          <div className="pt-1">
                            <div
                              className="h-1.5 overflow-hidden rounded-full bg-raised"
                              role="progressbar"
                              aria-valuenow={progress}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={`${doneSubtasks} of ${subtasks.length} subtasks completed`}
                            >
                              <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
                            </div>
                            <p className="mt-1 text-micro">
                              {doneSubtasks}/{subtasks.length} subtasks
                            </p>
                          </div>
                        ) : (
                          <p className="text-micro">{dept.type} department</p>
                        )}
                        <div className="mt-auto pt-2">
                          <Button size="sm" variant="secondary" onClick={() => selectDepartment(dept.id)}>
                            View department
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <section
            aria-label="Recent approvals and tasks"
            className="rounded-xl border border-company-border bg-company-surface edge"
          >
            <header className="border-b border-company-border px-4 py-3">
              <h2 className="text-body font-semibold">Recent approvals &amp; tasks</h2>
            </header>
            {recent.length === 0 ? (
              <p className="px-4 py-6 text-small text-company-muted">Nothing here yet.</p>
            ) : (
              <ul className="divide-y divide-line/60">
                {recent.map((item) => (
                  <li key={`${item.kind}-${item.id}`} className="flex items-center gap-3 px-4 py-2.5">
                    <StatusPill
                      label={item.kind}
                      tone={item.kind === "Approval" ? "warn" : "accent"}
                      className="w-[76px] justify-center"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body text-company-text">{item.title}</span>
                      <span className="block truncate text-micro text-company-muted">
                        {deptName(item.departmentId)} · {item.label}
                      </span>
                    </span>
                    <RelTime ts={item.ts} className="shrink-0 text-micro text-company-muted" />
                  </li>
                ))}
              </ul>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}

function QuickStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-company-border bg-company-surface px-4 py-3 edge">
      <p className="eyebrow text-company-muted">{label}</p>
      <p className="mt-1 text-[22px] font-semibold leading-none tabular">{value}</p>
    </div>
  );
}
