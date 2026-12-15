import { useCallback, useEffect } from "react";
import type { ApprovalRequest, ContextMessage, Department, DepartmentMember, TaskAssignment } from "@/lib/types";
import { useDepartmentStore } from "@/store/departmentStore";

// Stable empty fallbacks so selectors don't return a fresh array on every render.
const EMPTY_MEMBERS: DepartmentMember[] = [];
const EMPTY_TASKS: TaskAssignment[] = [];
const EMPTY_MESSAGES: ContextMessage[] = [];

/**
 * Agent Company departments of a project (all departments when no projectId is given).
 * Refreshes on mount and whenever `projectId` changes.
 */
export function useDepartments(projectId?: string): {
  departments: Department[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<Department[] | undefined>;
} {
  const departments = useDepartmentStore((s) => s.departments);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshDepartments = useDepartmentStore((s) => s.refreshDepartments);

  const refresh = useCallback(() => refreshDepartments(projectId), [refreshDepartments, projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { departments, loading, error, refresh };
}

/**
 * One department (from the store's list, fetched via `getDepartment` when not loaded yet)
 * plus its members. Pass a null/undefined id while nothing is selected: nothing is fetched.
 */
export function useDepartment(departmentId: string | null | undefined): {
  department: Department | null;
  members: DepartmentMember[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
} {
  const department = useDepartmentStore((s) => s.departments.find((d) => d.id === departmentId) ?? null);
  const members = useDepartmentStore((s) => s.membersByDepartment[departmentId ?? ""] ?? EMPTY_MEMBERS);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshDepartment = useDepartmentStore((s) => s.refreshDepartment);
  const refreshMembers = useDepartmentStore((s) => s.refreshMembers);

  const refresh = useCallback(async () => {
    if (!departmentId) return;
    await Promise.all([refreshDepartment(departmentId), refreshMembers(departmentId)]);
  }, [departmentId, refreshDepartment, refreshMembers]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { department, members, loading, error, refresh };
}

/** Task assignments of one department. Refreshes on mount / when the department changes. */
export function useDepartmentTasks(departmentId: string | null | undefined): {
  tasks: TaskAssignment[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<TaskAssignment[] | undefined>;
} {
  const tasks = useDepartmentStore((s) => s.tasksByDepartment[departmentId ?? ""] ?? EMPTY_TASKS);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshTasks = useDepartmentStore((s) => s.refreshTasks);

  const refresh = useCallback(
    () => (departmentId ? refreshTasks(departmentId) : Promise.resolve(undefined)),
    [departmentId, refreshTasks],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { tasks, loading, error, refresh };
}

/**
 * Pending approvals (all departments, or one department's when `departmentId` is given).
 * Refreshes on mount / when `departmentId` changes.
 */
export function useApprovals(departmentId?: string | null): {
  approvals: ApprovalRequest[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<ApprovalRequest[] | undefined>;
} {
  const allApprovals = useDepartmentStore((s) => s.approvals);
  const approvals = departmentId == null ? allApprovals : allApprovals.filter((a) => a.departmentId === departmentId);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshApprovals = useDepartmentStore((s) => s.refreshApprovals);

  const refresh = useCallback(() => refreshApprovals(departmentId ?? null), [departmentId, refreshApprovals]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { approvals, loading, error, refresh };
}

/** Shared-context messages of one department. Refreshes on mount / when the department changes. */
export function useDepartmentContext(
  departmentId: string | null | undefined,
  limit?: number,
): {
  messages: ContextMessage[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<ContextMessage[] | undefined>;
} {
  const messages = useDepartmentStore((s) => s.contextByDepartment[departmentId ?? ""] ?? EMPTY_MESSAGES);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshContext = useDepartmentStore((s) => s.refreshContext);

  const refresh = useCallback(
    () => (departmentId ? refreshContext(departmentId, limit ?? null) : Promise.resolve(undefined)),
    [departmentId, limit, refreshContext],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { messages, loading, error, refresh };
}
