import type { Client, Decision, Lead, Note, Post, Project, Task } from "./types.ts";

// Dados de exemplo, todos fictícios, para rodar o HUB no modo local (sem Supabase).
const T0 = "2026-11-16T12:00:00.000Z";

export const seedLeads: Lead[] = [
  {
    id: "lead-padaria-exemplo",
    name: "Padaria Exemplo",
    front: "Studio",
    stage: "diagnostico",
    source: "Prospecção ativa",
    summary: "Lead fictício. Padaria de bairro que quer organizar o Instagram e receber encomendas pelo WhatsApp.",
    value_estimate: null,
    value_kind: "mensal",
    updated_at: T0,
  },
  {
    id: "lead-oficina-modelo",
    name: "Oficina Modelo",
    front: "Software",
    stage: "contato",
    source: "Indicação",
    summary: "Lead fictício. Oficina mecânica que quer um site simples com agendamento.",
    value_estimate: null,
    value_kind: "unico",
    updated_at: T0,
  },
];

export const seedClients: Client[] = [
  {
    id: "client-clinica-demo",
    name: "Clínica Demo",
    front: "Studio",
    status: "ativo",
    delivery: "Identidade visual (exemplo)",
    monthly_value: null,
    can_publicize: false,
    summary: "Cliente fictício, usado só para demonstrar a tela de clientes.",
    updated_at: T0,
  },
];

export const seedProjects: Project[] = [
  {
    id: "project-site-demo",
    name: "Site da Clínica Demo",
    kind: "cliente",
    status: "em andamento",
    client_id: "client-clinica-demo",
    summary: "Projeto fictício de exemplo.",
    updated_at: T0,
  },
  {
    id: "project-hub",
    name: "Lumora HUB",
    kind: "interno",
    status: "em andamento",
    client_id: null,
    summary: "Este app: a operação da equipe em um só lugar.",
    updated_at: T0,
  },
];

export const seedDecisions: Decision[] = [
  { id: "dec-exemplo-aberta", title: "Definir os planos mensais", state: "aberta", area: "Oferta", decided_at: null, context: "Decisão de exemplo, ainda em aberto." },
  { id: "dec-exemplo-decidida", title: "A operação do dia a dia vive no HUB", state: "decidida", area: "Operação", decided_at: "2026-11-16", context: "Decisão de exemplo." },
];

function task(id: string, title: string, owners: Task["owners"], area: Task["area"], ref_type: Task["ref_type"] = null, ref_id: string | null = null, due: string | null = null): Task {
  return { id, title, owners, due, done: false, done_at: null, area, ref_type, ref_id, created_at: T0 };
}

export const seedTasks: Task[] = [
  task("t-padaria-analise", "Enviar a análise do perfil para a Padaria Exemplo", ["fran"], "comercial", "lead", "lead-padaria-exemplo", "2026-11-18"),
  task("t-oficina-reuniao", "Agendar a conversa com a Oficina Modelo", ["leo"], "comercial", "lead", "lead-oficina-modelo"),
  task("t-clinica-site", "Publicar a primeira versão do site da Clínica Demo", ["fab"], "projetos", "project", "project-site-demo"),
  task("t-post-semana", "Produzir os posts da semana", ["bea"], "conteudo"),
];

export const seedNotes: Note[] = [
  { id: "n-padaria-1", ref_type: "lead", ref_id: "lead-padaria-exemplo", author: null, created_at: T0,
    body: "Nota de exemplo. Perguntar qual produto vende mais e como as encomendas chegam hoje." },
];

type P = Pick<Post, "week" | "weekday" | "front" | "title" | "format" | "channel" | "brief" | "visual"> & { status?: Post["status"]; blocked_by?: string };

const posts: P[] = [
  { week: 1, weekday: "seg", front: "Software", title: "Post de exemplo da Software", format: "Arte única", channel: "Instagram e LinkedIn", status: "pronto",
    brief: "Pauta fictícia de exemplo.", visual: "Descrição visual de exemplo." },
  { week: 1, weekday: "qua", front: "Studio", title: "Post de exemplo do Studio", format: "Carrossel de 4 telas", channel: "Instagram", status: "em producao",
    brief: "Pauta fictícia de exemplo.", visual: "Descrição visual de exemplo." },
  { week: 1, weekday: "sex", front: "Studio", title: "Reel de exemplo", format: "Reel de até 30 segundos", channel: "Instagram",
    brief: "Pauta fictícia de exemplo.", visual: "Descrição visual de exemplo." },
];

export const seedPosts: Post[] = posts.map((p) => ({
  ...p,
  id: `post-1-${p.week}-${p.weekday}`,
  cycle: 1,
  status: p.status ?? "nao iniciado",
  owner: p.format.startsWith("Reel") ? "leo" : "bea",
  link: null,
  blocked_by: p.blocked_by ?? null,
  client_id: null,
  content_type: "",
  goal: "",
  publish_date: null,
  publish_time: null,
  caption: "",
  cta: "",
  hashtags: "",
  refs: "",
  tags: [],
  banked: false,
}));
