import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type {
  Department,
  DepartmentConfig,
  DepartmentStatus,
  MemberStatus,
  TaskPriority,
  TaskStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export type PillTone = "ok" | "warn" | "err" | "accent" | "muted";

const TONES: Record<PillTone, string> = {
  ok: "border-ok/30 bg-ok/10 text-ok",
  warn: "border-warn/35 bg-warn/10 text-warn",
  err: "border-err/35 bg-err/10 text-err",
  accent: "border-accent/30 bg-accent/10 text-accent",
  muted: "border-line bg-raised text-muted",
};

export function StatusPill({ label, tone = "muted", className }: { label: string; tone?: PillTone; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-1.5 py-0.5 text-micro font-medium leading-[14px]",
        TONES[tone],
        className,
      )}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export function departmentStatusTone(status: DepartmentStatus): PillTone {
  return status === "active" ? "ok" : status === "paused" ? "warn" : "muted";
}

export function memberStatusTone(status: MemberStatus): PillTone {
  return status === "working"
    ? "ok"
    : status === "blocked"
      ? "err"
      : status === "awaiting_review"
        ? "warn"
        : "muted";
}

export function taskStatusTone(status: TaskStatus): PillTone {
  return status === "completed" || status === "approved"
    ? "ok"
    : status === "denied" || status === "redirected"
      ? "err"
      : status === "awaiting_approval"
        ? "warn"
        : status === "in_progress" || status === "breaking_down"
          ? "accent"
          : "muted";
}

export function priorityTone(priority: TaskPriority): PillTone {
  return priority === "critical" ? "err" : priority === "high" ? "warn" : priority === "medium" ? "accent" : "muted";
}

export function CompanyError({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-xl border border-err/30 bg-err/[0.06] px-4 py-3 text-body"
    >
      <span className="min-w-0 flex-1 text-err">
        Couldn&apos;t load Agent Company data: <span className="selectable font-mono text-caption">{error}</span>
      </span>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw className="!h-3.5 !w-3.5" /> Retry
        </Button>
      )}
    </div>
  );
}

export function CompanySection({
  title,
  subtitle,
  icon,
  right,
  children,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-company-border bg-company-surface edge", className)}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-company-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <span className="text-company-primary [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
          <div className="min-w-0">
            <h2 className="truncate text-body font-semibold text-company-text">{title}</h2>
            {subtitle && <p className="truncate text-micro text-company-muted">{subtitle}</p>}
          </div>
        </div>
        {right && <div className="flex shrink-0 items-center gap-1.5">{right}</div>}
      </header>
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

export function ColorChip({ color, className }: { color?: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-3 w-3 shrink-0 rounded-full border border-line-strong", className)}
      style={{ backgroundColor: color ? color : "var(--company-primary)" }}
    />
  );
}

export function leadOf(dept: Pick<Department, "leadAgentId" | "members">): string | null {
  const lead = dept.members.find((m) => m.role === "lead");
  return lead?.agentId ?? dept.leadAgentId ?? null;
}

export function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "department";
}

export function defaultDepartmentConfig(): DepartmentConfig {
  return {
    maxMembers: 4,
    minMembers: 2,
    agentRoles: ["lead", "senior", "junior", "junior"],
    allowedTools: [],
    blockedTools: [],
    mcpServers: [],
    autoAssignLead: true,
    requireApproval: true,
    approvalRules: [],
    contextRetentionDays: 30,
    contextMaxTokens: 2000000,
    githubRepos: [],
    githubLabels: [],
  };
}

function stringField(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

function overrideEnabled(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value !== "disabled" && value !== "false";
  if (value != null && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    if (typeof record.enabled === "boolean") return record.enabled;
    if (typeof record.disabled === "boolean") return !record.disabled;
    if (typeof record.allowed === "boolean") return record.allowed;
  }
  return true;
}

export function parseToolOverrides(raw: unknown): { name: string; enabled: boolean }[] {
  const byName = new Map<string, boolean>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" && item.trim()) {
        byName.set(item, true);
      } else if (item != null && typeof item === "object") {
        const name = stringField(item as Record<string, unknown>, ["name", "tool", "toolName", "id"]);
        if (name) byName.set(name, overrideEnabled(item));
      }
    }
  } else if (raw != null && typeof raw === "object") {
    for (const [name, value] of Object.entries(raw as Record<string, unknown>)) {
      if (name.trim()) byName.set(name, overrideEnabled(value));
    }
  }
  return [...byName.entries()].map(([name, enabled]) => ({ name, enabled }));
}

export function repoIdentifier(repo: Record<string, unknown>): string {
  return stringField(repo, ["nameWithOwner", "fullName", "full_name", "name", "title", "html_url", "htmlUrl", "url"]) ?? "";
}

export function repoDescription(repo: Record<string, unknown>): string | null {
  return stringField(repo, ["description", "summary"]);
}

export function repoIsPrivate(repo: Record<string, unknown>): boolean {
  return repo.isPrivate === true || repo.private === true || repo.visibility === "private";
}
