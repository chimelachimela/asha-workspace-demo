import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { getDemoServerState, getServerTeam } from "@/lib/demo-server-store";
import { AGILE_DEPARTMENTS, type Department, type TeamMember, type UserRole } from "@/lib/types";
import { createId, isFullAccessRole } from "@/lib/utils";

const VALID_DEPARTMENTS = new Set<string>(AGILE_DEPARTMENTS);
const VALID_ROLES = new Set<UserRole>(["founder", "admin", "ops_lead", "member"]);

function sanitizeSecondary(raw: unknown, primary: Department): Department[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<Department>();
  for (const item of raw) {
    const val = String(item || "").trim();
    if (VALID_DEPARTMENTS.has(val) && val !== primary) {
      seen.add(val as Department);
    }
  }
  return Array.from(seen);
}

export async function GET() {
  return NextResponse.json({ members: getServerTeam() });
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || (!isFullAccessRole(session.role) && session.role !== "ops_lead")) {
    return NextResponse.json(
      { error: "Only Founders, Admins, or Ops Leads can invite teammates." },
      { status: 403 }
    );
  }

  const state = getDemoServerState();
  const body = (await req.json()) as {
    fullName?: string;
    email?: string;
    title?: string;
    department?: string;
    secondaryDepartments?: string[];
    role?: string;
  };

  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  if (!fullName || !email) {
    return NextResponse.json({ error: "Name and email are required." }, { status: 400 });
  }

  const rawDept = String(body.department || "Product");
  const department: Department = VALID_DEPARTMENTS.has(rawDept)
    ? (rawDept as Department)
    : "Product";
  const secondaryDepartments = sanitizeSecondary(body.secondaryDepartments, department);
  const rawRole = String(body.role || "member") as UserRole;
  const role: UserRole = VALID_ROLES.has(rawRole) ? rawRole : "member";

  const member: TeamMember = {
    id: createId("mem"),
    fullName,
    email,
    title: String(body.title || "Team Member").trim(),
    department,
    secondaryDepartments,
    role,
    status: "invited",
    hasPassword: false,
    openTasksCount: 0,
    createdAt: new Date().toISOString(),
  };
  state.teamMembers = [...state.teamMembers, member];
  return NextResponse.json({ member }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || !isFullAccessRole(session.role)) {
    return NextResponse.json(
      { error: "Only a Founder or Admin can edit team members." },
      { status: 403 }
    );
  }

  const state = getDemoServerState();
  const body = (await req.json()) as {
    id?: string;
    fullName?: string;
    email?: string;
    department?: string;
    secondaryDepartments?: string[];
    role?: string;
    title?: string;
    status?: string;
  };
  if (!body.id) {
    return NextResponse.json({ error: "Member id is required." }, { status: 400 });
  }

  state.teamMembers = state.teamMembers.map((m) => {
    if (m.id !== body.id) return m;
    const department =
      body.department && VALID_DEPARTMENTS.has(body.department)
        ? (body.department as Department)
        : m.department;
    const rawSecondary =
      body.secondaryDepartments !== undefined
        ? body.secondaryDepartments
        : m.secondaryDepartments;
    return {
      ...m,
      fullName:
        typeof body.fullName === "string" && body.fullName.trim()
          ? body.fullName.trim()
          : m.fullName,
      email:
        typeof body.email === "string" && body.email.trim().includes("@")
          ? body.email.trim().toLowerCase()
          : m.email,
      title:
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : m.title,
      department,
      secondaryDepartments: sanitizeSecondary(rawSecondary, department),
      role:
        body.role && VALID_ROLES.has(body.role as UserRole)
          ? (body.role as UserRole)
          : m.role,
      status:
        body.status && ["active", "invited", "inactive"].includes(body.status)
          ? (body.status as TeamMember["status"])
          : m.status,
    };
  });

  return NextResponse.json({ ok: true });
}
