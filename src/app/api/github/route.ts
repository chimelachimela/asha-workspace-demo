import { NextRequest, NextResponse } from "next/server";
import { DEMO_GITHUB_REPOS, type GitHubFeedItem } from "@/lib/demo-seed";
import { getDemoServerState } from "@/lib/demo-server-store";
import { createId } from "@/lib/utils";

export type { GitHubFeedItem };

export async function GET() {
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
  const state = getDemoServerState();
  const body = (await req.json()) as {
    repo?: string;
    title?: string;
    body?: string;
  };
  const repo = String(body.repo || "").trim();
  const title = String(body.title || "").trim();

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
