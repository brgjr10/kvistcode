import {
  ArrowLeft,
  Check,
  GitPullRequestArrow,
  ListTree,
  MessagesSquare,
  Plus,
  Send,
  Users,
} from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { RelTime } from "@/components/RelTime";
import { GitHubPanel } from "@/components/company/GitHubPanel";
import { ToolPicker } from "@/components/company/ToolPicker";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDepartment, useDepartmentContext, useDepartmentTasks } from "@/hooks/useDepartments";
import type { SubTask, TaskAssignment, TaskPriority } from "@/lib/types";
import { errorMessage } from "@/lib/utils";
import { useDepartmentStore } from "@/store/departmentStore";
import {
  ColorChip,
  CompanyError,
  CompanySection,
  StatusPill,
  departmentStatusTone,
  leadOf,
  memberStatusTone,
  priorityTone,
  taskStatusTone,
} from "./shared";

const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function subtaskTone(status: SubTask["status"]) {
  return status === "completed"
    ? ("ok" as const)
    : status === "in_progress"
      ? ("accent" as const)
      : status === "blocked"
        ? ("err" as const)
        : status === "handed_off"
          ? ("warn" as const)
          : ("muted" as const);
}

export function DepartmentView({
  departmentId,
  projectId,
  onBack,
}: {
  departmentId: string;
  projectId?: string;
  onBack?: () => void;
}) {
  const deptHook = useDepartment(departmentId);
  const department = deptHook.department;
  const members = deptHook.members;
  const tasksHook = useDepartmentTasks(departmentId);
  const tasks = tasksHook.tasks;
  const contextHook = useDepartmentContext(departmentId);

  const assignTask = useDepartmentStore((s) => s.assignTask);
  const requestApproval = useDepartmentStore((s) => s.requestApproval);
  const addContextMessage = useDepartmentStore((s) => s.addContextMessage);

  const formId = useId().replaceAll(":", "");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigning, setAssigning] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const error = deptHook.error ?? tasksHook.error ?? contextHook.error ?? null;
  const retryAll = () => {
    void deptHook.refresh();
    void tasksHook.refresh();
    void contextHook.refresh();
  };

  const failToast = (what: string) =>
    toast.error(what, { description: useDepartmentStore.getState().error ?? undefined });

  const submitTask = async (e: FormEvent) => {
    e.preventDefault();
    const title = taskTitle.trim();
    if (!title || assigning) return;
    setAssigning(true);
    const task = await assignTask({
      projectId: department?.projectId ?? projectId ?? "",
      departmentId,
      source: "boss_direct",
      sourceRef: null,
      title,
      description: taskDescription.trim(),
      priority,
      labels: [],
      parentTaskId: null,
      assignedBy: "boss",
      leadAgentId: department?.leadAgentId ?? null,
      assignedMembers: [],
      contextSnapshotId: null,
      requiredContext: [],
      dueAt: null,
      estimatedTokens: 0,
      estimatedDurationMs: 0,
    });
    setAssigning(false);
    if (!task) {
      failToast("Couldn't assign task");
      return;
    }
    setTaskTitle("");
    setTaskDescription("");
    toast.success(`Assigned “${task.title}”`);
  };

  const breakdown = async (task: TaskAssignment) => {
    const key = `breakdown:${task.id}`;
    if (busyKey) return;
    setBusyKey(key);
    try {
      const updated = await api.triggerTaskBreakdown(task.id, [
        { title: task.title, description: task.description },
      ]);
      toast.success("Task broken down", {
        description: `${updated.subTasks.length} subtask${updated.subTasks.length === 1 ? "" : "s"}`,
      });
      await tasksHook.refresh();
    } catch (e) {
      toast.error("Couldn't break down task", { description: errorMessage(e) });
    } finally {
      setBusyKey(null);
    }
  };

  const completeSubtask = async (subtask: SubTask) => {
    const key = `subtask:${subtask.id}`;
    if (busyKey) return;
    setBusyKey(key);
    try {
      await api.completeSubtask(subtask.id);
      await tasksHook.refresh();
    } catch (e) {
      toast.error("Couldn't complete subtask", { description: errorMessage(e) });
    } finally {
      setBusyKey(null);
    }
  };

  const askApproval = async (task: TaskAssignment) => {
    const key = `approval:${task.id}`;
    if (busyKey) return;
    setBusyKey(key);
    const approval = await requestApproval(task.id);
    setBusyKey(null);
    if (!approval) {
      failToast("Couldn't request approval");
      return;
    }
    toast.success("Approval requested", { description: approval.title });
  };

  const submitMessage = async (e: FormEvent) => {
    e.preventDefault();
    const content = message.trim();
    if (!content || sending) return;
    setSending(true);
    const result = await addContextMessage(departmentId, "boss", "chat", content);
    setSending(false);
    if (!result) {
      failToast("Couldn't add message");
      return;
    }
    setMessage("");
  };

  if (!department && deptHook.loading) {
    return (
      <div className="space-y-3" aria-label="Loading department" aria-busy>
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    );
  }

  const lead = department ? leadOf(department) : null;
  const activeTaskCount = tasks.filter(
    (t) => t.status === "queued" || t.status === "breaking_down" || t.status === "in_progress",
  ).length;

  return (
    <div className="flex flex-col gap-4 text-company-text">
      {error && <CompanyError error={error} onRetry={retryAll} />}

      <section className="rounded-xl border border-company-border bg-company-surface px-4 py-3 edge" aria-label="Department summary">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <ColorChip color={department?.color} className="h-3.5 w-3.5" />
              <h2 className="truncate text-[16px] font-semibold">{department?.name ?? "Department"}</h2>
              {department && (
                <StatusPill label={department.status} tone={departmentStatusTone(department.status)} />
              )}
              {department && <span className="text-micro text-company-muted">{department.type}</span>}
            </p>
            {department?.description && (
              <p className="mt-1 text-small text-company-muted">{department.description}</p>
            )}
          </div>
          {onBack && (
            <Button size="sm" variant="ghost" onClick={onBack}>
              <ArrowLeft /> Back to departments
            </Button>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-small sm:grid-cols-4">
          <div>
            <dt className="text-micro text-company-muted">Lead</dt>
            <dd className="truncate font-medium">{lead ?? "Unassigned"}</dd>
          </div>
          <div>
            <dt className="text-micro text-company-muted">Members</dt>
            <dd className="font-medium tabular">{department?.memberCount ?? members.length}</dd>
          </div>
          <div>
            <dt className="text-micro text-company-muted">Active tasks</dt>
            <dd className="font-medium tabular">{activeTaskCount}</dd>
          </div>
          <div>
            <dt className="text-micro text-company-muted">Project</dt>
            <dd className="truncate font-mono text-caption">{department?.projectId || projectId || "—"}</dd>
          </div>
        </dl>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <CompanySection title="Members" subtitle={`${members.length} in this department`} icon={<Users />}>
            {members.length === 0 ? (
              <p className="text-small text-company-muted">No members yet.</p>
            ) : (
              <ul className="space-y-1.5" aria-label="Department members">
                {members.map((member) => (
                  <li
                    key={member.id}
                    className="flex items-center gap-2.5 rounded-lg border border-line/60 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-small">{member.agentId}</span>
                      <span className="block text-micro capitalize text-company-muted">
                        {member.role.replaceAll("_", " ")} · {member.tasksCompleted} completed
                      </span>
                    </span>
                    <StatusPill label={member.status.replaceAll("_", " ")} tone={memberStatusTone(member.status)} />
                  </li>
                ))}
              </ul>
            )}
          </CompanySection>

          <CompanySection title="Tasks" subtitle={`${tasks.length} assigned`} icon={<ListTree />}>
            <form onSubmit={submitTask} className="mb-3 space-y-2" aria-label="Assign a task">
              <div>
                <label className="sr-only" htmlFor={`${formId}-title`}>
                  Task title
                </label>
                <Input
                  id={`${formId}-title`}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Task title"
                  maxLength={200}
                />
              </div>
              <div>
                <label className="sr-only" htmlFor={`${formId}-description`}>
                  Task description
                </label>
                <Textarea
                  id={`${formId}-description`}
                  value={taskDescription}
                  onChange={(e) => setTaskDescription(e.target.value)}
                  placeholder="Description (optional)"
                  className="min-h-16"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`${formId}-priority`}>
                  Priority
                </label>
                <Select
                  id={`${formId}-priority`}
                  value={priority}
                  onValueChange={(v) => setPriority(v as TaskPriority)}
                  options={PRIORITIES}
                  aria-label="Task priority"
                  className="w-40"
                />
                <Button type="submit" size="sm" variant="primary" disabled={!taskTitle.trim() || assigning}>
                  <Plus /> {assigning ? "Assigning…" : "Assign task"}
                </Button>
              </div>
            </form>

            {tasks.length === 0 ? (
              <p className="text-small text-company-muted">No tasks assigned yet.</p>
            ) : (
              <ul className="space-y-2" aria-label="Department tasks">
                {tasks.map((task) => {
                  const canBreakdown = task.subTasks.length === 0;
                  const canRequestApproval =
                    task.status !== "awaiting_approval" &&
                    task.status !== "approved" &&
                    task.status !== "completed" &&
                    task.status !== "denied" &&
                    task.status !== "redirected";
                  return (
                    <li key={task.id} className="rounded-lg border border-line/60 px-3 py-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-body font-medium">{task.title}</p>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-2 text-small text-company-muted">{task.description}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <StatusPill label={task.priority} tone={priorityTone(task.priority)} />
                          <StatusPill label={task.status.replaceAll("_", " ")} tone={taskStatusTone(task.status)} />
                        </div>
                      </div>
                      {task.subTasks.length > 0 && (
                        <ul className="mt-2 space-y-1" aria-label="Subtasks">
                          {task.subTasks.map((subtask) => (
                            <li key={subtask.id} className="flex items-center gap-2 text-small">
                              <span className="min-w-0 flex-1 truncate text-company-muted">{subtask.title}</span>
                              <StatusPill label={subtask.status.replaceAll("_", " ")} tone={subtaskTone(subtask.status)} />
                              {subtask.status !== "completed" && (
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  disabled={busyKey !== null}
                                  onClick={() => void completeSubtask(subtask)}
                                  aria-label={`Complete subtask ${subtask.title}`}
                                >
                                  <Check /> Complete
                                </Button>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {canBreakdown && (
                          <Button
                            size="xs"
                            variant="secondary"
                            disabled={busyKey !== null}
                            onClick={() => void breakdown(task)}
                          >
                            <ListTree /> Break down
                          </Button>
                        )}
                        {canRequestApproval && (
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={busyKey !== null}
                            onClick={() => void askApproval(task)}
                          >
                            <GitPullRequestArrow /> Request approval
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CompanySection>
        </div>

        <CompanySection
          title="Shared context"
          subtitle="Department timeline — everyone in the department sees this"
          icon={<MessagesSquare />}
          className="min-w-0"
        >
          {contextHook.messages.length === 0 ? (
            <p className="text-small text-company-muted">No messages yet. Post the first one below.</p>
          ) : (
            <ol className="space-y-2.5" aria-label="Shared context timeline">
              {contextHook.messages.map((entry) => (
                <li key={entry.id} className="flex gap-2.5">
                  <span className="w-12 shrink-0 pt-0.5 text-right text-micro text-company-muted">
                    <RelTime ts={entry.createdAt} />
                  </span>
                  <div className="min-w-0 flex-1 rounded-lg border border-line/60 px-3 py-2">
                    <p className="flex flex-wrap items-center gap-1.5 text-micro text-company-muted">
                      <span className="truncate font-mono">{entry.authorId}</span>
                      <StatusPill label={entry.type} tone={entry.type === "decision" ? "accent" : "muted"} />
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-body">{entry.content}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <form onSubmit={submitMessage} className="mt-3 flex items-start gap-2" aria-label="Add a context message">
            <label className="sr-only" htmlFor={`${formId}-message`}>
              Message for the department
            </label>
            <Input
              id={`${formId}-message`}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Message the department…"
              maxLength={2000}
            />
            <Button type="submit" size="sm" variant="primary" disabled={!message.trim() || sending} className="shrink-0">
              <Send /> {sending ? "Sending…" : "Post"}
            </Button>
          </form>
        </CompanySection>
      </div>

      <ToolPicker departmentId={departmentId} />
      <GitHubPanel departmentId={departmentId} projectId={department?.projectId ?? projectId} />
    </div>
  );
}
