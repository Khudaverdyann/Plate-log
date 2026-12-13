// Steps connector for Plate Log.
// - The iPhone Shortcut POSTs today's step count to /ingest/<INGEST_SECRET>.
// - Claude (and the Plate Log page through it) reads them over MCP at /mcp/<MCP_SECRET>.
// Both secrets are Worker secrets, never in this file. Steps live in the STEPS KV namespace.

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Constant-time compare so the secret can't be guessed by timing.
function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !b) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function readAll(env) {
  const raw = await env.STEPS.get("days");
  return raw ? JSON.parse(raw) : {};
}

// Accepts {date, steps} or {days: {"YYYY-MM-DD": steps, ...}}. Keeps the last 400 days.
async function ingest(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "Send JSON" }, 400); }
  const incoming = {};
  if (body && body.days && typeof body.days === "object") Object.assign(incoming, body.days);
  if (body && body.date != null) incoming[String(body.date).trim()] = body.steps;
  const days = await readAll(env), now = new Date().toISOString();
  let saved = 0;
  for (const [date, v] of Object.entries(incoming)) {
    const steps = Math.round(parseFloat(String(v).replace(/[^\d.]/g, "")));
    if (!DATE_RX.test(date) || !isFinite(steps) || steps < 0 || steps > 200000) continue;
    days[date] = { steps, updatedAt: now };
    saved++;
  }
  if (!saved) return json({ ok: false, error: "Nothing valid. Send {\"date\":\"YYYY-MM-DD\",\"steps\":1234}" }, 400);
  const keep = Object.keys(days).sort().slice(-400);
  const trimmed = {}; keep.forEach(k => trimmed[k] = days[k]);
  await env.STEPS.put("days", JSON.stringify(trimmed));
  return json({ ok: true, saved });
}

const TOOL = {
  name: "get_steps",
  title: "Get daily steps",
  description: "Daily step counts from the user's iPhone (Apple Health), synced by an iOS Shortcut. Returns one row per day that has a count, newest first. Today's count is as of the last sync (updatedAt).",
  inputSchema: {
    type: "object",
    properties: {
      days: { type: "number", description: "How many days back from today to return (default 30, max 400)." },
      start: { type: "string", description: "First day YYYY-MM-DD (overrides days)." },
      end: { type: "string", description: "Last day YYYY-MM-DD (default: newest)." }
    }
  },
  outputSchema: {
    type: "object",
    properties: {
      days: { type: "array", items: { type: "object", properties: { date: { type: "string" }, steps: { type: "number" }, updatedAt: { type: "string" } }, required: ["date", "steps"] } },
      lastSync: { type: ["string", "null"] }
    },
    required: ["days"]
  },
  annotations: { readOnlyHint: true }
};

async function getSteps(args, env) {
  const all = await readAll(env);
  let keys = Object.keys(all).sort().reverse();
  const end = DATE_RX.test(args && args.end || "") ? args.end : null;
  if (end) keys = keys.filter(k => k <= end);
  if (DATE_RX.test(args && args.start || "")) keys = keys.filter(k => k >= args.start);
  else {
    const n = Math.max(1, Math.min(400, Math.round(Number(args && args.days) || 30)));
    const from = new Date(Date.now() - (n + 1) * 864e5).toISOString().slice(0, 10);
    keys = keys.filter(k => k >= from);
  }
  const days = keys.map(k => ({ date: k, steps: all[k].steps, updatedAt: all[k].updatedAt }));
  const lastSync = Object.values(all).map(v => v.updatedAt).sort().pop() || null;
  return { days, lastSync };
}

async function mcp(request, env) {
  if (request.method === "GET") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
  if (request.method === "DELETE") return new Response(null, { status: 204 });
  let msg;
  try { msg = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const batch = Array.isArray(msg), list = batch ? msg : [msg], out = [];
  for (const m of list) {
    if (!m || m.id === undefined || m.id === null) continue; // notifications get no reply
    const reply = r => out.push({ jsonrpc: "2.0", id: m.id, ...r });
    try {
      if (m.method === "initialize") {
        reply({ result: {
          protocolVersion: (m.params && m.params.protocolVersion) || "2025-06-18",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "plate-log-steps", title: "Steps (iPhone)", version: "1.0.0" },
          instructions: "Daily step counts from the user's iPhone. Use get_steps."
        } });
      } else if (m.method === "ping") reply({ result: {} });
      else if (m.method === "tools/list") reply({ result: { tools: [TOOL] } });
      else if (m.method === "tools/call") {
        const name = m.params && m.params.name;
        if (name !== TOOL.name) { reply({ error: { code: -32602, message: "Unknown tool: " + name } }); continue; }
        const data = await getSteps((m.params && m.params.arguments) || {}, env);
        reply({ result: { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError: false } });
      } else if (m.method === "resources/list") reply({ result: { resources: [] } });
      else if (m.method === "prompts/list") reply({ result: { prompts: [] } });
      else reply({ error: { code: -32601, message: "Method not found: " + m.method } });
    } catch (e) {
      reply({ error: { code: -32603, message: "Internal error" } });
    }
  }
  if (!out.length) return new Response(null, { status: 202 });
  return json(batch ? out : out[0]);
}

export default {
  async fetch(request, env) {
    const parts = new URL(request.url).pathname.split("/").filter(Boolean);
    if (parts[0] === "ingest" && request.method === "POST" && same(parts[1], env.INGEST_SECRET)) return ingest(request, env);
    if (parts[0] === "mcp" && same(parts[1], env.MCP_SECRET)) return mcp(request, env);
    return new Response("Not found", { status: 404 });
  }
};
