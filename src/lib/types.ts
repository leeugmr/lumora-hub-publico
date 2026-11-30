export type PersonId = "leo" | "fab" | "bea" | "fran";

export type Person = {
  id: PersonId;
  name: string;
  short: string;
  area: string;
};

export type Front = "Software" | "Studio" | "Lumora";

export type TaskArea = "comercial" | "clientes" | "conteudo" | "projetos" | "operacao";

export type RefType = "lead" | "client" | "project" | "post" | "decision";

export type Task = {
  id: string;
  title: string;
  owners: PersonId[];
  due: string | null; // AAAA-MM-DD
  done: boolean;
  done_at: string | null;
  area: TaskArea;
  ref_type: RefType | null;
  ref_id: string | null;
  created_at: string;
};

export type ValueKind = "mensal" | "unico";

export type LeadStage = "contato" | "diagnostico" | "proposta" | "negociacao" | "fechado" | "perdido";

export type Lead = {
  id: string;
  name: string;
  front: Front;
  stage: LeadStage;
  source: string;
  summary: string;
  value_estimate: number | null;
  value_kind: ValueKind;
  /** Motivo da perda (um de LOST_REASONS); só quando stage = "perdido". */
  lost_reason?: string | null;
  updated_at: string;
};

export type ClientStatus = "ativo" | "pausado" | "encerrado" | "a confirmar";

export type Client = {
  id: string;
  name: string;
  front: Front;
  status: ClientStatus;
  delivery: string;
  monthly_value: number | null;
  can_publicize: boolean;
  summary: string;
  updated_at: string;
};

export type ProjectStatus = "ideia" | "em andamento" | "aguardando cliente" | "concluido";

export type Project = {
  id: string;
  name: string;
  kind: "interno" | "cliente";
  status: ProjectStatus;
  client_id: string | null;
  summary: string;
  updated_at: string;
};

export type PostStatus = "nao iniciado" | "em producao" | "pronto" | "publicado";

export type Post = {
  id: string;
  cycle: number;
  week: number;
  weekday: "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";
  front: Front;
  title: string;
  format: string;
  brief: string;
  visual: string;
  channel: string;
  status: PostStatus;
  owner: PersonId | null;
  link: string | null;
  blocked_by: string | null;
  /** Post feito para um cliente (Studio). Nulo = post da própria Lumora. */
  client_id: string | null;
  content_type: string;
  goal: string;
  publish_date: string | null;
  publish_time: string | null;
  caption: string;
  cta: string;
  hashtags: string;
  refs: string;
  tags: string[];
  /** Guardado no banco de conteúdos: fora do calendário, visível em qualquer ciclo. */
  banked: boolean;
};

export type Decision = {
  id: string;
  title: string;
  state: "aberta" | "decidida";
  context: string;
  decided_at: string | null;
  area: string;
};

export type Note = {
  id: string;
  ref_type: RefType;
  ref_id: string;
  body: string;
  author: PersonId | null;
  created_at: string;
};

/** Anotação pessoal: privada do dono, ou compartilhada com a equipe. Aceita [[links]] e checklists. */
export type PersonalNote = {
  id: string;
  owner: PersonId;
  title: string;
  body: string;
  shared: boolean;
  pinned: boolean;
  created_at: string;
  updated_at: string;
};

export type ContractStatus = "ativo" | "pausado" | "encerrado";

/** Contrato: o que o cliente paga. Mensal vence todo mês no due_day; único vence em due_date. Valores em reais. */
export type Contract = {
  id: string;
  client_id: string;
  title: string;
  kind: ValueKind;
  amount: number;
  due_day: number | null;
  due_date: string | null;
  start_date: string;
  end_date: string | null;
  status: ContractStatus;
  owner: PersonId | null;
  notes: string;
  /** Texto do contrato gerado no HUB (HTML limpo por `sanitizeDoc`), editado na prévia. */
  document?: string | null;
  document_at?: string | null;
  created_at: string;
  updated_at: string;
};

/** Pagamento recebido de uma cobrança (period = AAAA-MM). */
export type Payment = {
  id: string;
  contract_id: string;
  period: string;
  amount: number;
  paid_at: string;
  created_at: string;
};

/** Mudança de etapa de um lead (gravada pelo gatilho do banco; from_stage nulo = lead criado). */
export type LeadEvent = {
  id: string;
  lead_id: string;
  from_stage: LeadStage | null;
  to_stage: LeadStage;
  at: string;
  by_person: string | null;
};

export type TimeCategory = "reuniao" | "comercial" | "criacao" | "operacional" | "estrategia";

/** Bloco de tempo de uma pessoa num dia (aba Horas). Origem: janelinha ao concluir tarefa, lançamento manual ou cronômetro. */
export type ProspectStatus = "novo" | "escolhido" | "contatado" | "descartado" | "convertido";

/** Lote de importação da Prospecção (um CSV do kit do Google Maps). */
export type ProspectBatch = {
  id: string;
  name: string;
  file_name: string;
  source: string;
  total: number;
  new_count: number;
  updated_count: number;
  created_by: PersonId | null;
  created_at: string;
};

/** Negócio tirado do Google Maps. Texto de terceiros: mostrar sempre como texto puro. */
export type Prospect = {
  id: string;
  batch_id: string | null;
  dedupe_key: string;
  title: string;
  phone: string;
  emails: string;
  website: string;
  category: string;
  address: string;
  review_rating: number | null;
  review_count: number | null;
  instagram: string;
  facebook: string;
  linkedin: string;
  tiktok: string;
  youtube: string;
  x: string;
  fb_pixel: string;
  google_ads_tag: string;
  analytics: string;
  bing_ads: string;
  linkedin_insight: string;
  tiktok_pixel: string;
  cms: string;
  mobile_friendly: string;
  intent_score: number | null;
  place_id: string;
  link: string;
  status: ProspectStatus;
  discard_reason: string | null;
  lead_id: string | null;
  created_at: string;
  updated_at: string;
};

export type TimeEntry = {
  id: string;
  person: PersonId;
  day: string; // AAAA-MM-DD
  minutes: number;
  description: string;
  category: TimeCategory;
  source: "manual" | "tarefa" | "cronometro";
  task_id: string | null;
  ref_type: "lead" | "client" | "project" | null;
  ref_id: string | null;
  created_at: string;
};

export type Tables = {
  time_entries: TimeEntry;
  prospects: Prospect;
  prospect_batches: ProspectBatch;
  lead_events: LeadEvent;
  contracts: Contract;
  payments: Payment;
  personal_notes: PersonalNote;
  tasks: Task;
  leads: Lead;
  clients: Client;
  projects: Project;
  posts: Post;
  decisions: Decision;
  notes: Note;
};

export type TableName = keyof Tables;
