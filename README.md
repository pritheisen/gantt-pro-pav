# Planner Gantt Pro Starter

Starter profissional para transformar seu protótipo em produto real.

## O que já vem pronto

- Express + PostgreSQL
- autenticação com JWT
- cadastro e login de usuários
- projetos e tarefas por usuário
- gráfico Gantt em frontend web
- PWA instalável
- `render.yaml` para deploy no Render
- `.env.example` para configuração
- `schema.sql` para criar o banco

## 1. Requisitos

- Node.js 18+
- PostgreSQL 14+

## 2. Instalação local

Crie um banco PostgreSQL e rode o schema:

```bash
psql -U postgres -d gantt_pro -f db/schema.sql
```

Copie o arquivo de ambiente:

```bash
cp .env.example .env
```

Edite o `.env` com sua conexão real.

Depois instale e suba:

```bash
npm install
npm start
```

Abra:

```text
http://localhost:3000
```

## 3. Variáveis de ambiente

```env
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/gantt_pro
JWT_SECRET=troque_esta_chave_em_producao
APP_NAME=Planner Gantt Pro
```

## 4. Deploy no Render

1. Suba este projeto no GitHub
2. No Render, escolha **New + > Blueprint**
3. Aponte para o repositório
4. O Render lerá o `render.yaml`
5. Depois rode o SQL do `db/schema.sql` no banco criado

## 5. Próximos upgrades recomendados

- refresh token e recuperação de senha
- papéis e permissões por equipe
- upload de anexos
- drag-and-drop nas barras do Gantt
- auditoria de alterações
- notificações por e-mail
- integração com Google Calendar
- app mobile com Capacitor
- desktop com Tauri

## 6. Estrutura

```text
gantt-pro-starter/
├─ db/
│  └─ schema.sql
├─ public/
│  ├─ app.js
│  ├─ index.html
│  ├─ manifest.webmanifest
│  ├─ styles.css
│  ├─ sw.js
│  └─ icons/
├─ .env.example
├─ package.json
├─ render.yaml
├─ server.js
└─ README.md
```

## 7. Observação

Este projeto é um **starter profissional**, não um SaaS completo finalizado. Ele já deixa a base certa para:
- site real online
- app instalável
- evolução para Android/iPhone
