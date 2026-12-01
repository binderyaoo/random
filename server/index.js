import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const allowedClientOrigins = new Set(
  (process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(currentDir, "..");
const categories = {
  income: ["Цалин", "Нэмэлт орлого", "Бэлэг", "Бусад"],
  expense: ["Хоол хүнс", "Тээвэр", "Орон байр", "Хэрэглээ", "Эрүүл мэнд", "Бусад"],
};

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("SUPABASE_URL болон SUPABASE_ANON_KEY тохируулаагүй байна. .env.example-ийг .env болгож тохируулна уу.");
  process.exit(1);
}

const authClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "16kb" }));
app.use((request, response, next) => {
  const origin = request.get("origin");
  if (!origin) return next();

  const requestOrigin = `${request.protocol}://${request.get("host")}`;
  if (!allowedClientOrigins.has(origin) && origin !== requestOrigin) {
    response.status(403).json({ error: "Энэ веб хаягаас хүсэлт илгээхийг зөвшөөрөөгүй байна." });
    return;
  }

  response.set("Access-Control-Allow-Origin", origin);
  response.set("Vary", "Origin");
  response.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  response.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
});

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

async function requireUser(request, response, next) {
  const authorization = request.get("authorization") || "";
  const match = authorization.match(/^Bearer ([\w.-]+)$/);
  if (!match) {
    response.status(401).json({ error: "Нэвтэрч байж үргэлжлүүлнэ үү." });
    return;
  }

  const { data, error } = await authClient.auth.getUser(match[1]);
  if (error || !data.user) {
    response.status(401).json({ error: "Нэвтрэх хугацаа дууссан байна. Дахин нэвтэрнэ үү." });
    return;
  }

  request.user = data.user;
  request.supabase = createClient(supabaseUrl, supabaseAnonKey, {
    accessToken: async () => match[1],
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  next();
}

app.get("/api/transactions", requireUser, async (request, response, next) => {
  try {
    const { data, error } = await request.supabase
      .from("transactions")
      .select("id, description, amount, transaction_type, category, transaction_date, created_at")
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;

    response.json(data.map(toClientTransaction));
  } catch (error) {
    next(error);
  }
});

app.post("/api/transactions", requireUser, async (request, response, next) => {
  try {
    const { description, amount, type, category, date } = request.body ?? {};
    const cleanDescription = typeof description === "string" ? description.trim() : "";
    if (!cleanDescription || cleanDescription.length > 80) {
      response.status(400).json({ error: "Тайлбар 1-80 тэмдэгт байх ёстой." });
      return;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      response.status(400).json({ error: "Дүн 0-ээс их бүхэл тоо байх ёстой." });
      return;
    }
    if (!Object.hasOwn(categories, type) || !categories[type].includes(category)) {
      response.status(400).json({ error: "Гүйлгээний төрөл эсвэл ангилал буруу байна." });
      return;
    }
    if (!isValidDate(date)) {
      response.status(400).json({ error: "Огнооны утга буруу байна." });
      return;
    }

    const { data, error } = await request.supabase
      .from("transactions")
      .insert({
        user_id: request.user.id,
        description: cleanDescription,
        amount,
        transaction_type: type,
        category,
        transaction_date: date,
      })
      .select("id, description, amount, transaction_type, category, transaction_date, created_at")
      .single();
    if (error) throw error;

    response.status(201).json(toClientTransaction(data));
  } catch (error) {
    next(error);
  }
});

app.delete("/api/transactions/:id", requireUser, async (request, response, next) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.params.id)) {
    response.status(400).json({ error: "Бүртгэлийн дугаар буруу байна." });
    return;
  }

  try {
    const { data, error } = await request.supabase
      .from("transactions")
      .delete()
      .eq("id", request.params.id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      response.status(404).json({ error: "Бүртгэл олдсонгүй." });
      return;
    }
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "API endpoint олдсонгүй." });
});

if (process.env.NODE_ENV === "production") {
  const buildDir = path.join(projectDir, "dist");
  app.use(express.static(buildDir));
  app.use((request, response, next) => {
    if (request.method !== "GET") return next();
    response.sendFile(path.join(buildDir, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}

app.use((error, _request, response, _next) => {
  console.error("Request failed:", error);
  if (response.headersSent) return;
  response.status(500).json({ error: "Сервер хүсэлтийг боловсруулах үед алдаа гарлаа." });
});

app.listen(port, host, () => {
  console.log(`Node API ажиллаж байна: http://${host}:${port}`);
});

function toClientTransaction(row) {
  return {
    id: row.id,
    description: row.description,
    amount: Number(row.amount),
    type: row.transaction_type,
    category: row.category,
    date: row.transaction_date,
  };
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
