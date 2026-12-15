import { create } from "zustand";
import { api } from "@/lib/api";
import type {
  AddMember,
  ApprovalDecision,
  ApprovalRequest,
  ContextMessage,
  ContextMessageType,
  CreateDepartment,
  CreateTask,
  Department,
  DepartmentMCPServer,
  DepartmentMember,
  DepartmentStatus,
  TaskAssignment,
  TaskPriority,
} from "@/lib/types";
import { errorMessage } from "@/lib/utils";

export interface DepartmentStoreState {
  departments: Department[];
  membersByDepartment: Record<string, DepartmentMember[]>;
  tasksByDepartment: Record<string, TaskAssignment[]>;
  approvals: ApprovalRequest[];
  contextByDepartment: Record<string, ContextMessage[]>;
  mcpByDepartment: Record<string, DepartmentMCPServer[]>;
  loading: boolean;
  error: string | null;

  refreshDepartments: (projectId?: string) => Promise<Department[] | undefined>;
  refreshDepartment: (departmentId: string) => Promise<Department | undefined>;
  refreshMembers: (departmentId: string) => Promise<DepartmentMember[] | undefined>;
  refreshTasks: (departmentId: string) => Promise<TaskAssignment[] | undefined>;
  refreshApprovals: (departmentId?: string | null) => Promise<ApprovalRequest[] | undefined>;
  refreshContext: (departmentId: string, limit?: number | null) => Promise<ContextMessage[] | undefined>;
  refreshMcp: (departmentId: string) => Promise<DepartmentMCPServer[] | undefined>;
  createDepartment: (input: CreateDepartment) => Promise<Department | undefined>;
  archiveDepartment: (id: string) => Promise<void>;
  setDepartmentStatus: (id: string, status: DepartmentStatus) => Promise<Department | undefined>;
  addMember: (departmentId: string, input: Omit<AddMember, "departmentId">) => Promise<DepartmentMember | undefined>;
  removeMember: (departmentId: string, memberId: string) => Promise<void>;
  assignTask: (input: CreateTask) => Promise<TaskAssignment | undefined>;
  decideApproval: (
    approvalId: string,
    decision: ApprovalDecision,
    feedback?: string | null,
    redirectDepartmentId?: string | null,
  ) => Promise<TaskAssignment | undefined>;
  requestApproval: (taskId: string) => Promise<ApprovalRequest | undefined>;
  toggleMcpServer: (
    departmentId: string,
    mcpServerId: string,
    enabled: boolean,
  ) => Promise<DepartmentMCPServer | undefined>;
  setToolOverride: (
    departmentId: string,
    mcpServerId: string,
    toolName: string,
    enabled: boolean,
  ) => Promise<DepartmentMCPServer | undefined>;
  addContextMessage: (
    departmentId: string,
    authorId: string,
    messageType: ContextMessageType,
    content: string,
  ) => Promise<ContextMessage | undefined>;
  importGithubIssue: (
    projectId: string,
    repo: string,
    issueNumber: number,
    departmentId: string,
    priority: TaskPriority,
  ) => Promise<TaskAssignment | undefined>;
  browseGithubRepos: (org?: string | null, limit?: number | null) => Promise<Record<string, unknown>[] | undefined>;
  cloneGithubRepo: (
    projectId: string,
    repo: string,
    departmentId?: string | null,
  ) => Promise<Record<string, unknown> | undefined>;
}

/**
 * Agent Company departments, tasks, approvals, shared context and per-department MCP servers.
 * Every action calls the matching `api` wrapper, keeps local state in sync with the returned
 * entity, and captures failures in `error` (resolving `undefined` instead of rejecting, the
 * same convention as `useApp`'s loaders) with `loading` cleared either way.
 */
