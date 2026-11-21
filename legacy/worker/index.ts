import { Hono } from "hono";

type Env = { Bindings: { DB: D1Database } };
const app = new Hono<Env>();

const HORIZONS = ["year", "month", "week"];
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

app.get("/api/goals", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM goals ORDER BY start_date, id").all();
  return c.json(results);
});

app.post("/api/goals", async (c) => {
  const b = await c.req.json<any>();
  if (!b.title?.trim() || !HORIZONS.includes(b.horizon) || !isDate(b.start_date) || !isDate(b.end_date)) {
    return c.json({ error: "title, horizon, start_date, end_date required" }, 400);
  }
  const r = await c.env.DB.prepare(
    `INSERT INTO goals (parent_id, horizon, title, start_date, end_date, target, current, unit, est_hours)
     VALUES (?,?,?,?,?,?,?,?,?) RETURNING *`,
  )
    .bind(b.parent_id ?? null, b.horizon, b.title.trim(), b.start_date, b.end_date,
      Number(b.target) > 0 ? Number(b.target) : 1, Number(b.current) || 0, b.unit ?? "", Number(b.est_hours) || 0)
    .first();
  return c.json(r, 201);
});

app.patch("/api/goals/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const b = await c.req.json<any>();
  const allowed = ["title", "parent_id", "start_date", "end_date", "target", "current", "unit", "est_hours"];
  const keys = Object.keys(b).filter((k) => allowed.includes(k));
  if (!keys.length) return c.json({ error: "nothing to update" }, 400);
  const r = await c.env.DB.prepare(`UPDATE goals SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=? RETURNING *`)
    .bind(...keys.map((k) => b[k]), id)
    .first();
  return r ? c.json(r) : c.json({ error: "not found" }, 404);
});

app.delete("/api/goals/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM goals WHERE id=?").bind(Number(c.req.param("id"))).run();
  return c.json({ ok: true });
});

app.get("/api/settings", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  return c.json(Object.fromEntries(results.map((r) => [r.key, r.value])));
});

app.put("/api/settings/:key", async (c) => {
  const { value } = await c.req.json<{ value: string }>();
  await c.env.DB.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .bind(c.req.param("key"), String(value)).run();
  return c.json({ ok: true });
});

app.get("/api/reviews/:week", async (c) => {
  const r = await c.env.DB.prepare("SELECT * FROM reviews WHERE week_start=?").bind(c.req.param("week")).first();
  return c.json(r ?? null);
});

app.put("/api/reviews/:week", async (c) => {
  const b = await c.req.json<any>();
  await c.env.DB.prepare(
    `INSERT INTO reviews (week_start,wins,blockers,next_focus) VALUES (?,?,?,?)
     ON CONFLICT(week_start) DO UPDATE SET wins=excluded.wins, blockers=excluded.blockers, next_focus=excluded.next_focus`,
  ).bind(c.req.param("week"), b.wins ?? "", b.blockers ?? "", b.next_focus ?? "").run();
  return c.json({ ok: true });
});

export default app;
