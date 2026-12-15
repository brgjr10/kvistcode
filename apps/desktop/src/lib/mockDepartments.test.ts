import { describe, expect, it } from "vitest";
import { mockApi } from "./mock";

// The browser mock stands in for the Rust command: an empty projectId lists every
// department (the Company views are project-agnostic), a real id scopes to it.
describe("mock listDepartments empty project", () => {
  it("lists departments from all projects for an empty projectId", async () => {
    const created = await mockApi.createDepartment({
      projectId: "proj-wave5",
      name: "Wave5 QA",
      slug: "wave5-qa",
      description: "",
      type: "custom",
      color: "#fff",
      icon: "bot",
      config: {} as never,
      createdBy: "boss",
    });

    const all = await mockApi.listDepartments("");
    expect(all.some((d) => d.id === created.id)).toBe(true);

    const scoped = await mockApi.listDepartments("proj-wave5");
    expect(scoped.some((d) => d.id === created.id)).toBe(true);

    const other = await mockApi.listDepartments("proj-does-not-exist");
    expect(other.some((d) => d.id === created.id)).toBe(false);
  });
});
