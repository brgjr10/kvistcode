import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApprovalRequest, CreateDepartment, Department, TaskAssignment } from "@/lib/types";

const listDepartments = vi.fn();
const createDepartment = vi.fn();
const decideApprovalApi = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    listDepartments: (projectId: string) => listDepartments(projectId),
    createDepartment: (req: CreateDepartment) => createDepartment(req),
    decideApproval: (
      approvalId: string,
      decision: string,
      feedback?: string | null,
      redirectDepartmentId?: string | null,
    ) => decideApprovalApi(approvalId, decision, feedback, redirectDepartmentId),
  },
}));

import { useDepartmentStore } from "./departmentStore";

const dept = (id: string): Department =>
  ({
    id,
    projectId: "proj-1",
    name: `Dept ${id}`,
    slug: id,
    description: "",
    type: "custom",
    color: "#fff",
    icon: "bot",
    config: {},
    status: "active",
    leadAgentId: null,
    members: [],
    memberCount: 0,
    createdAt: 1,
    updatedAt: 1,
    createdBy: "boss",
  }) as unknown as Department;

const approval = (id: string): ApprovalRequest =>
  ({
    id,
    taskId: `task-for-${id}`,
    departmentId: "dept-1",
    title: `Approval ${id}`,
    summary: "",
    diff: null,
    artifacts: [],
    status: "pending",
    decision: null,
    feedback: null,
    requestedAt: 1,
    decidedAt: null,
    decidedBy: null,
    autoApproveRules: [],
  }) as unknown as ApprovalRequest;

const task = (id: string): TaskAssignment =>
  ({
    id,
    projectId: "proj-1",
    departmentId: "dept-1",
    source: "boss_direct",
    sourceRef: null,
    title: `Task ${id}`,
    description: "",
    priority: "medium",
    labels: [],
    status: "completed",
    parentTaskId: null,
    subTasks: [],
    assignedBy: "boss",
    leadAgentId: null,
    assignedMembers: [],
    contextSnapshotId: null,
    requiredContext: [],
    createdAt: 1,
    startedAt: null,
    completedAt: 2,
    dueAt: null,
    approvalRequestId: null,
    approvalStatus: "approved",
    approvalFeedback: null,
    estimatedTokens: 0,
    actualTokens: 0,
    estimatedDurationMs: 0,
    actualDurationMs: 0,
  }) as unknown as TaskAssignment;

const createInput = { projectId: "proj-1", name: "Dept dept-new" } as unknown as CreateDepartment;

describe("useDepartmentStore", () => {
  beforeEach(() => {
    listDepartments.mockReset();
    createDepartment.mockReset();
    decideApprovalApi.mockReset();
    useDepartmentStore.setState({
      departments: [],
      membersByDepartment: {},
      tasksByDepartment: {},
      approvals: [],
      contextByDepartment: {},
      mcpByDepartment: {},
      loading: false,
      error: null,
    });
  });

  it("refreshDepartments populates state", async () => {
    const d1 = dept("dept-1");
    const d2 = dept("dept-2");
    listDepartments.mockResolvedValue([d1, d2]);

    const result = await useDepartmentStore.getState().refreshDepartments("proj-1");

    expect(listDepartments).toHaveBeenCalledWith("proj-1");
    expect(result).toEqual([d1, d2]);
    expect(useDepartmentStore.getState().departments).toEqual([d1, d2]);
    expect(useDepartmentStore.getState().loading).toBe(false);
    expect(useDepartmentStore.getState().error).toBeNull();
  });

  it("refreshDepartments captures errors into error and clears loading", async () => {
    listDepartments.mockRejectedValue(new Error("boom"));

    const result = await useDepartmentStore.getState().refreshDepartments("proj-1");

    expect(result).toBeUndefined();
    expect(useDepartmentStore.getState().departments).toEqual([]);
    expect(useDepartmentStore.getState().error).toBe("boom");
    expect(useDepartmentStore.getState().loading).toBe(false);
  });

  it("createDepartment appends the returned dept", async () => {
    const created = dept("dept-new");
    createDepartment.mockResolvedValue(created);

    const result = await useDepartmentStore.getState().createDepartment(createInput);

    expect(createDepartment).toHaveBeenCalledWith(createInput);
    expect(result).toBe(created);
    expect(useDepartmentStore.getState().departments).toEqual([created]);
    expect(useDepartmentStore.getState().error).toBeNull();
  });

  it("decideApproval removes the decided approval and upserts the returned task", async () => {
    const a1 = approval("approval-1");
    const a2 = approval("approval-2");
    const decidedTask = task("task-1");
    decideApprovalApi.mockResolvedValue(decidedTask);
    useDepartmentStore.setState({ approvals: [a1, a2], tasksByDepartment: { "dept-1": [] } });

    const result = await useDepartmentStore.getState().decideApproval("approval-1", "approve");

    expect(decideApprovalApi).toHaveBeenCalledWith("approval-1", "approve", null, null);
    expect(result).toBe(decidedTask);
    expect(useDepartmentStore.getState().approvals).toEqual([a2]);
    expect(useDepartmentStore.getState().tasksByDepartment["dept-1"]).toEqual([decidedTask]);
    expect(useDepartmentStore.getState().loading).toBe(false);
    expect(useDepartmentStore.getState().error).toBeNull();
  });

  it("refreshDepartments with no projectId asks the api for the empty (all-project) list", async () => {
    const d1 = dept("dept-1");
    listDepartments.mockResolvedValue([d1]);

    const result = await useDepartmentStore.getState().refreshDepartments();

    expect(listDepartments).toHaveBeenCalledWith("");
    expect(result).toEqual([d1]);
    expect(useDepartmentStore.getState().departments).toEqual([d1]);
  });
});
