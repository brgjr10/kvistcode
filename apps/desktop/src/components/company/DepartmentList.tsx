import { Network, Pause, Play, Plus, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { DepartmentView } from "@/components/company/DepartmentView";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDepartments } from "@/hooks/useDepartments";
import type { Department, DepartmentType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDepartmentStore } from "@/store/departmentStore";
import { useUi } from "@/store/ui";
import {
  ColorChip,
  CompanyError,
  StatusPill,
  defaultDepartmentConfig,
  departmentStatusTone,
  leadOf,
  slugify,
} from "./shared";

export function DepartmentList({ projectId }: { projectId?: string } = {}) {
  const { departments, loading, error, refresh } = useDepartments(projectId);
  const createDepartment = useDepartmentStore((s) => s.createDepartment);
  const setDepartmentStatus = useDepartmentStore((s) => s.setDepartmentStatus);
  const archiveDepartment = useDepartmentStore((s) => s.archiveDepartment);
  const selectedDepartmentId = useUi((s) => s.selectedDepartmentId);
  const openDepartment = useUi((s) => s.openDepartment);
  const setSelectedDepartmentId = useUi((s) => s.setSelectedDepartmentId);

  const [name, setName] = useState("");
  const [type, setType] = useState<DepartmentType>("custom");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [archiving, setArchiving] = useState<Department | null>(null);


  const submitCreate = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    const dept = await createDepartment({
      projectId: projectId ?? "",
      name: trimmed,
      slug: slugify(trimmed),
      description: "",
      type,
      color: "#4fc3f7",
      icon: "building",
      config: defaultDepartmentConfig(),
      createdBy: "boss",
    });
    setCreating(false);
    if (!dept) {
      toast.error("Couldn't create department", {
        description: useDepartmentStore.getState().error ?? undefined,
      });
      return;
    }
    setName("");
    toast.success(`Created “${dept.name}”`);
    openDepartment(dept.id);
  };

  const toggleStatus = async (dept: Department) => {
    if (busyId) return;
    setBusyId(dept.id);
    const next = dept.status === "active" ? "paused" : "active";
    const updated = await setDepartmentStatus(dept.id, next);
    setBusyId(null);
    if (!updated) {
      toast.error(`Couldn't ${next === "paused" ? "pause" : "resume"} “${dept.name}”`, {
        description: useDepartmentStore.getState().error ?? undefined,
      });
    }
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    const target = archiving;
    await archiveDepartment(target.id);
    const failed = useDepartmentStore.getState().error;
    if (failed) {
      toast.error(`Couldn't archive “${target.name}”`, { description: failed });
      return;
    }
    toast.success(`Archived “${target.name}”`);
    if (selectedDepartmentId === target.id) setSelectedDepartmentId(null);
    setArchiving(null);
  };

  return (
    <div className="@container flex h-full flex-col bg-company-bg text-company-text">
      <PageHeader
        icon={<Network />}
        title="Departments"
        subtitle={`${departments.length} ${departments.length === 1 ? "department" : "departments"}`}
        right={
          <Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
          </Button>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-4 pb-10 pt-4 @2xl:px-6 @2xl:pt-6">
          {error && <CompanyError error={error} onRetry={() => void refresh()} />}

          <form
            onSubmit={submitCreate}
            className="rounded-xl border border-company-border bg-company-surface edge"
            aria-label="Create department"
          >
            <div className="border-b border-company-border px-4 py-3">
              <h2 className="text-body font-semibold">Create department</h2>
            </div>
            <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Label htmlFor="company-new-department">Name</Label>
                <Input
                  id="company-new-department"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Frontend"
                  maxLength={80}
                />
              </div>
              <div className="w-full sm:w-44">
                <Label htmlFor="company-new-department-type">Type</Label>
                <Select
                  id="company-new-department-type"
                  value={type}
                  onValueChange={(v) => setType(v as DepartmentType)}
                  options={[
                    { value: "default", label: "Default" },
                    { value: "custom", label: "Custom" },
                  ]}
                  aria-label="Department type"
                />
              </div>
              <Button type="submit" variant="primary" disabled={!name.trim() || creating}>
                <Plus /> {creating ? "Creating…" : "Create Department"}
              </Button>
            </div>
          </form>

          {loading && departments.length === 0 ? (
            <ul className="space-y-2.5" aria-label="Loading departments" aria-busy>
              {[0, 1].map((i) => (
                <li key={i} className="flex items-center gap-4 rounded-xl border border-company-border bg-company-surface px-4 py-4">
                  <Skeleton className="h-[26px] w-[26px] rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-48" />
                    <Skeleton className="h-3 w-72 max-w-full" />
                  </div>
                  <Skeleton className="h-8 w-40 rounded-lg" />
                </li>
              ))}
            </ul>
          ) : departments.length === 0 ? (
            <EmptyState
              icon={<Network />}
              title="No departments yet"
              description="Create your first department above, then assign tasks to it from its page."
            />
          ) : (
            <ul className="space-y-2.5" aria-label="Departments">
              {departments.map((dept) => {
                const lead = leadOf(dept);
                const busy = busyId === dept.id;
                return (
                  <li
                    key={dept.id}
                    className={cn(
                      "rounded-xl border bg-company-surface edge",
                      dept.id === selectedDepartmentId ? "border-accent/50" : "border-company-border",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <ColorChip color={dept.color} className="h-3.5 w-3.5" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-body font-semibold">{dept.name}</span>
                          <StatusPill label={dept.status} tone={departmentStatusTone(dept.status)} />
                          <span className="text-micro text-company-muted">{dept.type}</span>
                        </p>
                        <p className="mt-0.5 truncate text-small text-company-muted">
                          {dept.memberCount} {dept.memberCount === 1 ? "member" : "members"} · Lead:{" "}
                          {lead ?? "Unassigned"}
                          {dept.description ? ` · ${dept.description}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => openDepartment(dept.id)}>
                          View
                        </Button>
                        {dept.status !== "archived" && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void toggleStatus(dept)}>
                            {dept.status === "active" ? <Pause /> : <Play />}
                            {dept.status === "active" ? "Pause" : "Resume"}
                          </Button>
                        )}
                        {dept.status !== "archived" && (
                          <Button size="sm" variant="danger" onClick={() => setArchiving(dept)}>
                            Archive
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {selectedDepartmentId && (
            <DepartmentView
              departmentId={selectedDepartmentId}
              projectId={projectId}
              onBack={() => setSelectedDepartmentId(null)}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(o) => !o && setArchiving(null)}
        danger
        title="Archive department?"
        description={
          archiving ? (
            <>
              “{archiving.name}” will be archived and stop showing as an active department.
            </>
          ) : null
        }
        confirmLabel="Archive department"
        onConfirm={confirmArchive}
      />
    </div>
  );
}
