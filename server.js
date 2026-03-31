require("dotenv").config();

const express = require("express");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Token ausente" });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ error: "Token inválido ou expirado" });
  }
}

async function query(sql, params = []) {
  return pool.query(sql, params);
}

app.get("/api/health", async (req, res) => {
  try {
    await query("select 1");
    res.json({ ok: true, app: process.env.APP_NAME || "Planner Gantt Pro" });
  } catch (error) {
    res.status(500).json({ ok: false, error: "Falha de conexão com banco" });
  }
});

app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password?.trim()) {
    return res.status(400).json({ error: "Nome, e-mail e senha são obrigatórios" });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: "A senha deve ter pelo menos 6 caracteres" });
  }

  const normalizedEmail = email.trim().toLowerCase();

  try {
    const existing = await query("select id from users where email = $1", [normalizedEmail]);
    if (existing.rowCount > 0) {
      return res.status(409).json({ error: "Este e-mail já está cadastrado" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query(
      `insert into users (name, email, password_hash)
       values ($1, $2, $3)
       returning id, name, email, created_at`,
      [name.trim(), normalizedEmail, passwordHash]
    );

    const user = result.rows[0];
    const token = signToken(user);

    res.status(201).json({ token, user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar usuário" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};

  if (!email?.trim() || !password?.trim()) {
    return res.status(400).json({ error: "E-mail e senha são obrigatórios" });
  }

  try {
    const result = await query(
      `select id, name, email, password_hash
       from users
       where email = $1`,
      [email.trim().toLowerCase()]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({ error: "Credenciais inválidas" });
    }

    const user = result.rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);

    if (!ok) {
      return res.status(401).json({ error: "Credenciais inválidas" });
    }

    const token = signToken(user);

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao fazer login" });
  }
});

app.get("/api/me", auth, async (req, res) => {
  try {
    const result = await query(
      "select id, name, email, created_at from users where id = $1",
      [req.user.sub]
    );
    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao buscar usuário" });
  }
});

app.get("/api/projects", auth, async (req, res) => {
  try {
    const result = await query(
      `select id, user_id, name, color, created_at
       from projects
       where user_id = $1
       order by created_at desc`,
      [req.user.sub]
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao listar projetos" });
  }
});

app.post("/api/projects", auth, async (req, res) => {
  const { name, color } = req.body || {};
  if (!name?.trim()) {
    return res.status(400).json({ error: "Nome do projeto é obrigatório" });
  }

  try {
    const result = await query(
      `insert into projects (user_id, name, color)
       values ($1, $2, $3)
       returning *`,
      [req.user.sub, name.trim(), color || "#2563eb"]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar projeto" });
  }
});

app.put("/api/projects/:id", auth, async (req, res) => {
  const { name, color } = req.body || {};
  try {
    const result = await query(
      `update projects
       set name = coalesce($1, name),
           color = coalesce($2, color)
       where id = $3 and user_id = $4
       returning *`,
      [name?.trim() || null, color || null, req.params.id, req.user.sub]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Projeto não encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar projeto" });
  }
});

app.delete("/api/projects/:id", auth, async (req, res) => {
  try {
    const result = await query(
      `delete from projects
       where id = $1 and user_id = $2
       returning id`,
      [req.params.id, req.user.sub]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Projeto não encontrado" });
    }

    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao excluir projeto" });
  }
});

app.get("/api/tasks", auth, async (req, res) => {
  const { projectId, q, responsible } = req.query;
  const params = [req.user.sub];
  let where = `
    where p.user_id = $1
  `;

  if (projectId && projectId !== "all") {
    params.push(projectId);
    where += ` and t.project_id = $${params.length}`;
  }

  if (responsible) {
    params.push(`%${responsible.toLowerCase()}%`);
    where += ` and lower(coalesce(t.responsible, '')) like $${params.length}`;
  }

  if (q) {
    params.push(`%${q.toLowerCase()}%`);
    where += ` and (
      lower(t.name) like $${params.length}
      or lower(coalesce(t.responsible, '')) like $${params.length}
      or lower(coalesce(t.status, '')) like $${params.length}
    )`;
  }

  try {
    const result = await query(
      `select
        t.id, t.project_id, t.name, t.start_date, t.end_date, t.progress,
        t.responsible, t.status, t.dependencies, t.notes, t.created_at,
        p.name as project_name, p.color as project_color
      from tasks t
      inner join projects p on p.id = t.project_id
      ${where}
      order by t.start_date asc, t.created_at asc`,
      params
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao listar tarefas" });
  }
});

app.post("/api/tasks", auth, async (req, res) => {
  const { projectId, name, start, end, progress, responsible, status, dependencies, notes } = req.body || {};

  if (!projectId || !name?.trim() || !start || !end) {
    return res.status(400).json({ error: "Projeto, nome, início e fim são obrigatórios" });
  }

  if (new Date(end) < new Date(start)) {
    return res.status(400).json({ error: "A data final deve ser maior ou igual à inicial" });
  }

  try {
    const ownsProject = await query(
      `select id from projects where id = $1 and user_id = $2`,
      [projectId, req.user.sub]
    );

    if (ownsProject.rowCount === 0) {
      return res.status(404).json({ error: "Projeto não encontrado" });
    }

    const result = await query(
      `insert into tasks (
        project_id, name, start_date, end_date, progress,
        responsible, status, dependencies, notes
      ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
      returning *`,
      [
        projectId,
        name.trim(),
        start,
        end,
        Number(progress || 0),
        responsible?.trim() || "",
        status || "planejado",
        JSON.stringify(Array.isArray(dependencies) ? dependencies : []),
        notes?.trim() || ""
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao criar tarefa" });
  }
});

app.put("/api/tasks/:id", auth, async (req, res) => {
  const { projectId, name, start, end, progress, responsible, status, dependencies, notes } = req.body || {};

  try {
    const result = await query(
      `update tasks t
       set
         project_id = coalesce($1, t.project_id),
         name = coalesce($2, t.name),
         start_date = coalesce($3, t.start_date),
         end_date = coalesce($4, t.end_date),
         progress = coalesce($5, t.progress),
         responsible = coalesce($6, t.responsible),
         status = coalesce($7, t.status),
         dependencies = coalesce($8::jsonb, t.dependencies),
         notes = coalesce($9, t.notes)
       from projects p
       where t.project_id = p.id
         and t.id = $10
         and p.user_id = $11
       returning t.*`,
      [
        projectId || null,
        name?.trim() || null,
        start || null,
        end || null,
        progress !== undefined ? Number(progress) : null,
        responsible?.trim() || null,
        status || null,
        Array.isArray(dependencies) ? JSON.stringify(dependencies) : null,
        notes?.trim() || null,
        req.params.id,
        req.user.sub
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Tarefa não encontrada" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao atualizar tarefa" });
  }
});

app.delete("/api/tasks/:id", auth, async (req, res) => {
  try {
    const result = await query(
      `delete from tasks t
       using projects p
       where t.project_id = p.id
         and t.id = $1
         and p.user_id = $2
       returning t.id`,
      [req.params.id, req.user.sub]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Tarefa não encontrada" });
    }

    res.status(204).end();
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Erro ao excluir tarefa" });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
