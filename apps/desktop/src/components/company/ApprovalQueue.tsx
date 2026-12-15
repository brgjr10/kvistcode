import { CheckCircle2, ClipboardCheck, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { RelTime } from "@/components/RelTime";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useApprovals, useDepartments } from "@/hooks/useDepartments";
import { useVisibleInterval } from "@/hooks/useVisibleInterval";
import type { ApprovalRequest } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDepartmentStore } from "@/store/departmentStore";
import { CompanyError, StatusPill } from "./shared";

export function ApprovalQueue({ departmentId }: { departmentId?: string | null } = {}) {
  const { approvals, loading, error, refresh } = useApprovals(departmentId ?? null);
  const { departments, refresh: refreshDepartments } = useDepartments();

  // Live refresh while the window is visible (spec 5.4): new approvals and department
  // names every 15s, pausing automatically while blurred or hidden.
  useVisibleInterval(() => {
    void refresh();
    void refreshDepartments();
  }, 15_000);
  const decideApproval = useDepartmentStore((s) => s.decideApproval);

  const [feedbackById, setFeedbackById] = useState<Record<string, string>>({});
  const [redirectById, setRedirectById] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const deptName = (id: string) => departments.find((d) => d.id === id)?.name ?? id;

  const decide = async (approval: ApprovalRequest, decision: "approve" | "deny" | "redirect") => {
    const feedback = (feedbackById[approval.id] ?? "").trim() || null;
    const redirectDepartmentId = decision === "redirect" ? (redirectById[approval.id] ?? null) : null;
    if (decision === "redirect" && !redirectDepartmentId) {
      toast.error("Choose a department to redirect to");
      return;
    }
    const key = `${approval.id}:${decision}`;
    if (busyKey) return;
    setBusyKey(key);
    const result = await decideApproval(approval.id, decision, feedback, redirectDepartmentId);
    setBusyKey(null);
    if (!result) {
      toast.error(
        decision === "approve" ? "Couldn't approve" : decision === "deny" ? "Couldn't deny" : "Couldn't redirect",
        { description: useDepartmentStore.getState().error ?? undefined },
      );
      return;
    }
    toast.success(
      decision === "approve"
        ? `Approved “${approval.title}”`
        : decision === "deny"
          ? `Denied “${approval.title}”`
          : `Redirected “${approval.title}”`,
    );
  };

  return (
    <div className="@container flex h-full flex-col bg-company-bg text-company-text">
      <PageHeader
        icon={<ClipboardCheck />}
        title="Approvals"
        subtitle={`${approvals.length} pending ${approvals.length === 1 ? "approval" : "approvals"}`}
        right={
          <Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 pb-10 pt-4 @2xl:px-6 @2xl:pt-6">
          {error && <CompanyError error={error} onRetry={() => void refresh()} />}

          {loading && approvals.length === 0 ? (
            <ul className="space-y-2.5" aria-label="Loading approvals" aria-busy>
              {[0, 1].map((i) => (
                <li key={i} className="space-y-2 rounded-xl border border-company-border bg-company-surface px-4 py-4">
                  <Skeleton className="h-3.5 w-56 max-w-full" />
                  <Skeleton className="h-3 w-80 max-w-full" />
                  <Skeleton className="h-8 w-64 max-w-full rounded-lg" />
                </li>
              ))}
            </ul>
          ) : approvals.length === 0 ? (
            <EmptyState
              className="my-auto py-12"
              icon={<CheckCircle2 />}
              title="No pending approvals"
              description="All caught up. New approval requests from departments will appear here."
            />
          ) : (
            <ul className="space-y-2.5" aria-label="Pending approvals">
              {approvals.map((approval) => {
                const feedback = feedbackById[approval.id] ?? "";
                const redirect = redirectById[approval.id];
                const redirectOptions = departments
                  .filter((d) => d.id !== approval.departmentId)
                  .map((d) => ({ value: d.id, label: d.name }));
                return (
                  <li
                    key={approval.id}
                    className="rounded-xl border border-company-border bg-company-surface px-4 py-3 edge"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body font-semibold">{approval.title}</p>
                        <p className="mt-0.5 text-small text-company-muted">
                          {deptName(approval.departmentId)} · requested <RelTime ts={approval.requestedAt} />
                        </p>
                      </div>
                      <StatusPill label={approval.status} tone="warn" />
                    </div>
                    {approval.summary && (
                      <p className="mt-2 whitespace-pre-wrap text-small text-company-muted">{approval.summary}</p>
                    )}
                    {approval.diff && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-small text-accent">Diff</summary>
                        <pre className="mt-1.5 max-h-64 overflow-auto rounded-lg border border-company-border bg-code p-3 font-mono text-micro leading-relaxed">
                          {approval.diff}
                        </pre>
                      </details>
                    )}
                    <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-end">
                      <div className="min-w-0 flex-1">
                        <label className="sr-only" htmlFor={`approval-feedback-${approval.id}`}>
                          Feedback for {approval.title}
                        </label>
                        <Input
                          id={`approval-feedback-${approval.id}`}
                          value={feedback}
                          onChange={(e) =>
                            setFeedbackById((m) => ({ ...m, [approval.id]: e.target.value }))
                          }
                          placeholder="Feedback (optional)"
                        />
                      </div>
                      <div className="w-full lg:w-52">
                        <label className="sr-only" htmlFor={`approval-redirect-${approval.id}`}>
                          Redirect {approval.title} to department
                        </label>
                        <Select
                          id={`approval-redirect-${approval.id}`}
                          value={redirect}
                          onValueChange={(v) => setRedirectById((m) => ({ ...m, [approval.id]: v }))}
                          options={redirectOptions}
                          placeholder="Redirect to…"
                          aria-label={`Redirect ${approval.title} to`}
                          disabled={redirectOptions.length === 0}
                        />
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ok"
                          disabled={busyKey !== null}
                          onClick={() => void decide(approval, "approve")}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyKey !== null}
                          onClick={() => void decide(approval, "deny")}
                        >
                          Deny
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyKey !== null || !redirect}
                          onClick={() => void decide(approval, "redirect")}
                        >
                          Redirect
                        </Button>
                      </div>
                    </div>
                    {busyKey?.startsWith(`${approval.id}:`) && (
                      <p className="mt-2 text-micro text-company-muted" role="status">
                        Working…
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
