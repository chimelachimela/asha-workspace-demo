import { NextRequest, NextResponse } from "next/server";

function buildDeterministicDraft(params: {
  title: string;
  authorName: string;
  authorRole: string;
  periodLabel: string;
  keyPoints: string;
}): string {
  const bullets = params.keyPoints
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter(Boolean);

  const blockers = bullets.filter((b) =>
    /block|issue|bug|delay|slow|wait|risk|problem/i.test(b)
  );
  const nextSteps = bullets.filter((b) =>
    /next|plan|will|upcoming|launch|follow/i.test(b)
  );
  const wins = bullets.filter((b) => !blockers.includes(b) && !nextSteps.includes(b));

  const accomplishmentsList = (wins.length > 0 ? wins : bullets)
    .map((item) => `- ${item.charAt(0).toUpperCase()}${item.slice(1)}`)
    .join("\n");

  const blockersSection =
    blockers.length > 0
      ? blockers
          .map((item) => `- ${item.charAt(0).toUpperCase()}${item.slice(1)}`)
          .join("\n")
      : "- No critical blockers reported during this cycle.";

  const nextStepsSection =
    nextSteps.length > 0
      ? nextSteps
          .map((item) => `- ${item.charAt(0).toUpperCase()}${item.slice(1)}`)
          .join("\n")
      : "- Continue execution on assigned milestones and review pending support escalations.\n- Prepare metrics update for next leadership check-in.";

  return `## ${params.title}
**Author:** ${params.authorName} · ${params.authorRole}  
**Period:** ${params.periodLabel}

### Executive Summary
During ${params.periodLabel}, ${params.authorName} completed ${Math.max(wins.length, bullets.length)} tracked workstream item(s) aligned with Asha Studio's product and operational priorities. Progress remains on record for team visibility and handoff.

### Key Accomplishments
${accomplishmentsList || "- Completed scheduled operational deliverables."}

### Blockers & Risks
${blockersSection}

### Next Period Priorities
${nextStepsSection}`;
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    title?: string;
    authorName?: string;
    authorRole?: string;
    periodLabel?: string;
    keyPoints?: string;
  };

  const keyPoints = String(body.keyPoints || "").trim();
  if (!keyPoints) {
    return NextResponse.json(
      { error: "Please provide a few key points first" },
      { status: 400 }
    );
  }

  const draft = buildDeterministicDraft({
    title: String(body.title || "Weekly Work Report").trim(),
    authorName: String(body.authorName || "Adaeze Okafor").trim(),
    authorRole: String(body.authorRole || "founder").trim(),
    periodLabel: String(body.periodLabel || "This Week").trim(),
    keyPoints,
  });

  return NextResponse.json({ contentMarkdown: draft, provider: "demo-assistant" });
}
