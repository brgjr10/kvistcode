import { Plug, Plus, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useDepartmentStore } from "@/store/departmentStore";
import { CompanyError, CompanySection, parseToolOverrides } from "./shared";

export function ToolPicker({ departmentId }: { departmentId: string }) {
  const servers = useDepartmentStore((s) => s.mcpByDepartment[departmentId] ?? EMPTY_SERVERS);
  const loading = useDepartmentStore((s) => s.loading);
  const error = useDepartmentStore((s) => s.error);
  const refreshMcp = useDepartmentStore((s) => s.refreshMcp);
  const toggleMcpServer = useDepartmentStore((s) => s.toggleMcpServer);
  const setToolOverride = useDepartmentStore((s) => s.setToolOverride);

  const [newServerId, setNewServerId] = useState("");
  const [toolDraftByServer, setToolDraftByServer] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (departmentId) void refreshMcp(departmentId);
  }, [departmentId, refreshMcp]);

  const failToast = (what: string) =>
    toast.error(what, { description: useDepartmentStore.getState().error ?? undefined });

  const toggle = async (mcpServerId: string, enabled: boolean) => {
    if (busyKey) return;
    setBusyKey(`server:${mcpServerId}`);
    const result = await toggleMcpServer(departmentId, mcpServerId, enabled);
    setBusyKey(null);
    if (!result) failToast("Couldn't update MCP server");
  };

  const setOverride = async (mcpServerId: string, toolName: string, enabled: boolean) => {
    const key = `tool:${mcpServerId}:${toolName}`;
    if (busyKey) return;
    setBusyKey(key);
    const result = await setToolOverride(departmentId, mcpServerId, toolName, enabled);
    setBusyKey(null);
    if (!result) failToast("Couldn't update tool override");
  };

  const addServer = async (e: FormEvent) => {
    e.preventDefault();
    const id = newServerId.trim();
    if (!id || busyKey) return;
    setBusyKey(`server:${id}`);
    const result = await toggleMcpServer(departmentId, id, true);
    setBusyKey(null);
    if (!result) {
      failToast("Couldn't add MCP server");
      return;
    }
    setNewServerId("");
    toast.success(`Enabled MCP server “${id}”`);
  };

  const applyDraftTool = async (mcpServerId: string, enabled: boolean) => {
    const toolName = (toolDraftByServer[mcpServerId] ?? "").trim();
    if (!toolName) {
      toast.error("Enter a tool name first");
      return;
    }
    await setOverride(mcpServerId, toolName, enabled);
    if (useDepartmentStore.getState().error == null) {
      setToolDraftByServer((m) => ({ ...m, [mcpServerId]: "" }));
    }
  };

  return (
    <CompanySection
      title="Department tools"
      subtitle="MCP servers and per-tool overrides for this department"
      icon={<Plug />}
      right={
        <Button size="sm" variant="secondary" onClick={() => void refreshMcp(departmentId)} disabled={loading}>
          <RefreshCw className={cn(loading && "animate-spin")} /> Refresh
        </Button>
      }
    >
      {error && (
        <div className="mb-3">
          <CompanyError error={error} onRetry={() => void refreshMcp(departmentId)} />
        </div>
      )}

      <form onSubmit={addServer} className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end" aria-label="Add MCP server">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="company-new-mcp-server">
            MCP server ID
          </label>
          <Input
            id="company-new-mcp-server"
            value={newServerId}
            onChange={(e) => setNewServerId(e.target.value)}
            placeholder="MCP server ID to enable, e.g. filesystem"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={!newServerId.trim() || busyKey !== null}>
          <Plus /> Add server
        </Button>
      </form>

      {loading && servers.length === 0 ? (
        <ul className="space-y-2" aria-label="Loading MCP servers" aria-busy>
          {[0, 1].map((i) => (
            <li key={i} className="space-y-2 rounded-lg border border-company-border px-3 py-3">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </li>
          ))}
        </ul>
      ) : servers.length === 0 ? (
        <p className="text-small text-company-muted">
          No MCP servers configured for this department yet. Add one above to enable it.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="MCP servers">
          {servers.map((server) => {
            const mcpServerId = server.mcpServerId || server.id;
            const overrides = parseToolOverrides(server.toolOverrides);
            const draft = toolDraftByServer[mcpServerId] ?? "";
            return (
              <li key={server.id} className="rounded-lg border border-company-border px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0">
                    <span className="block truncate font-mono text-body text-company-text">{mcpServerId}</span>
                    <span className="block text-micro text-company-muted">{server.enabled ? "Enabled" : "Disabled"}</span>
                  </p>
                  <Switch
                    checked={server.enabled}
                    onCheckedChange={(v) => void toggle(mcpServerId, v)}
                    disabled={busyKey !== null}
                    aria-label={`Enable ${mcpServerId} for this department`}
                  />
                </div>

                <div className="mt-3 border-t border-line/60 pt-2.5">
                  <p className="eyebrow text-company-muted">Tool overrides</p>
                  {overrides.length === 0 ? (
                    <p className="mt-1.5 text-small text-company-muted">No tool overrides.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1">
                      {overrides.map((tool) => (
                        <li key={tool.name} className="flex items-center gap-2 text-body">
                          <Checkbox
                            checked={tool.enabled}
                            onCheckedChange={(v) => void setOverride(mcpServerId, tool.name, v)}
                            disabled={busyKey !== null}
                            aria-label={`Enable tool ${tool.name} on ${mcpServerId}`}
                          />
                          <span className="min-w-0 flex-1 truncate font-mono text-small">{tool.name}</span>
                          <span className="text-micro text-company-muted">{tool.enabled ? "enabled" : "disabled"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                    <Input
                      value={draft}
                      onChange={(e) =>
                        setToolDraftByServer((m) => ({ ...m, [mcpServerId]: e.target.value }))
                      }
                      placeholder="Tool name"
                      aria-label={`Tool name to override on ${mcpServerId}`}
                      className="h-8 flex-1 font-mono text-small"
                    />
                    <div className="flex shrink-0 gap-1.5">
                      <Button size="sm" variant="secondary" disabled={!draft.trim() || busyKey !== null} onClick={() => void applyDraftTool(mcpServerId, true)}>
                        Enable tool
                      </Button>
                      <Button size="sm" variant="ghost" disabled={!draft.trim() || busyKey !== null} onClick={() => void applyDraftTool(mcpServerId, false)}>
                        Disable tool
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </CompanySection>
  );
}

const EMPTY_SERVERS: never[] = [];
