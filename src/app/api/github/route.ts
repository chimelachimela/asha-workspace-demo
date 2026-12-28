import { NextRequest, NextResponse } from "next/server";
import { readSessionCookieValue, verifySessionToken } from "@/lib/auth";
import { getRuntimeEnv } from "@/lib/cf-env";
import {
  getDecryptedConnectorConfig,
  getUserOrgs,
  verifyOrgMembership,
} from "@/lib/d1-store";
import { DEMO_GITHUB_REPOS, type GitHubFeedItem } from "@/lib/demo-seed";
import { getDemoServerState } from "@/lib/demo-server-store";
import { createId } from "@/lib/utils";

export type { GitHubFeedItem };

interface GitHubIssueApiRow {
  id: number;
  number: number;
  title: string;
  state: "open" | "closed";
  html_url: string;
  created_at: string;
  updated_at: string;
  draft?: boolean;
  user?: { login?: string };
  pull_request?: { merged_at?: string | null };
}

export async function GET(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  if (session && !session.isDemo) {
    const { db, encryptionKey } = await getRuntimeEnv();
    if (!db) {
      return NextResponse.json({ configured: false, repos: [], items: [], errors: ["Database unavailable."] });
    }

    let orgId = req.nextUrl.searchParams.get("orgId")?.trim() || "";
    if (orgId) {
      const allowed = await verifyOrgMembership(db, session.userId, orgId);
      if (!allowed) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else {
      const orgs = await getUserOrgs(db, session.userId);
      orgId = orgs[0]?.workspace.id || "";
    }

    if (!orgId) {
      return NextResponse.json({ configured: false, repos: [], items: [], errors: [] });
    }

    const gh = await getDecryptedConnectorConfig(db, orgId, "github", encryptionKey);
    const repos = (gh.publicConfig.repos || "")
      .split(",")
      .map((r) => r.trim())
      .filter((r) => /^[^/\s]+\/[^/\s]+$/.test(r));

    if (gh.status !== "connected" || repos.length === 0) {
      return NextResponse.json({ configured: false, repos: [], items: [], errors: [] });
    }

    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Backdesk/1.0",
    };
    if (gh.secrets.token) {
      headers.Authorization = `Bearer ${gh.secrets.token}`;
    }

    const items: GitHubFeedItem[] = [];
    const errors: string[] = [];

    await Promise.all(
      repos.slice(0, 6).map(async (repo) => {
        try {
          const res = await fetch(
            `https://api.github.com/repos/${repo}/issues?state=all&per_page=25`,
            { headers, cache: "no-store" }
          );
          if (!res.ok) {
            errors.push(`${repo}: HTTP ${res.status}`);
            return;
          }
          const rows = (await res.json()) as GitHubIssueApiRow[];
          for (const row of rows) {
            const isPr = Boolean(row.pull_request);
            let state: GitHubFeedItem["state"] = row.state;
            if (isPr && row.pull_request?.merged_at) state = "merged";
            else if (isPr && row.draft && row.state === "open") state = "draft";

            items.push({
              id: `${repo}#${row.number}`,
              repo,
              number: row.number,
              title: row.title,
              type: isPr ? "pr" : "issue",
              state,
              author: row.user?.login || "unknown",
              url: row.html_url,
              createdAt: row.created_at,
              updatedAt: row.updated_at,
            });
          }
        } catch {
          errors.push(`${repo}: network error`);
        }
      })
    );

    items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return NextResponse.json({ configured: true, repos, items, errors });
  }

  const state = getDemoServerState();
  const items = [...state.githubItems].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  return NextResponse.json({
    configured: true,
    repos: DEMO_GITHUB_REPOS,
    items,
    errors: [],
  });
}

export async function POST(req: NextRequest) {
  const session = await verifySessionToken(readSessionCookieValue(req.cookies));
  const body = (await req.json()) as {
    orgId?: string;
    repo?: string;
    title?: string;
    body?: string;
  };
  const repo = String(body.repo || "").trim();
  const title = String(body.title || "").trim();

  if (session && !session.isDemo) {
    const { db, encryptionKey } = await getRuntimeEnv();
    if (!db || !body.orgId || !title || !repo) {
      return NextResponse.json({ error: "orgId, repo, and title are required." }, { status: 400 });
    }
    const allowed = await verifyOrgMembership(db, session.userId, body.orgId);
    if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const gh = await getDecryptedConnectorConfig(db, body.orgId, "github", encryptionKey);
    if (!gh.secrets.token) {
      return NextResponse.json(
        { error: "Connect a GitHub token with repo scope in Connections to create live issues." },
        { status: 400 }
      );
    }

    const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${gh.secrets.token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "Backdesk/1.0",
      },
      body: JSON.stringify({ title, body: body.body || "" }),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: `GitHub issue creation failed (HTTP ${res.status}).` },
        { status: res.status }
      );
    }
    const created = (await res.json()) as GitHubIssueApiRow;
    return NextResponse.json(
      {
        issue: {
          id: `${repo}#${created.number}`,
          repo,
          number: created.number,
          title: created.title,
          type: "issue" as const,
          state: "open" as const,
          author: created.user?.login || "you",
          url: created.html_url,
          createdAt: created.created_at,
          updatedAt: created.updated_at,
        },
      },
      { status: 201 }
    );
  }

  const state = getDemoServerState();
  if (!DEMO_GITHUB_REPOS.includes(repo)) {
    return NextResponse.json({ error: "Invalid repository selected." }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json({ error: "Issue title is required." }, { status: 400 });
  }

  const nextNumber =
    state.githubItems
      .filter((i) => i.repo === repo)
      .reduce((max, i) => Math.max(max, i.number), 100) + 1;
  const now = new Date().toISOString();

  const issue: GitHubFeedItem = {
    id: createId("gh_issue"),
    repo,
    number: nextNumber,
    title,
    type: "issue",
    state: "open",
    author: "adaeze-o",
    url: `https://github.com/${repo}/issues/${nextNumber}`,
    createdAt: now,
    updatedAt: now,
  };
  state.githubItems = [issue, ...state.githubItems];

  return NextResponse.json({ issue }, { status: 201 });
}