export const useDepartmentStore = create<DepartmentStoreState>((set) => {
  const fail = (e: unknown) => set({ loading: false, error: errorMessage(e) });

  const upsertDepartment = (dept: Department) =>
    set((s) => ({
      departments: s.departments.some((d) => d.id === dept.id)
        ? s.departments.map((d) => (d.id === dept.id ? dept : d))
        : [...s.departments, dept],
    }));

  const upsertTask = (task: TaskAssignment) =>
    set((s) => {
      const list = s.tasksByDepartment[task.departmentId] ?? [];
      return {
        tasksByDepartment: {
          ...s.tasksByDepartment,
          [task.departmentId]: list.some((t) => t.id === task.id)
            ? list.map((t) => (t.id === task.id ? task : t))
            : [...list, task],
        },
      };
    });

  const upsertMcpServer = (departmentId: string, server: DepartmentMCPServer) =>
    set((s) => {
      const list = s.mcpByDepartment[departmentId] ?? [];
      return {
        mcpByDepartment: {
          ...s.mcpByDepartment,
          [departmentId]: list.some((srv) => srv.id === server.id || srv.mcpServerId === server.mcpServerId)
            ? list.map((srv) => (srv.id === server.id || srv.mcpServerId === server.mcpServerId ? server : srv))
            : [...list, server],
        },
      };
    });

  return {
    departments: [],
    membersByDepartment: {},
    tasksByDepartment: {},
    approvals: [],
    contextByDepartment: {},
    mcpByDepartment: {},
    loading: false,
    error: null,

    refreshDepartments: async (projectId) => {
      set({ loading: true, error: null });
      try {
        const departments = await api.listDepartments(projectId ?? "");
        set({ departments, loading: false });
        return departments;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshDepartment: async (departmentId) => {
      set({ loading: true, error: null });
      try {
        const dept = await api.getDepartment(departmentId);
        upsertDepartment(dept);
        set((s) => ({
          membersByDepartment: { ...s.membersByDepartment, [dept.id]: dept.members ?? [] },
          loading: false,
        }));
        return dept;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshMembers: async (departmentId) => {
      set({ loading: true, error: null });
      try {
        const members = await api.getDepartmentMembers(departmentId);
        set((s) => ({ membersByDepartment: { ...s.membersByDepartment, [departmentId]: members }, loading: false }));
        return members;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshTasks: async (departmentId) => {
      set({ loading: true, error: null });
      try {
        const tasks = await api.listTaskAssignments(departmentId);
        set((s) => ({ tasksByDepartment: { ...s.tasksByDepartment, [departmentId]: tasks }, loading: false }));
        return tasks;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshApprovals: async (departmentId) => {
      set({ loading: true, error: null });
      try {
        const approvals = await api.listPendingApprovals(departmentId ?? null);
        if (departmentId == null) {
          set({ approvals, loading: false });
        } else {
          set((s) => ({
            approvals: [...s.approvals.filter((a) => a.departmentId !== departmentId), ...approvals],
            loading: false,
          }));
        }
        return approvals;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshContext: async (departmentId, limit) => {
      set({ loading: true, error: null });
      try {
        const messages = await api.getDepartmentContext(departmentId, limit ?? null);
        set((s) => ({ contextByDepartment: { ...s.contextByDepartment, [departmentId]: messages }, loading: false }));
        return messages;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    refreshMcp: async (departmentId) => {
      set({ loading: true, error: null });
      try {
        const servers = await api.listDepartmentMcpServers(departmentId);
        set((s) => ({ mcpByDepartment: { ...s.mcpByDepartment, [departmentId]: servers }, loading: false }));
        return servers;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    createDepartment: async (input) => {
      set({ loading: true, error: null });
      try {
        const dept = await api.createDepartment(input);
        upsertDepartment(dept);
        if (dept.members?.length) {
          set((s) => ({ membersByDepartment: { ...s.membersByDepartment, [dept.id]: dept.members } }));
        }
        set({ loading: false });
        return dept;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    archiveDepartment: async (id) => {
      set({ loading: true, error: null });
      try {
        await api.archiveDepartment(id);
        set((s) => ({
          departments: s.departments.map((d) => (d.id === id ? { ...d, status: "archived" as const } : d)),
          loading: false,
        }));
      } catch (e) {
        fail(e);
      }
    },

    setDepartmentStatus: async (id, status) => {
      set({ loading: true, error: null });
      try {
        const dept = await api.setDepartmentStatus(id, status);
        upsertDepartment(dept);
        set({ loading: false });
        return dept;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    addMember: async (departmentId, input) => {
      set({ loading: true, error: null });
      try {
        const member = await api.addDepartmentMember({ ...input, departmentId });
        set((s) => {
          const list = s.membersByDepartment[departmentId] ?? [];
          const members = list.some((m) => m.id === member.id)
            ? list.map((m) => (m.id === member.id ? member : m))
            : [...list, member];
          return {
            membersByDepartment: { ...s.membersByDepartment, [departmentId]: members },
            departments: s.departments.map((d) => {
              if (d.id !== departmentId) return d;
              const deptMembers = d.members.some((m) => m.id === member.id)
                ? d.members.map((m) => (m.id === member.id ? member : m))
                : [...d.members, member];
              return { ...d, members: deptMembers, memberCount: d.memberCount + (deptMembers.length === d.members.length ? 0 : 1) };
            }),
            loading: false,
          };
        });
        return member;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    removeMember: async (departmentId, memberId) => {
      set({ loading: true, error: null });
      try {
        await api.removeDepartmentMember(memberId);
        set((s) => ({
          membersByDepartment: {
            ...s.membersByDepartment,
            [departmentId]: (s.membersByDepartment[departmentId] ?? []).filter((m) => m.id !== memberId),
          },
          departments: s.departments.map((d) =>
            d.id === departmentId
              ? { ...d, members: d.members.filter((m) => m.id !== memberId), memberCount: Math.max(0, d.memberCount - 1) }
              : d,
          ),
          loading: false,
        }));
      } catch (e) {
        fail(e);
      }
    },

    assignTask: async (input) => {
      set({ loading: true, error: null });
      try {
        const task = await api.assignTaskToDepartment(input);
        upsertTask(task);
        set({ loading: false });
        return task;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    decideApproval: async (approvalId, decision, feedback, redirectDepartmentId) => {
      set({ loading: true, error: null });
      try {
        const task = await api.decideApproval(approvalId, decision, feedback ?? null, redirectDepartmentId ?? null);
        set((s) => ({ approvals: s.approvals.filter((a) => a.id !== approvalId) }));
        upsertTask(task);
        set({ loading: false });
        return task;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    requestApproval: async (taskId) => {
      set({ loading: true, error: null });
      try {
        const approval = await api.requestApproval(taskId);
        set((s) => ({
          approvals: s.approvals.some((a) => a.id === approval.id)
            ? s.approvals.map((a) => (a.id === approval.id ? approval : a))
            : [...s.approvals, approval],
          tasksByDepartment: Object.fromEntries(
            Object.entries(s.tasksByDepartment).map(([deptId, tasks]) => [
              deptId,
              tasks.map((t) =>
                t.id === approval.taskId
                  ? { ...t, status: "awaiting_approval" as const, approvalRequestId: approval.id, approvalStatus: "pending" as const }
                  : t,
              ),
            ]),
          ),
          loading: false,
        }));
        return approval;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    toggleMcpServer: async (departmentId, mcpServerId, enabled) => {
      set({ loading: true, error: null });
      try {
        const server = await api.toggleDepartmentMcpServer(departmentId, mcpServerId, enabled);
        upsertMcpServer(departmentId, server);
        set({ loading: false });
        return server;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    setToolOverride: async (departmentId, mcpServerId, toolName, enabled) => {
      set({ loading: true, error: null });
      try {
        const server = await api.setDepartmentToolOverride(departmentId, mcpServerId, toolName, enabled);
        upsertMcpServer(departmentId, server);
        set({ loading: false });
        return server;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    addContextMessage: async (departmentId, authorId, messageType, content) => {
      set({ loading: true, error: null });
      try {
        const message = await api.addContextMessage(departmentId, authorId, messageType, content);
        set((s) => {
          const list = s.contextByDepartment[departmentId] ?? [];
          const already = list.some((m) => m.id === message.id);
          return {
            contextByDepartment: {
              ...s.contextByDepartment,
              [departmentId]: already ? list.map((m) => (m.id === message.id ? message : m)) : [...list, message],
            },
            loading: false,
          };
        });
        return message;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    importGithubIssue: async (projectId, repo, issueNumber, departmentId, priority) => {
      set({ loading: true, error: null });
      try {
        const task = await api.githubImportIssue(projectId, repo, issueNumber, departmentId, priority);
        upsertTask(task);
        set({ loading: false });
        return task;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    browseGithubRepos: async (org, limit) => {
      set({ loading: true, error: null });
      try {
        const repos = await api.githubBrowseRepos(org ?? null, limit ?? null);
        set({ loading: false });
        return repos;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },

    cloneGithubRepo: async (projectId, repo, departmentId) => {
      set({ loading: true, error: null });
      try {
        const result = await api.githubCloneRepo(projectId, repo, departmentId ?? null);
        set({ loading: false });
        return result;
      } catch (e) {
        fail(e);
        return undefined;
      }
    },
  };
});

