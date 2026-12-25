import { NextRequest, NextResponse } from "next/server";
import { getDemoServerState } from "@/lib/demo-server-store";
import {
  AGILE_DEPARTMENTS,
  type Department,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type TeamMember,
  type UserRole,
} from "@/lib/types";
import { createId } from "@/lib/utils";

const VALID_DEPARTMENTS = new Set<string>(AGILE_DEPARTMENTS);

export async function GET() {
  const state = getDemoServerState();
  return NextResponse.json({
    tasks: state.tasks,
    teamMembers: state.teamMembers,
  });
}

export async function POST(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Record<string, unknown>;

  if (body.type === "invite") {
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    if (!fullName || !email) {
      return NextResponse.json({ error: "Name and email are required" }, { status: 400 });
    }
    const rawDept = String(body.department || "Product");
    const department = (VALID_DEPARTMENTS.has(rawDept) ? rawDept : "Product") as Department;
    const member: TeamMember = {
      id: createId("mem"),
      fullName,
      email,
      title: String(body.title || "Team Member"),
      department,
      secondaryDepartments: [],
      role: String(body.role || "member") as UserRole,
      status: "invited",
      hasPassword: false,
      createdAt: new Date().toISOString(),
    };
    state.teamMembers = [...state.teamMembers, member];
    return NextResponse.json({ member }, { status: 201 });
  }

  const title = String(body.title || "").trim();
  if (!title) {
    return NextResponse.json({ error: "Task title is required" }, { status: 400 });
  }
  const rawDept = String(body.department || "Product");
  const department = (VALID_DEPARTMENTS.has(rawDept) ? rawDept : "Product") as Department;
  const status = String(body.status || "todo") as TaskStatus;
  const rawProgress = Number(body.progress ?? (status === "done" ? 100 : 0));

  const task: TaskItem = {
    id: createId("task"),
    title,
    description: String(body.description || ""),
    status,
    priority: String(body.priority || "medium") as TaskPriority,
    assigneeName: String(body.assigneeName || "Unassigned") || "Unassigned",
    assigneeEmail: String(body.assigneeEmail || ""),
    dueDate: body.dueDate ? String(body.dueDate) : "",
    moduleTag: String(body.moduleTag || "General"),
    sprint: body.sprint ? String(body.sprint).trim() : "",
    department,
    progress: status === "done" ? 100 : Math.min(100, Math.max(0, Math.round(rawProgress))),
    blockedByTaskId: body.blockedByTaskId ? String(body.blockedByTaskId) : null,
    figmaUrl: body.figmaUrl ? String(body.figmaUrl).trim() : undefined,
    githubUrl: body.githubUrl ? String(body.githubUrl).trim() : undefined,
    createdAt: new Date().toISOString(),
  };
  state.tasks = [task, ...state.tasks];
  return NextResponse.json({ task }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const state = getDemoServerState();
  const body = (await req.json()) as Partial<TaskItem> & { id?: string };
  if (!body.id) {
    return NextResponse.json({ error: "Task id is required" }, { status: 400 });
  }

  state.tasks = state.tasks.map((t) => {
    if (t.id !== body.id) return t;
    const status = body.status ?? t.status;
    const progress =
      status === "done"
        ? 100
        : typeof body.progress === "number" && Number.isFinite(body.progress)
          ? Math.min(100, Math.max(0, Math.round(body.progress)))
          : t.progress;
    return {
      ...t,
      ...body,
      status,
      progress,
      department:
        body.department && VALID_DEPARTMENTS.has(body.department)
          ? (body.department as Department)
          : t.department,
    };
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const state = getDemoServerState();
  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Task id is required" }, { status: 400 });
  }
  state.tasks = state.tasks
    .filter((t) => t.id !== id)
    .map((t) => (t.blockedByTaskId === id ? { ...t, blockedByTaskId: null } : t));
  return NextResponse.json({ ok: true });
}
