import { NextRequest, NextResponse } from "next/server";
import { generateConnectKitMarkdown } from "@/lib/agent-setup-kit";
import { getD1 } from "@/lib/cf-env";
import {
  applyD1Ingest,
  checkAndRecordD1McpRead,
  createD1Task,
  MAX_DAILY_INGEST_PER_ORG,
  MAX_DAILY_MCP_READS_PER_ORG,
} from "@/lib/d1-store";
import { deriveOverviewData } from "@/lib/demo-seed";
import {
  ingestServerEvent,
  ingestServerMetrics,
  ingestServerPayment,
  ingestServerTicket,
} from "@/lib/demo-server-store";
import { authenticateIngestRequest } from "@/lib/ingest-auth";
import {
  AGILE_DEPARTMENTS,
  type CustomKpiMetric,
  type Department,
  type SupportTicket,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
  type TechStackPreset,
  type TicketStatus,
} from "@/lib/types";
import { createId } from "@/lib/utils";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, x-workspace-key, x-workspace-org, mcp-session-id",
};

const VALID_STACKS = new Set<TechStackPreset>([
  "nextjs",
  "react-vite",
  "node-express",
  "python-fastapi",
  "generic",
]);

interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const MCP_TOOLS: McpToolDef[] = [
  {
    name: "backdesk_get_overview",
    description:
      "Get live product KPIs, open task count, open ticket count, revenue totals, and top pages for this workspace.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_list_tasks",
    description: "List workspace tasks with optional status or department filters.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["todo", "in_progress", "review", "done"],
        },
        department: {
          type: "string",
          description: "Filter by department name (including custom org departments)",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_create_task",
    description: "Create a new task in the workspace.",
    inputSchema: {
      type: "object",
      required: ["title"],
      properties: {
        title: { type: "string", description: "Short, actionable task title" },
        description: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        department: {
          type: "string",
          description: "Department name (defaults to org's matching department or Product)",
        },
        status: { type: "string", enum: ["todo", "in_progress", "review", "done"] },
        dueDate: { type: "string", description: "ISO date YYYY-MM-DD" },
        assigneeName: { type: "string" },
        figmaUrl: { type: "string" },
        githubUrl: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_list_tickets",
    description: "List customer support tickets with optional status filter.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["open", "in_progress", "resolved"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_push_event",
    description: "Record a page or feature analytics event inside this workspace.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Route path, e.g. /editor" },
        feature: { type: "string", description: "Human-readable feature name" },
        durationSeconds: { type: "number", description: "Session time in seconds" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_create_ticket",
    description: "Create a customer support ticket in the workspace Support inbox.",
    inputSchema: {
      type: "object",
      required: ["customerName", "customerEmail", "subject", "message"],
      properties: {
        customerName: { type: "string" },
        customerEmail: { type: "string" },
        subject: { type: "string" },
        message: { type: "string" },
        priority: { type: "string", enum: ["low", "medium", "high", "urgent"] },
        channel: { type: "string", enum: ["in_app", "email", "whatsapp", "api"] },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_log_payment",
    description: "Record a payment/revenue transaction in the workspace Finance ledger.",
    inputSchema: {
      type: "object",
      required: ["amount", "customerName", "customerEmail"],
      properties: {
        amount: { type: "number", description: "Positive amount" },
        currency: { type: "string", description: "e.g. USD, NGN, GBP, EUR" },
        customerName: { type: "string" },
        customerEmail: { type: "string" },
        channel: { type: "string", description: "e.g. stripe, paystack, transfer" },
        reference: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_upsert_metrics",
    description:
      "Create or update Overview KPIs for this product. Inspect the product's frontend, backend, database schema, and APIs to infer the 2–4 domain-specific KPIs that matter most (e.g. Active Orders, Lessons Completed, API Requests, Bookings), and push them alongside universal totalUsers and activeUsers counts.",
    inputSchema: {
      type: "object",
      properties: {
        totalUsers: { type: "number", description: "Total user/account count" },
        activeUsers: { type: "number", description: "Active user/account count (e.g. 30d)" },
        customMetrics: {
          type: "array",
          description: "Domain-specific KPI cards to create or update on Overview",
          items: {
            type: "object",
            required: ["label", "value"],
            properties: {
              id: { type: "string", description: "Optional stable ID slug" },
              label: { type: "string", description: "Short KPI title, e.g. Orders (30d)" },
              value: {
                oneOf: [{ type: "string" }, { type: "number" }],
                description: "Display value, e.g. 1,284 or 99.9%",
              },
              sub: { type: "string", description: "Short subtitle, e.g. +18% vs last month" },
              detail: { type: "string", description: "Context note explaining the metric" },
              pct: { type: "number", description: "Optional 0-100 progress bar percentage" },
            },
            additionalProperties: false,
          },
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "backdesk_get_connect_kit",
    description: "Fetch the tailored WORKSPACE_CONNECT.md setup instructions for connecting a codebase.",
    inputSchema: {
      type: "object",
      properties: {
        stack: {
          type: "string",
          enum: ["nextjs", "react-vite", "node-express", "python-fastapi", "generic"],
        },
      },
      additionalProperties: false,
    },
  },
];

function jsonRpcResult(id: unknown, result: unknown, status = 200) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, result },
    { status, headers: CORS_HEADERS }
  );
}

function jsonRpcError(id: unknown, code: number, message: string, status = 400) {
  return NextResponse.json(
    { jsonrpc: "2.0", id: id ?? null, error: { code, message } },
    { status, headers: CORS_HEADERS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

const MCP_READ_TOOLS = new Set([
  "backdesk_get_overview",
  "backdesk_list_tasks",
  "backdesk_list_tickets",
  "backdesk_get_connect_kit",
]);

const globalForMcpLimits = globalThis as typeof globalThis & {
  __backdeskMcpReadCounts?: Map<string, { day: string; count: number }>;
};

function checkDemoMcpReadLimit(orgSlug: string): boolean {
  if (!globalForMcpLimits.__backdeskMcpReadCounts) {
    globalForMcpLimits.__backdeskMcpReadCounts = new Map();
  }
  const day = new Date().toISOString().slice(0, 10);
  const map = globalForMcpLimits.__backdeskMcpReadCounts;
  const entry = map.get(orgSlug);
  if (!entry || entry.day !== day) {
    map.set(orgSlug, { day, count: 1 });
    return true;
  }
  if (entry.count >= MAX_DAILY_MCP_READS_PER_ORG) {
    return false;
  }
  entry.count += 1;
  return true;
}

export async function GET() {
  return NextResponse.json(
    {
      name: "backdesk",
      version: "1.0.0",
      protocol: "mcp",
      transport: "streamable-http",
      endpoint: "/api/mcp",
      auth: "Authorization: Bearer <wk_...>",
      limits: {
        dailyIngestWrites: MAX_DAILY_INGEST_PER_ORG,
        dailyMcpReads: MAX_DAILY_MCP_READS_PER_ORG,
      },
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    },
    { status: 200, headers: { ...CORS_HEADERS, "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    jsonrpc?: string;
    id?: unknown;
    method?: string;
    params?: Record<string, unknown>;
  } | null;

  if (!body || typeof body.method !== "string") {
    return jsonRpcError(null, -32600, "Invalid JSON-RPC request.");
  }

  const auth = await authenticateIngestRequest(req);
  if (!auth.ok || !auth.org) {
    return jsonRpcError(
      body.id,
      -32001,
      auth.error || "Unauthorized. Pass Authorization: Bearer <wk_...> or x-workspace-key.",
      401
    );
  }

  const { method, id, params } = body;

  if (method === "notifications/initialized") {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: "2025-03-26",
      capabilities: {
        tools: { listChanged: false },
      },
      serverInfo: {
        name: "backdesk",
        version: "1.0.0",
      },
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  const org = auth.org;
  const isD1 = auth.source === "d1" && Boolean(auth.orgId);

  const enforceMcpReadCap = async (label: string): Promise<Response | null> => {
    if (isD1 && auth.orgId) {
      const db = await getD1();
      if (db) {
        const res = await checkAndRecordD1McpRead(db, auth.orgId, label);
        if ("rateLimited" in res) {
          return jsonRpcError(
            id,
            -32029,
            `Daily free-tier MCP read limit (${res.limit}/day) reached for this organization. Self-host Backdesk free on your own Cloudflare account for unlimited usage.`,
            429
          );
        }
        return null;
      }
    }
    if (!checkDemoMcpReadLimit(org.workspace.slug)) {
      return jsonRpcError(
        id,
        -32029,
        `Daily free-tier MCP read limit (${MAX_DAILY_MCP_READS_PER_ORG}/day) reached for this organization. Self-host Backdesk free on your own Cloudflare account for unlimited usage.`,
        429
      );
    }
    return null;
  };

  if (method === "tools/list") {
    const blocked = await enforceMcpReadCap("tools/list");
    if (blocked) return blocked;
    return jsonRpcResult(id, { tools: MCP_TOOLS });
  }

  if (method !== "tools/call") {
    return jsonRpcError(id, -32601, `Method not found: ${method}`, 404);
  }

  const toolName = String(params?.name || "");
  const args = (params?.arguments && typeof params.arguments === "object"
    ? params.arguments
    : {}) as Record<string, unknown>;

  if (MCP_READ_TOOLS.has(toolName)) {
    const blocked = await enforceMcpReadCap(toolName);
    if (blocked) return blocked;
  }

  try {
    switch (toolName) {
      case "backdesk_get_overview": {
        const overview = deriveOverviewData(org);
        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  workspace: {
                    name: org.workspace.name,
                    slug: org.workspace.slug,
                    currency: org.workspace.currency,
                    departments:
                      Array.isArray(org.workspace.departments) && org.workspace.departments.length > 0
                        ? org.workspace.departments
                        : AGILE_DEPARTMENTS,
                  },
                  kpis: overview.kpis,
                  customMetrics: overview.customMetrics,
                  topPages: overview.appAnalytics.appPages.slice(0, 8),
                },
                null,
                2
              ),
            },
          ],
        });
      }

      case "backdesk_list_tasks": {
        const statusFilter = typeof args.status === "string" ? args.status : "";
        const deptFilter = typeof args.department === "string" ? args.department : "";
        const tasks = org.tasks.filter((t) => {
          if (statusFilter && t.status !== statusFilter) return false;
          if (deptFilter && t.department !== deptFilter) return false;
          return true;
        });
        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({ count: tasks.length, tasks: tasks.slice(0, 50) }, null, 2),
            },
          ],
        });
      }

      case "backdesk_create_task": {
        const title = String(args.title || "").trim();
        if (!title) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: "text", text: "Argument 'title' is required." }],
          });
        }
        const orgDepartments =
          Array.isArray(org.workspace.departments) && org.workspace.departments.length > 0
            ? org.workspace.departments
            : AGILE_DEPARTMENTS;
        const rawDept = String(args.department || "").trim();
        const matchedDept = rawDept
          ? orgDepartments.find((d) => d.toLowerCase() === rawDept.toLowerCase())
          : undefined;
        const department: Department =
          matchedDept || orgDepartments.find((d) => d === "Product") || orgDepartments[0] || "Product";
        const taskInput = {
          title,
          description: typeof args.description === "string" ? args.description : "",
          priority: (typeof args.priority === "string" ? args.priority : "medium") as TaskPriority,
          department,
          status: (typeof args.status === "string" ? args.status : "todo") as TaskStatus,
          dueDate: typeof args.dueDate === "string" ? args.dueDate : "",
          assigneeName: typeof args.assigneeName === "string" ? args.assigneeName : "",
          figmaUrl: typeof args.figmaUrl === "string" ? args.figmaUrl : undefined,
          githubUrl: typeof args.githubUrl === "string" ? args.githubUrl : undefined,
        };

        let created: TaskItem | null = null;
        if (isD1 && auth.orgId) {
          const db = await getD1();
          if (db) {
            const taskResult = await createD1Task(db, auth.orgId, taskInput);
            if (taskResult && "rateLimited" in taskResult) {
              return jsonRpcResult(id, {
                isError: true,
                content: [
                  {
                    type: "text",
                    text: `Daily ingest/write cap (${taskResult.limit}/day) reached for this organization. Self-host Backdesk free on your own Cloudflare account for unlimited usage.`,
                  },
                ],
              });
            }
            created = taskResult;
          }
        }
        if (!created) {
          created = {
            id: createId("task"),
            ...taskInput,
            assigneeName: taskInput.assigneeName || "Unassigned",
            assigneeEmail: "",
            moduleTag: "MCP",
            sprint: "",
            progress: taskInput.status === "done" ? 100 : 0,
            blockedByTaskId: null,
            createdAt: new Date().toISOString(),
          };
          org.tasks = [created, ...org.tasks];
        }

        return jsonRpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ created, persisted: isD1 ? "d1" : "demo" }, null, 2) }],
        });
      }

      case "backdesk_list_tickets": {
        const statusFilter =
          typeof args.status === "string" ? (args.status as TicketStatus) : undefined;
        const tickets = org.tickets.filter((t) =>
          statusFilter ? t.status === statusFilter : true
        );
        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({ count: tickets.length, tickets: tickets.slice(0, 50) }, null, 2),
            },
          ],
        });
      }

      case "backdesk_push_event": {
        const path = String(args.path || "").trim();
        if (!path) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: "text", text: "Argument 'path' is required." }],
          });
        }
        const payload = {
          path,
          feature: typeof args.feature === "string" ? args.feature : undefined,
          durationSeconds: Number(args.durationSeconds || 0),
        };
        if (isD1 && auth.orgId) {
          const db = await getD1();
          if (db) {
            const res = await applyD1Ingest(db, auth.orgId, "events", payload);
            if (res && "rateLimited" in res) {
              return jsonRpcResult(id, {
                isError: true,
                content: [{ type: "text", text: `Daily ingest cap (${res.limit}/day) reached.` }],
              });
            }
            return jsonRpcResult(id, {
              content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "d1", event: res?.data ?? payload }, null, 2) }],
            });
          }
        }
        const event = ingestServerEvent(org, payload);
        return jsonRpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "demo", event }, null, 2) }],
        });
      }

      case "backdesk_create_ticket": {
        const customerName = String(args.customerName || "").trim();
        const customerEmail = String(args.customerEmail || "").trim();
        const subject = String(args.subject || "").trim();
        const message = String(args.message || "").trim();
        if (!customerName || !customerEmail || !subject || !message) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: "text", text: "customerName, customerEmail, subject, and message are required." }],
          });
        }
        const payload = {
          customerName,
          customerEmail,
          subject,
          message,
          priority: (typeof args.priority === "string" ? args.priority : "medium") as TaskPriority,
          channel: (typeof args.channel === "string" ? args.channel : "api") as SupportTicket["channel"],
        };
        if (isD1 && auth.orgId) {
          const db = await getD1();
          if (db) {
            const res = await applyD1Ingest(db, auth.orgId, "tickets", payload);
            if (res && "rateLimited" in res) {
              return jsonRpcResult(id, {
                isError: true,
                content: [{ type: "text", text: `Daily ingest cap (${res.limit}/day) reached.` }],
              });
            }
            return jsonRpcResult(id, {
              content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "d1", ticket: res?.data ?? payload }, null, 2) }],
            });
          }
        }
        const ticket = ingestServerTicket(org, payload);
        return jsonRpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "demo", ticket }, null, 2) }],
        });
      }

      case "backdesk_log_payment": {
        const amount = Number(args.amount || 0);
        if (!Number.isFinite(amount) || amount <= 0) {
          return jsonRpcResult(id, {
            isError: true,
            content: [{ type: "text", text: "Argument 'amount' must be a positive number." }],
          });
        }
        const payload = {
          amount,
          currency: typeof args.currency === "string" ? args.currency : org.workspace.currency,
          customerName: String(args.customerName || "Customer").trim(),
          customerEmail: String(args.customerEmail || "billing@example.com").trim(),
          channel: typeof args.channel === "string" ? args.channel : "api",
          reference: typeof args.reference === "string" ? args.reference : undefined,
        };
        if (isD1 && auth.orgId) {
          const db = await getD1();
          if (db) {
            const res = await applyD1Ingest(db, auth.orgId, "payments", payload);
            if (res && "rateLimited" in res) {
              return jsonRpcResult(id, {
                isError: true,
                content: [{ type: "text", text: `Daily ingest cap (${res.limit}/day) reached.` }],
              });
            }
            return jsonRpcResult(id, {
              content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "d1", transaction: res?.data ?? payload }, null, 2) }],
            });
          }
        }
        const transaction = ingestServerPayment(org, payload);
        return jsonRpcResult(id, {
          content: [{ type: "text", text: JSON.stringify({ ok: true, persisted: "demo", transaction }, null, 2) }],
        });
      }

      case "backdesk_upsert_metrics": {
        const totalUsers =
          typeof args.totalUsers === "number" && Number.isFinite(args.totalUsers) && args.totalUsers >= 0
            ? Math.round(args.totalUsers)
            : undefined;
        const activeUsers =
          typeof args.activeUsers === "number" && Number.isFinite(args.activeUsers) && args.activeUsers >= 0
            ? Math.round(args.activeUsers)
            : undefined;
        const customMetrics: Array<Omit<Partial<CustomKpiMetric>, "value"> & { label: string; value: string | number }> = [];
        if (Array.isArray(args.customMetrics)) {
          for (const item of args.customMetrics) {
            if (!item || typeof item !== "object") continue;
            const rec = item as Record<string, unknown>;
            const label = typeof rec.label === "string" ? rec.label.trim() : "";
            const value =
              typeof rec.value === "number"
                ? Number.isFinite(rec.value)
                  ? rec.value
                  : null
                : typeof rec.value === "string"
                  ? rec.value.trim()
                  : null;
            if (!label || value === null || value === "") continue;
            customMetrics.push({
              id: typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : undefined,
              label,
              value,
              sub: typeof rec.sub === "string" && rec.sub.trim() ? rec.sub.trim() : undefined,
              detail: typeof rec.detail === "string" && rec.detail.trim() ? rec.detail.trim() : undefined,
              pct: typeof rec.pct === "number" && Number.isFinite(rec.pct) ? rec.pct : undefined,
              source: "mcp",
            });
          }
        }
        if (totalUsers === undefined && activeUsers === undefined && customMetrics.length === 0) {
          return jsonRpcResult(id, {
            isError: true,
            content: [
              {
                type: "text",
                text: "Provide at least one of totalUsers, activeUsers, or a non-empty customMetrics array.",
              },
            ],
          });
        }
        const payload = {
          ...(totalUsers !== undefined ? { totalUsers } : {}),
          ...(activeUsers !== undefined ? { activeUsers } : {}),
          ...(customMetrics.length > 0 ? { customMetrics } : {}),
        };
        if (isD1 && auth.orgId) {
          const db = await getD1();
          if (db) {
            const res = await applyD1Ingest(db, auth.orgId, "metrics", {
              ...payload,
              _source: "mcp",
            });
            if (res && "rateLimited" in res) {
              return jsonRpcResult(id, {
                isError: true,
                content: [{ type: "text", text: `Daily ingest cap (${res.limit}/day) reached.` }],
              });
            }
            return jsonRpcResult(id, {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({ ok: true, persisted: "d1", metrics: res?.data ?? payload }, null, 2),
                },
              ],
            });
          }
        }
        const metrics = ingestServerMetrics(org, { ...payload, source: "mcp" });
        return jsonRpcResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({ ok: true, persisted: "demo", metrics }, null, 2),
            },
          ],
        });
      }

      case "backdesk_get_connect_kit": {
        const rawStack = typeof args.stack === "string" ? (args.stack as TechStackPreset) : org.workspace.stack;
        const stack = VALID_STACKS.has(rawStack) ? rawStack : org.workspace.stack;
        const markdown = generateConnectKitMarkdown({
          orgName: org.workspace.name,
          orgSlug: org.workspace.slug,
          baseUrl: req.nextUrl.origin,
          stack,
          connectors: org.connectors,
        });
        return jsonRpcResult(id, {
          content: [{ type: "text", text: markdown }],
        });
      }

      default:
        return jsonRpcResult(id, {
          isError: true,
          content: [{ type: "text", text: `Unknown tool: ${toolName}` }],
        });
    }
  } catch {
    return jsonRpcResult(id, {
      isError: true,
      content: [{ type: "text", text: `Tool execution failed for ${toolName}.` }],
    });
  }
}
