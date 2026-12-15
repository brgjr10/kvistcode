import { ArrowDownToLine, Download, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { GithubGlyph } from "@/components/settings/GithubGlyph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDepartmentStore } from "@/store/departmentStore";
import { CompanyError, CompanySection, StatusPill, repoDescription, repoIdentifier, repoIsPrivate } from "./shared";

export function GitHubPanel({ departmentId, projectId }: { departmentId: string; projectId?: string }) {
  const browseGithubRepos = useDepartmentStore((s) => s.browseGithubRepos);
  const cloneGithubRepo = useDepartmentStore((s) => s.cloneGithubRepo);
  const importGithubIssue = useDepartmentStore((s) => s.importGithubIssue);
  const error = useDepartmentStore((s) => s.error);
  const loading = useDepartmentStore((s) => s.loading);

  const [org, setOrg] = useState("");
  const [repos, setRepos] = useState<Record<string, unknown>[] | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [issueByRepo, setIssueByRepo] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const resolvedProjectId = projectId ?? "";

  const doBrowse = async () => {
    if (browsing) return;
    setBrowsing(true);
    const result = await browseGithubRepos(org.trim() || null);
    setBrowsing(false);
    if (!result) {
      setRepos([]);
      toast.error("Couldn't browse repositories", {
        description: useDepartmentStore.getState().error ?? undefined,
      });
      return;
    }
    setRepos(result);
  };

  const browse = (e: FormEvent) => {
    e.preventDefault();
    void doBrowse();
  };

  const clone = async (repo: Record<string, unknown>) => {
    const repoId = repoIdentifier(repo);
    if (!repoId || busyKey) return;
    setBusyKey(`clone:${repoId}`);
    const result = await cloneGithubRepo(resolvedProjectId, repoId, departmentId);
    setBusyKey(null);
    if (!result) {
      toast.error(`Couldn't clone “${repoId}”`, {
        description: useDepartmentStore.getState().error ?? undefined,
      });
      return;
    }
    const path = typeof result.path === "string" ? result.path : repoId;
    toast.success(`Cloned “${repoId}”`, { description: path });
  };

  const importIssue = async (repo: Record<string, unknown>) => {
    const repoId = repoIdentifier(repo);
    if (!repoId || busyKey) return;
    const raw = (issueByRepo[repoId] ?? "").trim();
    const issueNumber = Number.parseInt(raw, 10);
    if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
      toast.error("Enter an issue number first");
      return;
    }
    setBusyKey(`import:${repoId}`);
    const result = await importGithubIssue(resolvedProjectId, repoId, issueNumber, departmentId, "medium");
    setBusyKey(null);
    if (!result) {
      toast.error(`Couldn't import issue #${issueNumber}`, {
        description: useDepartmentStore.getState().error ?? undefined,
      });
      return;
    }
    setIssueByRepo((m) => ({ ...m, [repoId]: "" }));
    toast.success(`Imported issue #${issueNumber} as a task`);
  };

  const busy = browsing || busyKey !== null;

  return (
    <CompanySection
      title="GitHub"
      subtitle="Browse repositories, clone one, or import an issue into this department"
      icon={<GithubGlyph className="h-4 w-4" />}
    >
      {error && (
        <div className="mb-3">
          <CompanyError error={error} onRetry={() => void doBrowse()} />
        </div>
      )}

      <form onSubmit={browse} className="flex flex-col gap-2 sm:flex-row sm:items-end" aria-label="Browse GitHub repositories">
        <div className="min-w-0 flex-1">
          <label className="sr-only" htmlFor="company-github-org">
            Organization (optional)
          </label>
          <Input
            id="company-github-org"
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            placeholder="Organization (optional)"
          />
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={browsing}>
          {browsing ? <Search className="animate-spin" /> : <Search />}
          {browsing ? "Browsing…" : "Browse repos"}
        </Button>
      </form>

      {repos === null ? (
        <p className="mt-3 text-small text-company-muted">No repositories loaded yet.</p>
      ) : repos.length === 0 ? (
        <p className="mt-3 text-small text-company-muted">No repositories found.</p>
      ) : (
        <ul className="mt-3 space-y-2" aria-label="GitHub repositories">
          {repos.map((repo, index) => {
            const repoId = repoIdentifier(repo);
            const description = repoDescription(repo);
            const issueNumber = repoId ? (issueByRepo[repoId] ?? "") : "";
            return (
              <li
                key={repoId || `repo-${index}`}
                className="rounded-lg border border-company-border px-3 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 truncate font-mono text-body text-company-text">
                        {repoId || "Repository"}
                      </span>
                      {repoIsPrivate(repo) && <StatusPill label="private" tone="muted" />}
                    </p>
                    {description && <p className="mt-0.5 truncate text-small text-company-muted">{description}</p>}
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!repoId || busy}
                    onClick={() => void clone(repo)}
                  >
                    <Download /> Clone
                  </Button>
                </div>
                <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                  <Input
                    type="number"
                    min={1}
                    value={issueNumber}
                    onChange={(e) =>
                      repoId && setIssueByRepo((m) => ({ ...m, [repoId]: e.target.value }))
                    }
                    placeholder="Issue #"
                    aria-label={`Issue number to import from ${repoId || "repository"}`}
                    className="h-8 sm:w-36"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!repoId || !issueNumber.trim() || busy}
                    onClick={() => void importIssue(repo)}
                  >
                    <ArrowDownToLine /> Import issue #{issueNumber.trim() || "N"}
                  </Button>
                  <span className="text-micro text-company-muted">Imports as a medium-priority task in this department.</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {loading && repos !== null && (
        <p className="mt-2 text-micro text-company-muted" role="status">
          Working…
        </p>
      )}
    </CompanySection>
  );
}
