"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Trabalho = {
  id: string;
  data: string;
  recebido_em?: string | null;
  data_fim?: string | null;
  cliente: string | null;
  tipo_trabalho: string | null;
  valor_cobrado: number | null;
  recebido: boolean | null;
  entregue: boolean | null;
  freela_nome: string | null;
  freela_valor: number | null;
  freela_pago: boolean | null;
  observacoes: string | null;
  valor_recebido?: number | null;
  created_at?: string;
};

type CustoFixo = {
  id: string;
  nome: string | null;
  valor: number | null;
  tipo: string | null;
  ativo: boolean | null;
  forma_pagamento?: string | null;
  categoria?: string | null;
  observacoes?: string | null;
  created_at?: string;
};

type Freela = {
  id: string;
  trabalho_id: string;
  nome: string;
  valor: number | null;
  pago: boolean | null;
  created_at?: string;
};

type Custo = {
  id: string;
  data: string;
  nome: string | null;
  valor: number | null;
  tipo: string | null;
  categoria?: string | null;
  forma_pagamento?: string | null;
  trabalho_id?: string | null;
  observacoes?: string | null;
  conta?: string | null;
  pago_pela?: string | null;
  created_at?: string;
};

type Lado = "Empresa" | "Pessoal";

type FiltroGastos = "Tudo" | Lado;

type ContaPaga = {
  id: string;
  fixo_id: string;
  mes: string;
  valor: number | null;
  pago_em: string;
};

// Uma linha da lista de gastos: gasto lançado, conta fixa paga ou freela pago.
type Saida = {
  id: string;
  data: string;
  nome: string;
  detalhe: string;
  observacoes?: string | null;
  trabalho_id?: string | null;
  valor: number;
  lado: Lado;
  categoria: string;
  custo?: Custo;
};

type Aba = "Início" | "Trabalhos" | "Gastos" | "Contas";

type Financiamento = {
  id: string;
  nome: string;
  banco?: string | null;
  valor_parcela: number | null;
  total_parcelas: number;
  pagas_em_dia: number;
  adiantadas: number;
  atualizado_em?: string | null;
};

type Movimento = {
  id: string;
  data: string;
  tipo: "retirada" | "entrada" | "saldo" | "pagamento" | "recebimento" | "freela";
  conta: Lado;
  valor: number | null;
  descricao?: string | null;
  created_at?: string;
};

function ladoDoCusto(custo: Custo): Lado {
  if (custo.conta === "Empresa") return "Empresa";
  return custo.tipo === "Trabalho" || custo.trabalho_id ? "Empresa" : "Pessoal";
}

function ladoDoFixo(fixo: CustoFixo): Lado {
  return fixo.tipo === "Empresa" ? "Empresa" : "Pessoal";
}

type CustoRascunho = {
  id: string;
  nome: string;
  valor: string;
  observacoes: string;
};

type FreelaRascunho = {
  id: string;
  nome: string;
  valor: string;
  pago: boolean;
  salvo?: boolean;
};

type TrabalhoForm = {
  data: string;
  data_fim: string;
  cliente: string;
  tipo_trabalho: string;
  valor_cobrado: string;
  recebido: boolean;
  entregue: boolean;
  freelas_rascunho: FreelaRascunho[];
  observacoes: string;
  custos_rascunho: CustoRascunho[];
};

type CustoForm = {
  data: string;
  conta: "Pessoal" | "Empresa";
  tipo: "Pessoal" | "Trabalho";
  categoria: string;
  forma_pagamento: "Pix" | "Débito" | "Cartão";
  nome: string;
  valor: string;
  observacoes: string;
};

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  .trim()
  .replace(/\/$/, "");
const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

const SESSAO_KEY = "financeiro-jean-sessao";

type Sessao = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
};

let tokenAtual = "";

function authHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${tokenAtual || SUPABASE_KEY}`,
    "Content-Type": "application/json",
  };
}

function lerSessao(): Sessao | null {
  try {
    return JSON.parse(localStorage.getItem(SESSAO_KEY) || "null");
  } catch {
    return null;
  }
}

function salvarSessao(sessao: Sessao) {
  localStorage.setItem(SESSAO_KEY, JSON.stringify(sessao));
}

function sair() {
  localStorage.removeItem(SESSAO_KEY);
  tokenAtual = "";
  window.location.reload();
}

async function renovarSessao(sessao: Sessao): Promise<Sessao | null> {
  const response = await fetch(
    `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
    {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: sessao.refresh_token }),
    },
  );
  if (!response.ok) return null;
  const data = await response.json();
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
  };
}

async function obterSessaoValida(): Promise<Sessao | null> {
  if (typeof window === "undefined") return null;

  if (window.location.hash.includes("access_token=")) {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const expiresIn = Number(params.get("expires_in") || 3600);
    salvarSessao({
      access_token: params.get("access_token") || "",
      refresh_token: params.get("refresh_token") || "",
      expires_at:
        Number(params.get("expires_at")) ||
        Math.floor(Date.now() / 1000) + expiresIn,
    });
    window.history.replaceState(null, "", window.location.pathname);
  }

  let sessao = lerSessao();
  if (!sessao || !sessao.access_token) return null;

  if (sessao.expires_at - 60 < Date.now() / 1000) {
    sessao = await renovarSessao(sessao);
    if (!sessao) {
      localStorage.removeItem(SESSAO_KEY);
      tokenAtual = "";
      return null;
    }
    salvarSessao(sessao);
  }

  tokenAtual = sessao.access_token;
  return sessao;
}

async function enviarLinkDeAcesso(email: string) {
  const redirect = encodeURIComponent(window.location.origin);
  const response = await fetch(
    `${SUPABASE_URL}/auth/v1/otp?redirect_to=${redirect}`,
    {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, create_user: true }),
    },
  );
  if (!response.ok) throw new Error(await response.text());
}

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const moedaCurta = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

function moneyCurto(value: number) {
  return moedaCurta.format(Number.isFinite(value) ? value : 0);
}

function money(value: number | string | null | undefined) {
  const number = Number(String(value ?? 0).replace(",", "."));
  return moeda.format(Number.isFinite(number) ? number : 0);
}

function parseMoney(value: string) {
  const cleaned = String(value || "0")
    .replace(/R\$/gi, "")
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");

  return Number(cleaned) || 0;
}

function localTodayDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function todayMonthKey() {
  return localTodayDate().slice(0, 7);
}

function initialMonthKey() {
  if (typeof window === "undefined") return todayMonthKey();
  return localStorage.getItem("financeiro-jean-month") || todayMonthKey();
}

function getMonthKey(date?: string | null) {
  return date ? date.slice(0, 7) : "";
}

function shiftMonth(monthKey: string, direction: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1 + direction, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

function shortDate(date?: string | null) {
  if (!date) return "--/--";
  const [, month, day] = date.split("-");
  return `${day}/${month}`;
}

function shortDateRange(start?: string | null, end?: string | null) {
  if (!end || end === start) return shortDate(start);
  return `${shortDate(start)}–${shortDate(end)}`;
}

function googleDate(date?: string | null) {
  if (!date) return "";
  return date.replaceAll("-", "");
}

function addOneDay(date?: string | null) {
  if (!date) return "";
  const base = new Date(`${date}T00:00:00`);
  base.setDate(base.getDate() + 1);
  return `${base.getFullYear()}${String(base.getMonth() + 1).padStart(2, "0")}${String(base.getDate()).padStart(2, "0")}`;
}

function googleAgendaUrl(trabalho: TrabalhoForm | Trabalho) {
  const titulo = `${trabalho.tipo_trabalho || "Trabalho"} — ${trabalho.cliente || "Sem cliente"}`;
  const inicio = googleDate(trabalho.data);
  const fim = addOneDay(trabalho.data_fim || trabalho.data);

  const detalhes = [
    `Cliente: ${trabalho.cliente || "Sem cliente"}`,
    `Tipo de trabalho: ${trabalho.tipo_trabalho || "Trabalho"}`,
    `Valor: ${money(Number(trabalho.valor_cobrado || 0))}`,
    "freelas_rascunho" in trabalho && trabalho.freelas_rascunho.length
      ? `Freelas: ${trabalho.freelas_rascunho
          .map(
            (freela) =>
              `${freela.nome || "Sem nome"} — ${money(parseMoney(freela.valor))}`,
          )
          .join(", ")}`
      : "freela_nome" in trabalho && trabalho.freela_nome
        ? `Freela: ${trabalho.freela_nome}`
        : "",
    trabalho.observacoes ? `Observações: ${trabalho.observacoes}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: titulo,
    dates: `${inicio}/${fim}`,
    details: detalhes,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function monthRange(month: string) {
  const start = `${month}-01`;
  const date = new Date(`${start}T00:00:00`);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const endKey = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
  return { start, end: endKey };
}

function trabalhoApareceNoMes(trabalho: Trabalho, month: string) {
  const { start, end } = monthRange(month);
  const dataInicio = trabalho.data;
  const dataFim = trabalho.data_fim || trabalho.data;
  return dataInicio <= end && dataFim >= start;
}

function emptyTrabalhoForm(date = localTodayDate()): TrabalhoForm {
  return {
    data: date,
    data_fim: "",
    cliente: "",
    tipo_trabalho: "",
    valor_cobrado: "",
    recebido: false,
    entregue: false,
    freelas_rascunho: [],
    observacoes: "",
    custos_rascunho: [],
  };
}

function trabalhoToForm(trabalho: Trabalho, freelas: Freela[]): TrabalhoForm {
  const freelasDoTrabalho = freelas
    .filter((freela) => freela.trabalho_id === trabalho.id)
    .map((freela) => ({
      id: freela.id,
      nome: freela.nome || "",
      valor: String(freela.valor ?? ""),
      pago: Boolean(freela.pago),
      salvo: true,
    }));

  const freelaAntigo =
    freelasDoTrabalho.length === 0 && Number(trabalho.freela_valor || 0) > 0
      ? [
          {
            id: crypto.randomUUID(),
            nome: trabalho.freela_nome || "",
            valor: String(trabalho.freela_valor ?? ""),
            pago: Boolean(trabalho.freela_pago),
            salvo: false,
          },
        ]
      : [];

  return {
    data: trabalho.data || localTodayDate(),
    data_fim: trabalho.data_fim || "",
    cliente: trabalho.cliente || "",
    tipo_trabalho: trabalho.tipo_trabalho || "",
    valor_cobrado: String(trabalho.valor_cobrado ?? ""),
    recebido: Boolean(trabalho.recebido),
    entregue: Boolean(trabalho.entregue),
    freelas_rascunho: [...freelasDoTrabalho, ...freelaAntigo],
    observacoes: trabalho.observacoes || "",
    custos_rascunho: [],
  };
}

function emptyCustoForm(
  date = localTodayDate(),
  forma: "Pix" | "Débito" | "Cartão" = "Pix",
): CustoForm {
  return {
    data: date,
    conta: "Pessoal",
    tipo: "Pessoal",
    categoria: forma === "Cartão" ? "Fatura do cartão" : "Outros",
    forma_pagamento: forma,
    nome: "",
    valor: "",
    observacoes: "",
  };
}

function custoToForm(custo: Custo): CustoForm {
  const forma =
    custo.forma_pagamento === "Débito" || custo.forma_pagamento === "Cartão"
      ? custo.forma_pagamento
      : "Pix";

  return {
    data: custo.data || localTodayDate(),
    conta: ladoDoCusto(custo),
    tipo: custo.tipo === "Trabalho" ? "Trabalho" : "Pessoal",
    categoria:
      custo.categoria || (forma === "Cartão" ? "Fatura do cartão" : "Outros"),
    forma_pagamento: forma,
    nome: custo.nome || "",
    valor: String(custo.valor ?? ""),
    observacoes: custo.observacoes || "",
  };
}

async function apiGet<T>(table: string): Promise<T[]> {
  await obterSessaoValida();
  if (!SUPABASE_URL) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL está vazia no Vercel.");
  }

  if (!SUPABASE_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY está vazia no Vercel.");
  }

  const endpoint = `${SUPABASE_URL}/rest/v1/${table}?select=*&order=data.asc,created_at.asc`;

  const response = await fetch(endpoint, {
    headers: authHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Erro ao buscar tabela "${table}". Status ${response.status}. URL usada: ${endpoint}. Resposta: ${text}`,
    );
  }

  return response.json();
}

async function apiGetFreelas(): Promise<Freela[]> {
  await obterSessaoValida();
  if (!SUPABASE_URL) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL está vazia no Vercel.");
  }

  if (!SUPABASE_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY está vazia no Vercel.");
  }

  const endpoint = `${SUPABASE_URL}/rest/v1/freelas?select=*&order=created_at.asc`;

  const response = await fetch(endpoint, {
    headers: authHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Erro ao buscar tabela "freelas". Status ${response.status}. Resposta: ${text}`,
    );
  }

  return response.json();
}

async function apiGetPorCriacao<T>(table: string): Promise<T[]> {
  await obterSessaoValida();
  const endpoint = `${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.asc`;
  const response = await fetch(endpoint, { headers: authHeaders(), cache: "no-store" });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      `Erro ao buscar tabela "${table}". Status ${response.status}. Resposta: ${text}`,
    );
  }
  return response.json();
}


function valorFaltando(trabalho: Trabalho) {
  if (trabalho.recebido) return 0;
  return Math.max(
    Number(trabalho.valor_cobrado || 0) - Number(trabalho.valor_recebido || 0),
    0,
  );
}

function categoriaDoCusto(custo: Custo) {
  const base = categoriaBaseDoCusto(custo);
  if (base === "Combustível") {
    return custo.tipo === "Trabalho" || custo.trabalho_id
      ? "Combustível (trabalho)"
      : "Combustível (pessoal)";
  }
  return base;
}

function categoriaBaseDoCusto(custo: Custo) {
  if (
    custo.categoria &&
    custo.categoria !== "Outros" &&
    custo.categoria !== "Custo do trabalho"
  ) {
    return custo.categoria;
  }
  if (custo.trabalho_id || custo.categoria === "Custo do trabalho") {
    return "Custos de trabalho";
  }
  const nome = (custo.nome || "").toLowerCase();
  if (/gasolina|posto|combust|pedag|uber|estaciona/.test(nome)) return "Combustível";
  if (/mercado|almo|jantar|lanche|pão|restaurante|ifood|comida|caf/.test(nome)) return "Alimentação";
  if (/fatura|cart[aã]o/.test(nome)) return "Fatura do cartão";
  return custo.categoria || "Outros";
}

function fixoValeNoMes(fixo: CustoFixo, month: string) {
  if (!fixo.ativo) return false;
  const inicio = fixo.created_at ? fixo.created_at.slice(0, 7) : "";
  return !inicio || inicio <= month;
}

async function apiInsert<T>(table: string, body: unknown): Promise<T> {
  await obterSessaoValida();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: "POST",
    headers: { ...authHeaders(), Prefer: "return=representation" },
    body: JSON.stringify(body),
  });

  if (!response.ok) throw new Error(await response.text());
  const data = await response.json();
  return data[0];
}

async function apiUpdate<T>(
  table: string,
  id: string,
  body: unknown,
): Promise<T> {
  await obterSessaoValida();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: "PATCH",
    headers: { ...authHeaders(), Prefer: "return=representation" },
    body: JSON.stringify(body),
  });

  if (!response.ok) throw new Error(await response.text());
  const data = await response.json();
  return data[0];
}

async function apiDelete(table: string, id: string) {
  await obterSessaoValida();
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });

  if (!response.ok) throw new Error(await response.text());
}

export default function FinanceiroJeanNovaes() {
  const [activeTab, setActiveTab] = useState<Aba>("Início");
  const [month, setMonthState] = useState(initialMonthKey());
  const savingRef = useRef(false);

  function setMonth(monthKey: string) {
    setMonthState(monthKey);
    if (typeof window !== "undefined") {
      localStorage.setItem("financeiro-jean-month", monthKey);
    }
  }

  const [trabalhos, setTrabalhos] = useState<Trabalho[]>([]);
  const [freelas, setFreelas] = useState<Freela[]>([]);
  const [custos, setCustos] = useState<Custo[]>([]);
  const [fixos, setFixos] = useState<CustoFixo[]>([]);
  const [escolhaAberta, setEscolhaAberta] = useState(false);
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [financiamentos, setFinanciamentos] = useState<Financiamento[]>([]);
  const [contasPagas, setContasPagas] = useState<ContaPaga[]>([]);
  const [filtro, setFiltro] = useState<FiltroGastos>("Tudo");

  const [loading, setLoading] = useState(true);
  const [logado, setLogado] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState("");

  const [novoTrabalhoAberto, setNovoTrabalhoAberto] = useState(false);
  const [novoCustoAberto, setNovoCustoAberto] = useState(false);
  const [novaFaturaAberta, setNovaFaturaAberta] = useState(false);

  const [trabalhoForm, setTrabalhoForm] =
    useState<TrabalhoForm>(emptyTrabalhoForm());
  const [custoForm, setCustoForm] = useState<CustoForm>(emptyCustoForm());

  const [trabalhoEditando, setTrabalhoEditando] = useState<Trabalho | null>(
    null,
  );
  const [custoEditando, setCustoEditando] = useState<Custo | null>(null);
  const [custoTrabalhoAbertoId, setCustoTrabalhoAbertoId] = useState<
    string | null
  >(null);

  async function carregarDados(mes?: string) {
    try {
      setErro("");
      setLoading(true);

      const [trabalhosData, freelasData, custosData, fixosData, movimentosData, financiamentosData, contasPagasData] =
        await Promise.all([
          apiGet<Trabalho>("trabalhos"),
          apiGetFreelas(),
          apiGet<Custo>("custos"),
          apiGetPorCriacao<CustoFixo>("custos_fixos").catch(() => []),
          apiGet<Movimento>("movimentos").catch(() => [] as Movimento[]),
          apiGetPorCriacao<Financiamento>("financiamentos").catch(() => [] as Financiamento[]),
          apiGetPorCriacao<ContaPaga>("contas_pagas"),
        ]);

      setTrabalhos(trabalhosData);
      setFreelas(freelasData);
      setCustos(custosData);
      setFixos(fixosData);
      setMovimentos(movimentosData);
      setFinanciamentos(financiamentosData);
      setContasPagas(contasPagasData);

      if (mes) setMonth(mes);
    } catch (error) {
      console.error(error);
      const mensagem =
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao carregar dados.";
      if (/Status 401|JWT/i.test(mensagem)) {
        setLogado(false);
        return;
      }
      setErro(mensagem);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    obterSessaoValida().then((sessao) => {
      setLogado(Boolean(sessao));
      if (sessao) carregarDados();
      else setLoading(false);
    });
  }, []);

  const trabalhosDoMes = useMemo(() => {
    return trabalhos
      .filter((item) => trabalhoApareceNoMes(item, month))
      .sort((a, b) => String(a.data).localeCompare(String(b.data)));
  }, [trabalhos, month]);

  const stats = useMemo(() => {
    // Entrou: o que caiu neste mês, mesmo que o trabalho seja de outro mês.
    const entrou = movimentos
      .filter(
        (movimento) =>
          (movimento.tipo === "recebimento" || movimento.tipo === "entrada") &&
          getMonthKey(movimento.data) === month,
      )
      .reduce((sum, movimento) => sum + Number(movimento.valor || 0), 0);

    const saidas: Saida[] = custos
      .filter((custo) => getMonthKey(custo.data) === month)
      .map((custo) => ({
        id: custo.id,
        data: custo.data,
        nome: custo.nome || "Gasto",
        detalhe: nomeFormaPagamento(custo.forma_pagamento),
        observacoes: custo.observacoes,
        trabalho_id: custo.trabalho_id,
        valor: Number(custo.valor || 0),
        lado: ladoDoCusto(custo),
        categoria: categoriaDoCusto(custo),
        custo,
      }));

    // Conta fixa só conta depois do "Paguei", no mês em que foi paga.
    contasPagas
      .filter((paga) => getMonthKey(paga.pago_em) === month)
      .forEach((paga) => {
        const fixo = fixos.find((item) => item.id === paga.fixo_id);
        if (!fixo) return;
        saidas.push({
          id: paga.id,
          data: paga.pago_em,
          nome:
            paga.mes === month
              ? fixo.nome || "Conta"
              : `${fixo.nome || "Conta"} (${nomeDoMes(paga.mes).toLowerCase()})`,
          detalhe: "Conta fixa",
          valor: Number(paga.valor || 0),
          lado: ladoDoFixo(fixo),
          categoria: fixo.categoria || "Contas",
        });
      });

    const freelasPagos = movimentos.filter(
      (movimento) => movimento.tipo === "freela" && getMonthKey(movimento.data) === month,
    );
    const totalFreelas = freelasPagos.reduce(
      (sum, movimento) => sum + Number(movimento.valor || 0),
      0,
    );
    if (Math.abs(totalFreelas) > 0.004) {
      saidas.push({
        id: "freelas",
        data: freelasPagos[freelasPagos.length - 1].data,
        nome: "Freelas pagos",
        detalhe: "Freela",
        valor: totalFreelas,
        lado: "Empresa",
        categoria: "Freelas",
      });
    }

    saidas.sort((a, b) =>
      `${b.data}${b.custo?.created_at || ""}`.localeCompare(`${a.data}${a.custo?.created_at || ""}`),
    );
    const totalDe = (lado: Lado) =>
      saidas.filter((item) => item.lado === lado).reduce((sum, item) => sum + item.valor, 0);
    const saiuEmpresa = totalDe("Empresa");
    const saiuPessoal = totalDe("Pessoal");

    const contas = fixos
      .filter((fixo) => fixoValeNoMes(fixo, month))
      .map((fixo) => ({
        fixo,
        lado: ladoDoFixo(fixo),
        paga: contasPagas.find((paga) => paga.fixo_id === fixo.id && paga.mes === month) || null,
      }))
      .sort((a, b) => a.lado.localeCompare(b.lado));

    return {
      entrou,
      saiuEmpresa,
      saiuPessoal,
      sobrou: entrou - saiuEmpresa - saiuPessoal,
      saidas,
      contas,
    };
  }, [custos, contasPagas, fixos, movimentos, month]);

  const devedores = useMemo(() => {
    return trabalhos
      .filter((trabalho) => valorFaltando(trabalho) > 0)
      .map((trabalho) => ({ trabalho, falta: valorFaltando(trabalho) }))
      .sort((a, b) => b.falta - a.falta);
  }, [trabalhos]);

  const totalAReceber = devedores.reduce((sum, item) => sum + item.falta, 0);

  async function marcarRecebido(trabalho: Trabalho) {
    if (savingRef.current) return;
    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");
      await apiUpdate<Trabalho>("trabalhos", trabalho.id, {
        recebido: true,
        recebido_em: localTodayDate(),
      });
      await carregarDados();
    } catch (error) {
      console.error(error);
      setErro("Não consegui marcar como recebido.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function alternarContaPaga(fixo: CustoFixo, paga: ContaPaga | null) {
    if (savingRef.current) return;
    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");
      if (paga) {
        await apiDelete("contas_pagas", paga.id);
      } else {
        await apiInsert<ContaPaga>("contas_pagas", {
          fixo_id: fixo.id,
          mes: month,
          valor: Number(fixo.valor || 0),
          pago_em: localTodayDate(),
        });
      }
      await carregarDados();
    } catch (error) {
      console.error(error);
      setErro("Não consegui marcar a conta.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function custosDoTrabalho(trabalhoId: string) {
    return custos.filter((custo) => custo.trabalho_id === trabalhoId);
  }

  function freelasDoTrabalho(trabalhoId: string) {
    return freelas.filter((freela) => freela.trabalho_id === trabalhoId);
  }

  function totalFreelasTrabalho(trabalho: Trabalho) {
    const vinculados = freelasDoTrabalho(trabalho.id);

    if (vinculados.length > 0) {
      return vinculados.reduce(
        (sum, freela) => sum + Number(freela.valor || 0),
        0,
      );
    }

    return Number(trabalho.freela_valor || 0);
  }

  function totalCustosTrabalho(trabalho: Trabalho) {
    const custosVinculados = custosDoTrabalho(trabalho.id).reduce(
      (sum, c) => sum + Number(c.valor || 0),
      0,
    );

    return custosVinculados + totalFreelasTrabalho(trabalho);
  }

  function lucroPrevisto(trabalho: Trabalho) {
    return Number(trabalho.valor_cobrado || 0) - totalCustosTrabalho(trabalho);
  }

  function trabalhoFinalizado(trabalho: Trabalho) {
    const vinculados = freelasDoTrabalho(trabalho.id);
    const temFreelaNovo = vinculados.length > 0;
    const novosPagos =
      !temFreelaNovo || vinculados.every((freela) => Boolean(freela.pago));

    const temFreelaAntigo =
      !temFreelaNovo && Number(trabalho.freela_valor || 0) > 0;
    const antigoPago = !temFreelaAntigo || Boolean(trabalho.freela_pago);

    return (
      Boolean(trabalho.recebido) &&
      Boolean(trabalho.entregue) &&
      novosPagos &&
      antigoPago
    );
  }

  async function criarTrabalho() {
    if (savingRef.current) return;

    let agendaWindow: Window | null = null;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      if (!trabalhoForm.data) {
        setErro("Preencha a data do trabalho.");
        return;
      }

      agendaWindow = window.open("", "_blank");

      const body = {
        data: trabalhoForm.data,
        data_fim: trabalhoForm.data_fim || null,
        cliente: trabalhoForm.cliente.trim() || "Sem cliente",
        tipo_trabalho: trabalhoForm.tipo_trabalho.trim() || "Trabalho",
        valor_cobrado: parseMoney(trabalhoForm.valor_cobrado),
        recebido: trabalhoForm.recebido,
        entregue: trabalhoForm.entregue,
        freela_nome: "",
        freela_valor: 0,
        freela_pago: false,
        observacoes: trabalhoForm.observacoes,
      };

      const trabalhoCriado = await apiInsert<Trabalho>("trabalhos", body);

      const freelasValidos = trabalhoForm.freelas_rascunho.filter(
        (freela) => freela.nome.trim() || parseMoney(freela.valor) > 0,
      );

      for (const freela of freelasValidos) {
        await apiInsert<Freela>("freelas", {
          trabalho_id: trabalhoCriado.id,
          nome: freela.nome.trim() || "Freela",
          valor: parseMoney(freela.valor),
          pago: freela.pago,
        });
      }

      const custosValidos = trabalhoForm.custos_rascunho.filter(
        (custo) => custo.nome.trim() || parseMoney(custo.valor) > 0,
      );

      for (const custo of custosValidos) {
        await apiInsert<Custo>("custos", {
          data: trabalhoForm.data,
          nome: custo.nome.trim() || "Custo do trabalho",
          valor: parseMoney(custo.valor),
          tipo: "Trabalho",
          trabalho_id: trabalhoCriado.id,
          observacoes: custo.observacoes,
        });
      }

      if (agendaWindow) {
        agendaWindow.location.href = googleAgendaUrl(trabalhoCriado);
      } else {
        window.open(
          googleAgendaUrl(trabalhoCriado),
          "_blank",
          "noopener,noreferrer",
        );
      }

      setNovoTrabalhoAberto(false);
      setTrabalhoForm(emptyTrabalhoForm(trabalhoForm.data));
      await carregarDados(getMonthKey(body.data));
    } catch (error) {
      if (agendaWindow) agendaWindow.close();
      console.error(error);
      setErro("Não consegui salvar o trabalho.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function salvarEdicaoTrabalho() {
    if (!trabalhoEditando || savingRef.current) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      const body = {
        data: trabalhoForm.data,
        data_fim: trabalhoForm.data_fim || null,
        cliente: trabalhoForm.cliente.trim() || "Sem cliente",
        tipo_trabalho: trabalhoForm.tipo_trabalho.trim() || "Trabalho",
        valor_cobrado: parseMoney(trabalhoForm.valor_cobrado),
        recebido: trabalhoForm.recebido,
        entregue: trabalhoForm.entregue,
        freela_nome: "",
        freela_valor: 0,
        freela_pago: false,
        observacoes: trabalhoForm.observacoes,
      };

      await apiUpdate<Trabalho>("trabalhos", trabalhoEditando.id, body);

      const freelasAtuais = freelasDoTrabalho(trabalhoEditando.id);
      for (const freela of freelasAtuais) {
        await apiDelete("freelas", freela.id);
      }

      const freelasValidos = trabalhoForm.freelas_rascunho.filter(
        (freela) => freela.nome.trim() || parseMoney(freela.valor) > 0,
      );

      for (const freela of freelasValidos) {
        await apiInsert<Freela>("freelas", {
          trabalho_id: trabalhoEditando.id,
          nome: freela.nome.trim() || "Freela",
          valor: parseMoney(freela.valor),
          pago: freela.pago,
        });
      }

      setTrabalhoEditando(null);
      setTrabalhoForm(emptyTrabalhoForm(body.data));
      await carregarDados(getMonthKey(body.data));
    } catch (error) {
      console.error(error);
      setErro("Não consegui editar o trabalho.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function excluirTrabalho(id: string) {
    if (savingRef.current) return;
    if (!confirm("Tem certeza que deseja apagar este trabalho?")) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      await apiDelete("trabalhos", id);
      setTrabalhoEditando(null);
      await carregarDados();
    } catch (error) {
      console.error(error);
      setErro("Não consegui apagar o trabalho.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function criarCusto() {
    if (savingRef.current) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      if (!custoForm.data) {
        setErro("Preencha a data do custo.");
        return;
      }

      const body = {
        data: custoForm.data,
        nome: custoForm.nome.trim() || "Custo",
        valor: parseMoney(custoForm.valor),
        tipo: "Pessoal",
        conta: custoForm.conta,
        categoria: custoForm.categoria,
        forma_pagamento: custoForm.forma_pagamento,
        trabalho_id: null,
        observacoes:
          custoForm.forma_pagamento === "Cartão" &&
          !custoForm.observacoes.startsWith("Cartão MEI")
            ? `Cartão MEI${custoForm.observacoes ? ` · ${custoForm.observacoes}` : ""}`
            : custoForm.observacoes,
      };

      await apiInsert<Custo>("custos", body);

      setNovoCustoAberto(false);
      setNovaFaturaAberta(false);
      setCustoForm(emptyCustoForm(custoForm.data));
      await carregarDados(getMonthKey(body.data));
    } catch (error) {
      console.error(error);
      setErro("Não consegui salvar o custo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function criarCustoDoTrabalho(trabalho: Trabalho) {
    if (savingRef.current) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      if (!custoForm.data) {
        setErro("Preencha a data do custo.");
        return;
      }

      const body = {
        data: custoForm.data,
        nome: custoForm.nome.trim() || "Custo do trabalho",
        valor: parseMoney(custoForm.valor),
        tipo: "Trabalho",
        conta: "Empresa",
        categoria: "Custo do trabalho",
        forma_pagamento: custoForm.forma_pagamento,
        trabalho_id: trabalho.id,
        observacoes: custoForm.observacoes,
      };

      await apiInsert<Custo>("custos", body);

      setCustoTrabalhoAbertoId(null);
      setCustoForm(emptyCustoForm(trabalho.data));
      await carregarDados(getMonthKey(trabalho.data));
    } catch (error) {
      console.error(error);
      setErro("Não consegui salvar o custo do trabalho.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function salvarEdicaoCusto() {
    if (!custoEditando || savingRef.current) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      const body = {
        data: custoForm.data,
        nome: custoForm.nome.trim() || "Custo",
        valor: parseMoney(custoForm.valor),
        tipo: custoForm.tipo,
        conta: custoForm.conta,
        categoria: custoForm.categoria,
        forma_pagamento: custoForm.forma_pagamento,
        observacoes: custoForm.observacoes,
      };

      await apiUpdate<Custo>("custos", custoEditando.id, body);

      setCustoEditando(null);
      setCustoForm(emptyCustoForm(body.data));
      await carregarDados(getMonthKey(body.data));
    } catch (error) {
      console.error(error);
      setErro("Não consegui editar o custo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function excluirCusto(id: string) {
    if (savingRef.current) return;
    if (!confirm("Tem certeza que deseja apagar este custo?")) return;

    try {
      savingRef.current = true;
      setSaving(true);
      setErro("");

      await apiDelete("custos", id);
      setCustoEditando(null);
      await carregarDados();
    } catch (error) {
      console.error(error);
      setErro("Não consegui apagar o custo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function abrirEdicaoTrabalho(trabalho: Trabalho) {
    setNovoTrabalhoAberto(false);
    setTrabalhoEditando(trabalho);
    setTrabalhoForm(trabalhoToForm(trabalho, freelas));
  }

  function abrirEdicaoCusto(custo: Custo) {
    setNovoCustoAberto(false);
    setNovaFaturaAberta(false);
    setCustoEditando(custo);
    setCustoForm(custoToForm(custo));
  }

  function dataPadrao() {
    return month === todayMonthKey() ? localTodayDate() : `${month}-01`;
  }

  function abrirNovoTrabalho() {
    setTrabalhoEditando(null);
    setNovoTrabalhoAberto((value) => !value);
    setTrabalhoForm(emptyTrabalhoForm(dataPadrao()));
  }

  function abrirNovoCusto() {
    setCustoEditando(null);
    setCustoTrabalhoAbertoId(null);
    setNovaFaturaAberta(false);
    setNovoCustoAberto((value) => !value);
    setCustoForm({ ...emptyCustoForm(dataPadrao(), "Débito"), conta: filtro === "Empresa" ? "Empresa" : "Pessoal" });
  }

  function abrirNovaFatura() {
    setCustoEditando(null);
    setCustoTrabalhoAbertoId(null);
    setNovoCustoAberto(false);
    setNovaFaturaAberta((value) => !value);
    setCustoForm({
      ...emptyCustoForm(`${month}-01`, "Cartão"),
      categoria: "Fatura do cartão",
      nome: "Fatura do cartão",
    });
  }

  function abrirNovoCustoDoTrabalho(trabalho: Trabalho) {
    setCustoEditando(null);
    setNovoCustoAberto(false);
    setCustoTrabalhoAbertoId((atual) =>
      atual === trabalho.id ? null : trabalho.id,
    );
    setCustoForm({
      data: trabalho.data,
      conta: "Empresa",
      tipo: "Trabalho",
      categoria: "Custo do trabalho",
      forma_pagamento: "Pix",
      nome: "",
      valor: "",
      observacoes: "",
    });
  }

  const navItems: Aba[] = ["Início", "Trabalhos", "Gastos", "Contas"];
  const navIcons: Record<Aba, string> = {
    Início: "⌂",
    Trabalhos: "▣",
    Gastos: "↓",
    Contas: "↻",
  };

  if (logado === null) {
    return <main className="min-h-screen bg-[#0F1114]" />;
  }

  if (!logado) {
    return <TelaLogin />;
  }

  return (
    <main className="min-h-screen bg-[#070b0f] text-white pb-44 md:pb-28 md:flex selection:bg-cyan-300 selection:text-slate-950">
      <aside className="hidden md:flex w-72 border-r border-white/8 p-6 flex-col gap-3 sticky top-0 h-screen bg-[#0b1015]">
        <div className="mb-6">
          <p className="text-cyan-100/50 text-xs uppercase tracking-[0.2em]">
            Jean Novaes
          </p>
          <h2 className="text-2xl font-bold mt-1">Financeiro</h2>
        </div>
        <button
          onClick={sair}
          className="order-last mt-auto text-left text-sm text-cyan-50/50 hover:text-white px-4 py-2"
        >
          Sair
        </button>

        {navItems.map((item) => (
          <button
            key={item}
            onClick={() => setActiveTab(item)}
            className={`rounded-2xl px-4 py-3.5 text-left flex items-center gap-3 transition ${
              activeTab === item
                ? "bg-white text-black font-semibold shadow-lg"
                : "text-cyan-50/70 hover:bg-white/[0.04]"
            }`}
          >
            <span className="w-7 text-center text-lg">{navIcons[item]}</span>
            <span>{item}</span>
          </button>
        ))}
      </aside>

      <div className="flex-1 p-4 md:p-10">
        <div className="max-w-6xl mx-auto space-y-7">
          <header className="flex items-end justify-between gap-4 pt-1">
            <div>
              <p className="text-cyan-100/50 text-xs uppercase tracking-[0.2em] md:hidden">
                Jean Novaes Audiovisual
              </p>
            </div>
            {loading && (
              <span className="text-cyan-100/45 text-sm">Atualizando...</span>
            )}
          </header>

          {erro && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-2xl p-4">
              {erro}
            </div>
          )}

          <PainelAbas
            aba={activeTab}
            month={month}
            setMonth={setMonth}
            stats={stats}
            trabalhos={trabalhos}
            trabalhosDoMes={trabalhosDoMes}
            trabalhoFinalizado={trabalhoFinalizado}
            devedores={devedores}
            totalAReceber={totalAReceber}
            onRecebi={marcarRecebido}
            onEditTrabalho={abrirEdicaoTrabalho}
            onEditCusto={abrirEdicaoCusto}
            saving={saving}
            financiamentos={financiamentos}
            filtro={filtro}
            setFiltro={setFiltro}
            onVerSaidas={(lado) => {
              setFiltro(lado);
              setActiveTab("Gastos");
              window.scrollTo(0, 0);
            }}
            onPaguei={alternarContaPaga}
          />

          {novoTrabalhoAberto && (
            <Modal
              title="Novo Trabalho"
              onClose={() => setNovoTrabalhoAberto(false)}
            >
              <TrabalhoFormBox
                title="Novo Trabalho"
                value={trabalhoForm}
                setValue={setTrabalhoForm}
                onSave={criarTrabalho}
                saving={saving}
                permitirCustosLivres
                saveLabel="Salvar + Agenda"
              />
            </Modal>
          )}

          {novoCustoAberto && (
            <Modal title="Novo Gasto" onClose={() => setNovoCustoAberto(false)}>
              <CustoFormBox
                title="Novo Gasto"
                value={custoForm}
                setValue={setCustoForm}
                onSave={criarCusto}
                saving={saving}
              />
            </Modal>
          )}

          {trabalhoEditando && (
            <Modal
              title="Editar Trabalho"
              onClose={() => setTrabalhoEditando(null)}
            >
              <TrabalhoFormBox
                title="Editar Trabalho"
                value={trabalhoForm}
                setValue={setTrabalhoForm}
                onSave={salvarEdicaoTrabalho}
                saving={saving}
                onDelete={() => excluirTrabalho(trabalhoEditando.id)}
              />

              <a
                href={googleAgendaUrl(trabalhoForm)}
                target="_blank"
                rel="noreferrer"
                className="block text-center bg-cyan-500/15 border border-cyan-400/30 text-cyan-100 rounded-2xl p-4 font-semibold hover:bg-cyan-500/25 transition"
              >
                📅 Adicionar à Agenda Google
              </a>

              <CustosDoTrabalhoBox
                trabalho={trabalhoEditando}
                custos={custosDoTrabalho(trabalhoEditando.id)}
                freelas={freelasDoTrabalho(trabalhoEditando.id)}
                onAdd={() => abrirNovoCustoDoTrabalho(trabalhoEditando)}
                onEdit={abrirEdicaoCusto}
              />

              {custoTrabalhoAbertoId === trabalhoEditando.id && (
                <CustoFormBox
                  title="Novo custo do trabalho"
                  value={custoForm}
                  setValue={setCustoForm}
                  onSave={() => criarCustoDoTrabalho(trabalhoEditando)}
                  saving={saving}
                  contexto="trabalho"
                />
              )}

              <div className="grid grid-cols-2 gap-3 mt-4">
                <InfoCard
                  label="Custos"
                  value={money(totalCustosTrabalho(trabalhoEditando))}
                />
                <InfoCard
                  label="Lucro previsto"
                  value={money(lucroPrevisto(trabalhoEditando))}
                />
              </div>
            </Modal>
          )}

          {custoEditando && (
            <Modal title="Editar Custo" onClose={() => setCustoEditando(null)}>
              <CustoFormBox
                title="Editar Custo"
                value={custoForm}
                setValue={setCustoForm}
                onSave={salvarEdicaoCusto}
                saving={saving}
                onDelete={() => excluirCusto(custoEditando.id)}
                contexto={
                  custoForm.tipo === "Trabalho"
                    ? "trabalho"
                    : "geral"
                }
              />
            </Modal>
          )}
        </div>
      </div>

      {escolhaAberta && (
        <div
          className="fixed inset-0 z-40 bg-black/50"
          onClick={() => setEscolhaAberta(false)}
        >
          <div
            className="absolute bottom-28 right-4 md:bottom-28 md:right-10 flex flex-col gap-3 items-end"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              onClick={() => {
                setEscolhaAberta(false);
                abrirNovoTrabalho();
              }}
              className="bg-[#F2F1EE] text-[#0F1114] rounded-full px-5 py-3.5 font-semibold shadow-xl"
            >
              Novo trabalho
            </button>
            <button
              onClick={() => {
                setEscolhaAberta(false);
                abrirNovoCusto();
              }}
              className="bg-[#F2F1EE] text-[#0F1114] rounded-full px-5 py-3.5 font-semibold shadow-xl"
            >
              Novo gasto
            </button>
          </div>
        </div>
      )}

      <button
        aria-label="Novo lançamento"
        onClick={() => setEscolhaAberta((value) => !value)}
        className="fixed z-50 bottom-24 right-5 md:bottom-10 md:right-10 w-16 h-16 rounded-full bg-[#4FB3D9] text-[#0F1114] flex items-center justify-center shadow-2xl shadow-black/50 active:scale-95 transition"
      >
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d={escolhaAberta ? "M6 6l12 12M18 6L6 18" : "M12 5v14M5 12h14"} />
        </svg>
      </button>

      <nav className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-[#10171e]/95 backdrop-blur-xl border border-white/10 rounded-2xl px-3 py-2 flex items-center justify-around shadow-2xl shadow-black/40">
        {navItems.map((item) => (
          <button
            key={item}
            onClick={() => setActiveTab(item)}
            className={`min-w-16 rounded-xl py-2 flex flex-col items-center gap-1 transition ${
              activeTab === item
                ? "bg-white text-slate-950"
                : "text-white/45"
            }`}
          >
            <span className="text-lg leading-none">{navIcons[item]}</span>
            <span className="text-[11px]">{item}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}

function ResumoCards({
  stats,
}: {
  stats: {
    fechado: number;
    entrou: number;
    saiu: number;
  };
}) {
  return (
    <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <InfoCard
        label="Trabalhos fechados"
        value={money(stats.fechado)}
        icon="◆"
        variante="principal"
      />
      <InfoCard label="Entrou" value={money(stats.entrou)} icon="↑" variante="positivo" />
      <InfoCard label="Saiu" value={money(stats.saiu)} icon="↓" variante="negativo" />
    </section>
  );
}

function InfoCard({
  label,
  value,
  icon,
  variante = "neutro",
}: {
  label: string;
  value: string;
  icon?: string;
  variante?: "principal" | "positivo" | "negativo" | "neutro";
}) {
  const estilos = {
    principal: "bg-gradient-to-br from-slate-50 to-cyan-100 text-slate-950 border-white/80 shadow-cyan-950/20",
    positivo: "bg-gradient-to-br from-emerald-950/85 to-[#0b1d1b] border-emerald-700/35 text-white",
    negativo: "bg-gradient-to-br from-rose-950/75 to-[#1a1014] border-rose-800/35 text-white",
    neutro: "bg-[#101820]/95 border-white/10 text-white",
  };

  return (
    <div className={`relative overflow-hidden rounded-[28px] p-5 md:p-7 border shadow-2xl ${estilos[variante]}`}>
      <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/5 blur-2xl" />
      <div className="relative flex items-center justify-between gap-3">
        <p className={`text-xs md:text-sm font-medium tracking-wide ${variante === "principal" ? "text-slate-600" : "text-white/55"}`}>
          {label}
        </p>
        {icon && (
          <span className={`grid h-9 w-9 place-items-center rounded-full text-sm ${variante === "principal" ? "bg-slate-950 text-white" : "bg-white/10 text-white/80"}`}>
            {icon}
          </span>
        )}
      </div>
      <h2 className="relative text-2xl md:text-4xl font-semibold tracking-tight mt-5 break-words">{value}</h2>
    </div>
  );
}

function MonthHeader({
  title,
  month,
  setMonth,
  count,
}: {
  title: string;
  month: string;
  setMonth: (month: string) => void;
  count?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-cyan-100/55 text-xs uppercase tracking-wide">
          Mês vigente
        </p>

        <div className="flex items-center gap-3 mt-1">
          <button
            className="text-cyan-100/55 text-xl"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            ‹
          </button>

          <h3 className="text-xl md:text-2xl font-bold capitalize">
            {title} — {monthLabel(month)}
          </h3>

          <button
            className="text-cyan-100/55 text-xl"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            ›
          </button>
        </div>
      </div>

      {count && <p className="text-cyan-100/55 text-sm">{count}</p>}
    </div>
  );
}

function TrabalhosBox({
  month,
  setMonth,
  trabalhos,
  trabalhoFinalizado,
  onEdit,
}: {
  month: string;
  setMonth: (month: string) => void;
  trabalhos: Trabalho[];
  trabalhoFinalizado: (trabalho: Trabalho) => boolean;
  onEdit: (trabalho: Trabalho) => void;
}) {
  return (
    <div className="bg-[#0e151c] rounded-[28px] p-5 md:p-6 border border-white/8 shadow-2xl shadow-black/20 space-y-5">
      <MonthHeader
        title="Trabalhos"
        month={month}
        setMonth={setMonth}
        count={`${trabalhos.length} trabalhos`}
      />
      <ListaTrabalhos
        trabalhos={trabalhos}
        trabalhoFinalizado={trabalhoFinalizado}
        onEdit={onEdit}
      />
    </div>
  );
}

function CustosBox({
  title,
  custos,
  onEdit,
}: {
  title: string;
  custos: Custo[];
  onEdit: (custo: Custo) => void;
}) {
  const [mostrarTodosCustos, setMostrarTodosCustos] = useState(false);

  const custosOrdenados = [...custos].sort((a, b) => {
    const dataB = String(b.data || b.created_at || "");
    const dataA = String(a.data || a.created_at || "");

    if (dataB !== dataA) return dataB.localeCompare(dataA);

    return String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });

  const custosVisiveis = mostrarTodosCustos
    ? custosOrdenados
    : custosOrdenados.slice(0, 5);

  return (
    <div className="bg-[#0e151c] rounded-[28px] p-5 md:p-6 border border-white/8 shadow-2xl shadow-black/20 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="text-cyan-100/55 text-sm">{custos.length} registros</p>
      </div>

      <ListaCustos custos={custosVisiveis} onEdit={onEdit} />

      {custosOrdenados.length > 5 && (
        <button
          type="button"
          onClick={() => setMostrarTodosCustos((value) => !value)}
          className="w-full bg-[#090f14] border border-white/8 rounded-2xl p-4 text-cyan-100 font-semibold hover:bg-white/[0.04] transition"
        >
          {mostrarTodosCustos
            ? "Ocultar custos"
            : `Ver todos os custos (${custosOrdenados.length})`}
        </button>
      )}
    </div>
  );
}

function ListaTrabalhos({
  trabalhos,
  trabalhoFinalizado,
  onEdit,
}: {
  trabalhos: Trabalho[];
  trabalhoFinalizado: (trabalho: Trabalho) => boolean;
  onEdit: (trabalho: Trabalho) => void;
}) {
  if (!trabalhos.length) {
    return (
      <div className="bg-[#090f14] border border-white/8 rounded-2xl p-6 text-cyan-100/55">
        Nenhum trabalho neste mês.
      </div>
    );
  }

  return (
    <div className="divide-y divide-zinc-800 border border-white/8 rounded-2xl overflow-hidden">
      {trabalhos.map((item) => (
        <button
          key={item.id}
          onClick={() => onEdit(item)}
          className={`w-full flex items-center justify-between gap-4 p-4 text-left hover:bg-white/[0.04] ${
            trabalhoFinalizado(item) ? "opacity-50" : "opacity-100"
          }`}
        >
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <div className="bg-[#090f14] border border-white/8 rounded-xl px-3 py-2 text-sm font-semibold shrink-0">
              {shortDateRange(item.data, item.data_fim)}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">
                {item.tipo_trabalho || "Trabalho"}
              </p>
              <p className="text-sm text-cyan-100/70 truncate">
                {item.cliente || "Sem cliente"}
              </p>
            </div>

            <div className="text-right shrink-0">
              <p className="font-bold whitespace-nowrap">
                {money(item.valor_cobrado || 0)}
              </p>
            </div>
          </div>

          <span
            className="text-cyan-100/55 text-xl shrink-0"
            title="Editar"
            aria-label="Editar"
          >
            ✎
          </span>
        </button>
      ))}
    </div>
  );
}

function ListaCustos({
  custos,
  onEdit,
  total,
}: {
  custos: Custo[];
  onEdit: (custo: Custo) => void;
  total?: number;
}) {
  if (!custos.length) {
    return (
      <div className="bg-[#090f14] border border-white/8 rounded-2xl p-6 text-cyan-100/55">
        Nenhum custo neste mês.
      </div>
    );
  }

  return (
    <>
      <div className="divide-y divide-zinc-800 border border-white/8 rounded-2xl overflow-hidden">
        {custos.map((custo) => (
          <button
            key={custo.id}
            onClick={() => onEdit(custo)}
            className="w-full flex items-center justify-between gap-4 p-4 bg-[#061016] text-left hover:bg-white/[0.04]"
          >
            <div>
              <h4 className="font-semibold">{custo.nome || "Custo"}</h4>
              <p className="text-cyan-100/55 text-sm mt-1">
                {shortDate(custo.data)} •{" "}
                {custo.categoria ||
                  (custo.tipo === "Trabalho" ? "Custo do trabalho" : "Outros")}
                {custo.forma_pagamento ? ` • ${custo.forma_pagamento}` : ""}
              </p>
            </div>

            <p className="font-bold">{money(custo.valor)}</p>
          </button>
        ))}
      </div>

      {typeof total === "number" && (
        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-5 flex items-center justify-between">
          <p className="text-cyan-100/55 text-sm">Total do mês</p>
          <p className="font-bold text-2xl">{money(total)}</p>
        </div>
      )}
    </>
  );
}

function TrabalhoFormBox({
  title,
  value,
  setValue,
  onSave,
  saving,
  onDelete,
  permitirCustosLivres = false,
  saveLabel = "Salvar",
}: {
  title: string;
  value: TrabalhoForm;
  setValue: (value: TrabalhoForm) => void;
  onSave: () => void;
  saving: boolean;
  onDelete?: () => void;
  contexto?: "geral" | "trabalho";
  permitirCustosLivres?: boolean;
  saveLabel?: string;
}) {
  function adicionarFreelaRascunho() {
    setValue({
      ...value,
      freelas_rascunho: [
        ...value.freelas_rascunho,
        { id: crypto.randomUUID(), nome: "", valor: "", pago: false },
      ],
    });
  }

  function atualizarFreelaRascunho(
    id: string,
    campo: "nome" | "valor" | "pago",
    novoValor: string | boolean,
  ) {
    setValue({
      ...value,
      freelas_rascunho: value.freelas_rascunho.map((freela) =>
        freela.id === id ? { ...freela, [campo]: novoValor } : freela,
      ),
    });
  }

  function removerFreelaRascunho(id: string) {
    setValue({
      ...value,
      freelas_rascunho: value.freelas_rascunho.filter(
        (freela) => freela.id !== id,
      ),
    });
  }

  function adicionarCustoRascunho() {
    setValue({
      ...value,
      custos_rascunho: [
        ...value.custos_rascunho,
        { id: crypto.randomUUID(), nome: "", valor: "", observacoes: "" },
      ],
    });
  }

  function atualizarCustoRascunho(
    id: string,
    campo: keyof CustoRascunho,
    novoValor: string,
  ) {
    setValue({
      ...value,
      custos_rascunho: value.custos_rascunho.map((custo) =>
        custo.id === id ? { ...custo, [campo]: novoValor } : custo,
      ),
    });
  }

  function removerCustoRascunho(id: string) {
    setValue({
      ...value,
      custos_rascunho: value.custos_rascunho.filter((custo) => custo.id !== id),
    });
  }

  const totalCustosRascunho = value.custos_rascunho.reduce(
    (sum, custo) => sum + parseMoney(custo.valor),
    0,
  );

  const totalFreelasRascunho = value.freelas_rascunho.reduce(
    (sum, freela) => sum + parseMoney(freela.valor),
    0,
  );

  const lucroPrevistoRascunho =
    parseMoney(value.valor_cobrado) -
    totalFreelasRascunho -
    totalCustosRascunho;

  return (
    <div className="w-full min-w-0 bg-[#0d1820]/90 border border-cyan-800/40 rounded-3xl p-4 md:p-5 shadow-xl shadow-cyan-950/20 space-y-5">
      <h3 className="text-xl font-bold">{title}</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="text-cyan-100/70 text-sm block mb-2">
            Data inicial
          </label>
          <input
            type="date"
            value={value.data}
            onChange={(event) =>
              setValue({ ...value, data: event.target.value })
            }
            className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
          />
        </div>

        <div>
          <label className="text-cyan-100/70 text-sm block mb-2">
            Data final (opcional)
          </label>
          <input
            type="date"
            value={value.data_fim}
            onChange={(event) =>
              setValue({ ...value, data_fim: event.target.value })
            }
            className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <input
          placeholder="Cliente"
          value={value.cliente}
          onChange={(event) =>
            setValue({ ...value, cliente: event.target.value })
          }
          className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
        />

        <input
          placeholder="Tipo de trabalho"
          value={value.tipo_trabalho}
          onChange={(event) =>
            setValue({ ...value, tipo_trabalho: event.target.value })
          }
          className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
        />
      </div>

      <input
        placeholder="Valor cobrado — ex: 700 ou 1500,50"
        inputMode="decimal"
        value={value.valor_cobrado}
        onChange={(event) =>
          setValue({ ...value, valor_cobrado: event.target.value })
        }
        className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setValue({ ...value, recebido: !value.recebido })}
          className="bg-[#090f14] border border-white/8 rounded-2xl p-4 text-left"
        >
          Recebido? {value.recebido ? "Sim" : "Não"}
        </button>

        <button
          type="button"
          onClick={() => setValue({ ...value, entregue: !value.entregue })}
          className="bg-[#090f14] border border-white/8 rounded-2xl p-4 text-left"
        >
          Entregue? {value.entregue ? "Sim" : "Não"}
        </button>
      </div>

      <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4 md:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h4 className="font-semibold">Freelas</h4>
            <p className="text-cyan-100/55 text-sm mt-1">
              Adicione quantas pessoas trabalharam neste serviço.
            </p>
          </div>

          <button
            type="button"
            onClick={adicionarFreelaRascunho}
            className="w-full sm:w-auto bg-white text-black rounded-2xl px-4 py-3 font-semibold shrink-0"
          >
            + Adicionar freela
          </button>
        </div>

        {value.freelas_rascunho.length === 0 && (
          <div className="bg-[#111820] border border-white/8 rounded-2xl p-4 text-cyan-100/55 text-sm">
            Nenhum freela adicionado.
          </div>
        )}

        <div className="space-y-3">
          {value.freelas_rascunho.map((freela) => (
            <div
              key={freela.id}
              className="bg-[#111820] border border-white/8 rounded-2xl p-4 space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-[1fr_170px] gap-3">
                <input
                  placeholder="Nome do freela"
                  value={freela.nome}
                  onChange={(event) =>
                    atualizarFreelaRascunho(
                      freela.id,
                      "nome",
                      event.target.value,
                    )
                  }
                  className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
                />

                <input
                  placeholder="Valor — ex: 300"
                  inputMode="decimal"
                  value={freela.valor}
                  onChange={(event) =>
                    atualizarFreelaRascunho(
                      freela.id,
                      "valor",
                      event.target.value,
                    )
                  }
                  className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
                <button
                  type="button"
                  onClick={() =>
                    atualizarFreelaRascunho(freela.id, "pago", !freela.pago)
                  }
                  className={`rounded-2xl p-4 text-left ${
                    freela.pago
                      ? "bg-green-500/15 text-green-300 border border-green-500/20"
                      : "bg-orange-500/15 text-orange-300 border border-orange-500/20"
                  }`}
                >
                  Freela pago? {freela.pago ? "Sim" : "Não"}
                </button>

                <button
                  type="button"
                  onClick={() => removerFreelaRascunho(freela.id)}
                  className="bg-red-500/15 text-red-300 border border-red-500/20 rounded-2xl px-4 py-3"
                >
                  Apagar
                </button>
              </div>
            </div>
          ))}
        </div>

        {value.freelas_rascunho.length > 0 && (
          <div className="bg-[#111820] border border-white/8 rounded-2xl p-4">
            <p className="text-cyan-100/55 text-sm">Total de freelas</p>
            <p className="font-bold text-xl mt-1">
              {money(totalFreelasRascunho)}
            </p>
          </div>
        )}
      </div>

      {permitirCustosLivres && (
        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4 md:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h4 className="font-semibold">Custos do trabalho</h4>
              <p className="text-cyan-100/55 text-sm mt-1">
                Gasolina, pedágio, hotel, comida e outros custos previstos.
              </p>
            </div>

            <button
              type="button"
              onClick={adicionarCustoRascunho}
              className="w-full sm:w-auto bg-white text-black rounded-2xl px-4 py-3 font-semibold shrink-0"
            >
              + Custo
            </button>
          </div>

          {value.custos_rascunho.length === 0 && (
            <div className="bg-[#111820] border border-white/8 rounded-2xl p-4 text-cyan-100/55 text-sm">
              Nenhum custo adicionado ainda.
            </div>
          )}

          <div className="space-y-3">
            {value.custos_rascunho.map((custo) => (
              <div
                key={custo.id}
                className="bg-[#111820] border border-white/8 rounded-2xl p-4 space-y-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-[1fr_160px_auto] gap-3">
                  <input
                    placeholder="Nome do custo — ex: gasolina, hotel, pedágio"
                    value={custo.nome}
                    onChange={(event) =>
                      atualizarCustoRascunho(
                        custo.id,
                        "nome",
                        event.target.value,
                      )
                    }
                    className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
                  />

                  <input
                    placeholder="Valor"
                    inputMode="decimal"
                    value={custo.valor}
                    onChange={(event) =>
                      atualizarCustoRascunho(
                        custo.id,
                        "valor",
                        event.target.value,
                      )
                    }
                    className="w-full min-w-0 bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => removerCustoRascunho(custo.id)}
                    className="bg-red-500/15 text-red-300 border border-red-500/20 rounded-2xl px-4 py-3"
                  >
                    Apagar
                  </button>
                </div>

                <input
                  placeholder="Observação opcional"
                  value={custo.observacoes}
                  onChange={(event) =>
                    atualizarCustoRascunho(
                      custo.id,
                      "observacoes",
                      event.target.value,
                    )
                  }
                  className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-[#111820] border border-white/8 rounded-2xl p-4">
              <p className="text-cyan-100/55 text-sm">
                Total de custos previstos
              </p>
              <p className="font-bold text-xl mt-1">
                {money(totalCustosRascunho)}
              </p>
            </div>

            <div className="bg-[#111820] border border-white/8 rounded-2xl p-4">
              <p className="text-cyan-100/55 text-sm">Lucro previsto</p>
              <p className="font-bold text-xl mt-1">
                {money(lucroPrevistoRascunho)}
              </p>
            </div>
          </div>
        </div>
      )}

      <textarea
        placeholder="Observações"
        value={value.observacoes}
        onChange={(event) =>
          setValue({ ...value, observacoes: event.target.value })
        }
        className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full min-h-[100px]"
      />

      <div className="flex flex-col sm:flex-row gap-3">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={saving}
            className="w-full sm:w-1/3 bg-red-500/15 text-red-300 border border-red-500/20 rounded-2xl p-4 font-semibold disabled:opacity-50"
          >
            Apagar
          </button>
        )}

        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="flex-1 bg-white text-black rounded-2xl p-4 font-semibold disabled:opacity-50"
        >
          {saving ? "Salvando..." : saveLabel}
        </button>
      </div>
    </div>
  );
}

function CustosDoTrabalhoBox({
  trabalho,
  custos,
  freelas,
  onAdd,
  onEdit,
}: {
  trabalho: Trabalho;
  custos: Custo[];
  freelas: Freela[];
  onAdd: () => void;
  onEdit: (custo: Custo) => void;
}) {
  const totalCustosLivres = custos.reduce(
    (sum, custo) => sum + Number(custo.valor || 0),
    0,
  );

  const freelasExibidos =
    freelas.length > 0
      ? freelas
      : Number(trabalho.freela_valor || 0) > 0
        ? [
            {
              id: `antigo-${trabalho.id}`,
              trabalho_id: trabalho.id,
              nome: trabalho.freela_nome || "sem nome",
              valor: Number(trabalho.freela_valor || 0),
              pago: Boolean(trabalho.freela_pago),
            },
          ]
        : [];

  const totalFreelas = freelasExibidos.reduce(
    (sum, freela) => sum + Number(freela.valor || 0),
    0,
  );

  return (
    <div className="bg-[#0e151c] border border-white/8 rounded-[28px] p-5 md:p-6 shadow-2xl shadow-black/20 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold">Custos do trabalho</h3>
          <p className="text-cyan-100/55 text-sm mt-1">
            Gasolina, pedágio, hotel, comida e outros custos deste trabalho.
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="bg-white text-black rounded-2xl px-4 py-3 font-semibold shrink-0"
        >
          + Custo
        </button>
      </div>

      <div className="space-y-3">
        {custos.length === 0 && freelasExibidos.length === 0 && (
          <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4 text-cyan-100/55">
            Nenhum custo vinculado a este trabalho.
          </div>
        )}

        {custos.map((custo) => (
          <button
            key={custo.id}
            type="button"
            onClick={() => onEdit(custo)}
            className="w-full flex items-center justify-between gap-4 bg-[#090f14] border border-white/8 rounded-2xl p-4 text-left hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <p className="font-medium truncate">{custo.nome || "Custo"}</p>
              <p className="text-cyan-100/55 text-sm truncate">
                {shortDate(custo.data)} • custo do trabalho
              </p>
            </div>

            <p className="font-bold whitespace-nowrap">{money(custo.valor)}</p>
          </button>
        ))}

        {freelasExibidos.map((freela) => (
          <div
            key={freela.id}
            className="flex items-center justify-between gap-4 bg-orange-500/10 border border-orange-500/20 rounded-2xl p-4"
          >
            <div className="min-w-0">
              <p className="font-medium truncate">
                Freela — {freela.nome || "sem nome"}
              </p>
              <p className="text-orange-300 text-sm">
                {freela.pago ? "Pago" : "Pagamento pendente"}
              </p>
            </div>

            <p className="font-bold whitespace-nowrap">{money(freela.valor)}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4">
          <p className="text-cyan-100/55 text-sm">Custos livres</p>
          <p className="text-2xl font-bold mt-1">{money(totalCustosLivres)}</p>
        </div>

        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4">
          <p className="text-cyan-100/55 text-sm">Custos + freela</p>
          <p className="text-2xl font-bold mt-1">
            {money(totalCustosLivres + totalFreelas)}
          </p>
        </div>
      </div>
    </div>
  );
}

function CustoFormBox({
  title,
  value,
  setValue,
  onSave,
  saving,
  onDelete,
  contexto = "geral",
}: {
  title: string;
  value: CustoForm;
  setValue: (value: CustoForm) => void;
  onSave: () => void;
  saving: boolean;
  onDelete?: () => void;
  contexto?: "geral" | "trabalho" | "fatura";
}) {
  const categorias = [
    "Alimentação",
    "Combustível",
    "Assinaturas",
    "Equipamentos",
    "Lazer",
    "Cigarro",
    "Contas",
    "Casa",
    "Carro",
    "Saúde",
    "Outros",
  ];

  return (
    <div className="bg-[#0e151c] border border-white/8 rounded-[28px] p-5 md:p-6 shadow-2xl shadow-black/20 space-y-4">
      <h3 className="text-xl font-bold">{title}</h3>

      {contexto === "trabalho" && (
        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4">
          <p className="text-cyan-100/70 text-sm">
            Este custo ficará vinculado ao trabalho.
          </p>
        </div>
      )}

      {contexto === "fatura" && (
        <div className="bg-[#090f14] border border-white/8 rounded-2xl p-4">
          <p className="text-cyan-100/70 text-sm">
            Cadastre apenas o valor total da fatura fechada.
          </p>
        </div>
      )}

      <div>
        <label className="text-cyan-100/70 text-sm block mb-2">Data</label>
        <input
          type="date"
          value={value.data}
          onChange={(event) => setValue({ ...value, data: event.target.value })}
          className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
        />
      </div>

      {contexto === "geral" && (
        <div>
          <label className="text-cyan-100/70 text-sm block mb-2">
            É gasto de onde?
          </label>
          <div className="grid grid-cols-2 gap-3">
            {(["Pessoal", "Empresa"] as const).map((opcao) => (
              <button
                type="button"
                key={opcao}
                onClick={() => setValue({ ...value, conta: opcao })}
                aria-pressed={value.conta === opcao}
                className={`rounded-2xl p-4 font-medium ${
                  value.conta === opcao
                    ? opcao === "Empresa"
                      ? "bg-[#4FB3D9] text-black"
                      : "bg-[#C9A6F2] text-black"
                    : "bg-[#090f14] border border-white/8"
                }`}
              >
                {opcao}
              </button>
            ))}
          </div>
        </div>
      )}

      {contexto === "geral" && (
        <div>
          <label className="text-cyan-100/70 text-sm block mb-2">
            Categoria
          </label>
          <select
            value={value.categoria}
            onChange={(event) =>
              setValue({ ...value, categoria: event.target.value })
            }
            className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
          >
            {categorias.map((categoria) => (
              <option key={categoria} value={categoria}>
                {categoria}
              </option>
            ))}
          </select>
        </div>
      )}

      <input
        placeholder={
          contexto === "fatura" ? "Cartão — ex: Nubank" : "Descrição"
        }
        value={value.nome}
        onChange={(event) => setValue({ ...value, nome: event.target.value })}
        className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
      />

      <input
        placeholder="Valor — ex: 89,90"
        inputMode="decimal"
        value={value.valor}
        onChange={(event) => setValue({ ...value, valor: event.target.value })}
        className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full"
      />

      {contexto === "geral" && (
        <div>
          <label className="text-cyan-100/70 text-sm block mb-2">
            Forma de pagamento
          </label>
          <div className="grid grid-cols-3 gap-3">
            {(["Pix", "Débito", "Cartão"] as const).map((forma) => (
              <button
                type="button"
                key={forma}
                onClick={() => setValue({ ...value, forma_pagamento: forma })}
                className={`rounded-2xl p-4 font-medium ${value.forma_pagamento === forma ? "bg-white text-black" : "bg-[#090f14] border border-white/8"}`}
              >
                {forma === "Cartão" ? "Crédito" : forma}
              </button>
            ))}
          </div>
        </div>
      )}

      <textarea
        placeholder="Observação (opcional)"
        value={value.observacoes}
        onChange={(event) =>
          setValue({ ...value, observacoes: event.target.value })
        }
        className="bg-[#090f14] border border-white/8 rounded-2xl p-4 outline-none w-full min-h-[90px]"
      />

      <div className="flex flex-col sm:flex-row gap-3">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={saving}
            className="w-full sm:w-1/3 bg-red-500/15 text-red-300 border border-red-500/20 rounded-2xl p-4 font-semibold disabled:opacity-50"
          >
            Apagar
          </button>
        )}
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="flex-1 bg-white text-black rounded-2xl p-4 font-semibold disabled:opacity-50"
        >
          {saving ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/70 z-50 p-4 overflow-y-auto">
      <div className="max-w-3xl mx-auto bg-[#090f14] border border-white/8 rounded-3xl p-4 md:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">{title}</h2>

          <button
            onClick={onClose}
            className="bg-[#111820] border border-white/8 rounded-2xl px-4 py-2"
          >
            Fechar
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

const CORES_CATEGORIAS = [
  "#F2994A",
  "#4FB3D9",
  "#C9A6F2",
  "#E8D36B",
  "#7FD1AE",
  "#F28FA6",
  "#9AA0A8",
];

function nomeDoMes(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  const nome = new Date(year, month - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
  });
  const capitalizado = nome.charAt(0).toUpperCase() + nome.slice(1);
  return year === new Date().getFullYear()
    ? capitalizado
    : `${capitalizado} ${year}`;
}

type ContaDoMes = { fixo: CustoFixo; lado: Lado; paga: ContaPaga | null };

type StatsPainel = {
  entrou: number;
  saiuEmpresa: number;
  saiuPessoal: number;
  sobrou: number;
  saidas: Saida[];
  contas: ContaDoMes[];
};

function nomeFormaPagamento(forma?: string | null) {
  if (forma === "Cartão") return "Crédito";
  if (forma === "Débito") return "Débito";
  return "Pix";
}

function CabecalhoMes({
  month,
  setMonth,
}: {
  month: string;
  setMonth: (month: string) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-3xl font-bold tracking-tight">{nomeDoMes(month)}</h1>
      <div className="flex gap-1 bg-[#181B20] border border-[#2A2F36] rounded-full p-1">
        <button
          aria-label="Mês anterior"
          onClick={() => setMonth(shiftMonth(month, -1))}
          className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <button
          aria-label="Próximo mês"
          onClick={() => setMonth(shiftMonth(month, 1))}
          className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
    </div>
  );
}

function BlocoAbrir({
  titulo,
  valor,
  detalhe,
  corValor,
  aberto,
  onToggle,
  children,
}: {
  titulo: string;
  valor: string;
  detalhe?: string;
  corValor?: string;
  aberto: boolean;
  onToggle: () => void;
  children: any;
}) {
  return (
    <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px]">
      <button
        onClick={onToggle}
        aria-expanded={aberto}
        className="w-full flex items-center gap-3 p-4 text-left min-h-16"
      >
        <span className="flex flex-col flex-1 min-w-0">
          <span className="font-semibold">{titulo}</span>
          {detalhe && (
            <span className="text-xs text-[#9AA0A8] truncate">{detalhe}</span>
          )}
        </span>
        <span className={`text-lg font-bold tabular-nums ${corValor || ""}`}>{valor}</span>
        <span className="text-[#9AA0A8] text-sm w-4 text-center">{aberto ? "▴" : "▾"}</span>
      </button>
      {aberto && (
        <div className="px-4 pb-3 flex flex-col divide-y divide-[#22262C] border-t border-[#22262C]">
          {children}
        </div>
      )}
    </div>
  );
}

function Etiqueta({ lado }: { lado: Lado }) {
  return (
    <span
      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
        lado === "Empresa" ? "bg-[#23404D] text-[#8FD0EA]" : "bg-[#3D3150] text-[#D9C2F7]"
      }`}
    >
      {lado}
    </span>
  );
}

function TotalDaAba({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="flex items-end justify-between gap-3 px-1 pt-2">
      <span className="flex flex-col">
        <span className="font-semibold text-lg">{titulo}</span>
        {detalhe && <span className="text-xs text-[#9AA0A8]">{detalhe}</span>}
      </span>
      <span className="text-2xl font-bold tabular-nums">{valor}</span>
    </div>
  );
}

function PainelAbas({
  aba,
  month,
  setMonth,
  stats,
  trabalhos,
  trabalhosDoMes,
  trabalhoFinalizado,
  devedores,
  totalAReceber,
  onRecebi,
  onEditTrabalho,
  onEditCusto,
  saving,
  financiamentos,
  filtro,
  setFiltro,
  onVerSaidas,
  onPaguei,
}: {
  aba: Aba;
  month: string;
  setMonth: (month: string) => void;
  stats: StatsPainel;
  trabalhos: Trabalho[];
  trabalhosDoMes: Trabalho[];
  trabalhoFinalizado: (trabalho: Trabalho) => boolean;
  devedores: { trabalho: Trabalho; falta: number }[];
  totalAReceber: number;
  onRecebi: (trabalho: Trabalho) => void;
  onEditTrabalho: (trabalho: Trabalho) => void;
  onEditCusto: (custo: Custo) => void;
  saving: boolean;
  financiamentos: Financiamento[];
  filtro: FiltroGastos;
  setFiltro: (filtro: FiltroGastos) => void;
  onVerSaidas: (lado: Lado) => void;
  onPaguei: (fixo: CustoFixo, paga: ContaPaga | null) => void;
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [verCategorias, setVerCategorias] = useState(false);
  const alternar = (nome: string) => setAberto(aberto === nome ? null : nome);
  const faltou = stats.sobrou < 0;
  const totalTrabalhos = trabalhosDoMes.reduce(
    (sum, trabalho) => sum + Number(trabalho.valor_cobrado || 0),
    0,
  );
  const saidas = stats.saidas.filter((item) => filtro === "Tudo" || item.lado === filtro);
  const totalSaidas = saidas.reduce((sum, item) => sum + item.valor, 0);
  const faltaPagar = stats.contas
    .filter((conta) => !conta.paga)
    .reduce((sum, conta) => sum + Number(conta.fixo.valor || 0), 0);
  const parte = (valor: number) =>
    `${(Math.max(0, valor) / Math.max(stats.entrou, stats.saiuEmpresa + stats.saiuPessoal, 1)) * 100}%`;

  return (
    <div className="space-y-3 max-w-xl mx-auto md:max-w-3xl">
      <CabecalhoMes month={month} setMonth={setMonth} />

      {aba === "Início" && (
        <>
          <div className="bg-[#F2F1EE] text-[#0F1114] rounded-[22px] p-5 flex flex-col gap-1">
            <span className="text-sm font-medium text-[#4A4F57]">{faltou ? "Faltou" : "Sobrou"}</span>
            <span className={`text-4xl font-bold tabular-nums ${faltou ? "text-[#B4541A]" : ""}`}>
              {money(Math.abs(stats.sobrou))}
            </span>
            <div className="mt-3 flex h-2.5 rounded-full overflow-hidden bg-[#D5D3CC]" aria-hidden="true">
              <div className="bg-[#4FB3D9]" style={{ width: parte(stats.saiuEmpresa) }} />
              <div className="bg-[#A77BE0]" style={{ width: parte(stats.saiuPessoal) }} />
            </div>
          </div>
          <div className="bg-[#16261F] border border-[#25463A] rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="text-[#9FD9C0]">Entrou</span>
            <span className="text-xl font-bold tabular-nums">{money(stats.entrou)}</span>
          </div>
          <button
            onClick={() => onVerSaidas("Empresa")}
            className="w-full bg-[#16242B] border border-[#23404D] rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3 text-left"
          >
            <span className="text-[#8FD0EA]">Saiu da empresa</span>
            <span className="text-xl font-bold tabular-nums">{money(stats.saiuEmpresa)}</span>
          </button>
          <button
            onClick={() => onVerSaidas("Pessoal")}
            className="w-full bg-[#221C2B] border border-[#3D3150] rounded-[22px] px-4 py-3.5 flex items-center justify-between gap-3 text-left"
          >
            <span className="text-[#D9C2F7]">Saiu do pessoal</span>
            <span className="text-xl font-bold tabular-nums">{money(stats.saiuPessoal)}</span>
          </button>
          <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px] px-4 py-1 flex flex-col divide-y divide-[#22262C]">
            <div className="flex items-center justify-between gap-3 py-3">
              <span className="font-semibold">Quem me deve</span>
              <span className="text-lg font-bold tabular-nums text-[#4FB3D9]">{money(totalAReceber)}</span>
            </div>
        {devedores.map(({ trabalho, falta }) => (
          <div key={trabalho.id} className="flex items-center gap-3 py-3">
            <button
              onClick={() => onEditTrabalho(trabalho)}
              className="flex flex-col flex-1 min-w-0 text-left"
            >
              <span className="font-semibold truncate">{trabalho.cliente || "Sem cliente"}</span>
              <span className="text-xs text-[#9AA0A8]">
                {shortDate(trabalho.data)}
                {Number(trabalho.valor_recebido || 0) > 0
                  ? ` · pagou ${money(trabalho.valor_recebido)} de ${money(trabalho.valor_cobrado)}`
                  : trabalho.entregue
                    ? " · entregue"
                    : " · não entregue"}
              </span>
            </button>
            <span className="font-semibold tabular-nums">{money(falta)}</span>
            <button
              disabled={saving}
              onClick={() => onRecebi(trabalho)}
              className="h-9 px-3 rounded-full border border-[#4FB3D9] text-[#4FB3D9] text-[13px] font-semibold disabled:opacity-50"
            >
              Recebi
            </button>
          </div>
        ))}
        {devedores.length === 0 && (
          <p className="py-3 text-sm text-[#9AA0A8]">Ninguém te deve nada.</p>
        )}
          </div>
        </>
      )}

      {aba === "Trabalhos" && (
        <>
          <TotalDaAba
            titulo="Trabalhos"
            detalhe={`${trabalhosDoMes.length} no mês`}
            valor={money(totalTrabalhos)}
          />


          <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px] px-4 py-1 flex flex-col divide-y divide-[#22262C]">
        {trabalhosDoMes.map((trabalho) => (
          <button
            key={trabalho.id}
            onClick={() => onEditTrabalho(trabalho)}
            className={`flex items-center gap-3 py-3 text-left ${trabalhoFinalizado(trabalho) ? "opacity-50" : ""}`}
          >
            <span className="flex flex-col flex-1 min-w-0">
              <span className="font-semibold truncate">{trabalho.cliente || "Sem cliente"}</span>
              <span className="text-xs text-[#9AA0A8] truncate">
                {shortDateRange(trabalho.data, trabalho.data_fim)} · {trabalho.tipo_trabalho || "Trabalho"}
              </span>
              <span className="flex gap-1.5 mt-1">
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${trabalho.entregue ? "bg-[#23404D] text-[#9FC3D3]" : "bg-[#22262C] text-[#9AA0A8]"}`}>
                  {trabalho.entregue ? "Entregue" : "Não entregue"}
                </span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full ${trabalho.recebido ? "bg-[#23404D] text-[#9FC3D3]" : "bg-[#22262C] text-[#9AA0A8]"}`}>
                  {trabalho.recebido
                    ? "Recebido"
                    : Number(trabalho.valor_recebido || 0) > 0
                      ? "Recebido em parte"
                      : "A receber"}
                </span>
              </span>
            </span>
            <span className="font-semibold tabular-nums">{money(trabalho.valor_cobrado)}</span>
          </button>
        ))}
        {trabalhosDoMes.length === 0 && (
          <p className="py-3 text-sm text-[#9AA0A8]">Nenhum trabalho neste mês.</p>
        )}
          </div>
        </>
      )}

      {aba === "Gastos" && (
        <>
          <TotalDaAba titulo="Gastos" valor={money(totalSaidas)} />
          <div role="group" aria-label="Filtrar gastos" className="grid grid-cols-3 gap-2">
            {(["Tudo", "Empresa", "Pessoal"] as FiltroGastos[]).map((opcao) => (
              <button
                key={opcao}
                onClick={() => setFiltro(opcao)}
                aria-pressed={filtro === opcao}
                className={`h-11 rounded-2xl text-sm font-semibold border ${
                  filtro !== opcao
                    ? "border-[#2A2F36] text-[#9AA0A8]"
                    : opcao === "Empresa"
                      ? "bg-[#4FB3D9] border-[#4FB3D9] text-[#0F1114]"
                      : opcao === "Pessoal"
                        ? "bg-[#C9A6F2] border-[#C9A6F2] text-[#0F1114]"
                        : "bg-[#F2F1EE] border-[#F2F1EE] text-[#0F1114]"
                }`}
              >
                {opcao}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Como ver os gastos" className="grid grid-cols-2 bg-[#181B20] border border-[#2A2F36] rounded-2xl p-1">
            {[
              { nome: "Lista", ativo: !verCategorias, abrir: false },
              { nome: "Pra onde foi", ativo: verCategorias, abrir: true },
            ].map((opcao) => (
              <button
                key={opcao.nome}
                onClick={() => setVerCategorias(opcao.abrir)}
                aria-pressed={opcao.ativo}
                className={`h-10 rounded-xl text-sm font-semibold ${opcao.ativo ? "bg-[#2A2F36] text-white" : "text-[#9AA0A8]"}`}
              >
                {opcao.nome}
              </button>
            ))}
          </div>
          {verCategorias ? (
            <Graficos month={month} saidas={saidas} trabalhos={trabalhos} onEditCusto={onEditCusto} />
          ) : (
            <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px] px-4 py-1 flex flex-col divide-y divide-[#22262C]">
              {saidas.map((item) => (
                <button
                  key={item.id}
                  disabled={!item.custo}
                  onClick={() => item.custo && onEditCusto(item.custo)}
                  className="flex items-center gap-3 py-2.5 text-left disabled:cursor-default"
                >
                  <span className="flex flex-col flex-1 min-w-0">
                    <span className="font-medium truncate">{item.nome}</span>
                    <span className="flex items-center gap-2 mt-0.5">
                      {filtro === "Tudo" && <Etiqueta lado={item.lado} />}
                      <span className="text-xs text-[#9AA0A8] truncate">
                        {shortDate(item.data)} · {item.detalhe}
                      </span>
                    </span>
                  </span>
                  <span className="tabular-nums font-semibold">{money(item.valor)}</span>
                </button>
              ))}
              {saidas.length === 0 && (
                <p className="py-3 text-sm text-[#9AA0A8]">Nenhum gasto neste mês.</p>
              )}
            </div>
          )}
        </>
      )}

      {aba === "Contas" && (
        <>
          <TotalDaAba
            titulo="Contas"
            detalhe={faltaPagar > 0 ? "Falta pagar" : "Tudo pago"}
            valor={money(faltaPagar)}
          />
          <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px] px-4 py-1 flex flex-col divide-y divide-[#22262C]">
            {stats.contas.map(({ fixo, lado, paga }) => (
              <div key={fixo.id} className="flex items-center gap-3 py-3">
                <span className="flex flex-col items-start gap-1 flex-1 min-w-0">
                  <span className="font-medium truncate max-w-full">{fixo.nome}</span>
                  <Etiqueta lado={lado} />
                </span>
                <span className="tabular-nums font-semibold">{money(paga ? paga.valor : fixo.valor)}</span>
                <button
                  disabled={saving}
                  onClick={() => onPaguei(fixo, paga)}
                  aria-pressed={Boolean(paga)}
                  aria-label={paga ? `${fixo.nome} pago. Tocar para desfazer` : `Paguei ${fixo.nome}`}
                  className={`h-9 w-[84px] shrink-0 rounded-full border text-[13px] font-semibold disabled:opacity-50 ${
                    paga ? "border-transparent bg-[#16261F] text-[#7FD1AE]" : "border-[#4FB3D9] text-[#4FB3D9]"
                  }`}
                >
                  {paga ? "✓ Pago" : "Paguei"}
                </button>
              </div>
            ))}
            {stats.contas.length === 0 && (
              <p className="py-3 text-sm text-[#9AA0A8]">Nenhuma conta neste mês.</p>
            )}
          </div>
          {financiamentos.length > 0 && (
            <>
              <p className="px-1 pt-2 text-xs text-[#9AA0A8]">Quanto falta do carro</p>
      {financiamentos.map((fin) => {
        const pagas = fin.pagas_em_dia + fin.adiantadas;
        const faltam = Math.max(0, fin.total_parcelas - pagas);
        const faltaPagar = faltam * Number(fin.valor_parcela || 0);
        const progresso = fin.total_parcelas > 0 ? (pagas / fin.total_parcelas) * 100 : 0;
        const ultimaNormal = fin.total_parcelas - fin.adiantadas;
        return (
          <BlocoAbrir
            key={fin.id}
            titulo={fin.nome}
            detalhe={`${pagas} de ${fin.total_parcelas} pagas · faltam ${faltam}`}
            valor={money(faltaPagar)}
            corValor="text-[#F2994A]"
            aberto={aberto === `fin-${fin.id}`}
            onToggle={() => alternar(`fin-${fin.id}`)}
          >
            <div className="py-3 flex flex-col gap-2">
              <div className="h-2.5 rounded-full bg-[#22262C] overflow-hidden">
                <div className="h-full rounded-full bg-[#7FD1AE]" style={{ width: `${progresso}%` }} />
              </div>
              <span className="text-xs text-[#9AA0A8]">{Math.round(progresso)}% pago</span>
            </div>
            <div className="flex justify-between py-2.5 text-sm">
              <span className="text-[#9AA0A8]">Parcela</span>
              <span className="tabular-nums">{money(fin.valor_parcela)}</span>
            </div>
            <div className="flex justify-between py-2.5 text-sm">
              <span className="text-[#9AA0A8]">Pagas no mês certo</span>
              <span className="tabular-nums">{fin.pagas_em_dia} (até a {fin.pagas_em_dia}ª)</span>
            </div>
            <div className="flex justify-between py-2.5 text-sm">
              <span className="text-[#9AA0A8]">Adiantadas do final</span>
              <span className="tabular-nums">
                {fin.adiantadas > 0
                  ? `${fin.adiantadas} (${fin.adiantadas === 1 ? `a ${fin.total_parcelas}ª` : `da ${ultimaNormal + 1}ª à ${fin.total_parcelas}ª`})`
                  : "nenhuma"}
              </span>
            </div>
            <div className="flex justify-between py-2.5 text-sm">
              <span className="text-[#9AA0A8]">Próxima parcela</span>
              <span className="tabular-nums">{faltam > 0 ? `${fin.pagas_em_dia + 1}ª` : "Quitado!"}</span>
            </div>
            {fin.banco && (
              <div className="flex justify-between py-2.5 text-sm">
                <span className="text-[#9AA0A8]">Banco</span>
                <span>{fin.banco}</span>
              </div>
            )}
          </BlocoAbrir>
        );
      })}

            </>
          )}
        </>
      )}
    </div>
  );
}

function BarrasHorizontais({
  itens,
  selecionado,
  onSelect,
  renderDetalhe,
}: {
  itens: { nome: string; valor: number; cor: string }[];
  selecionado?: string | null;
  onSelect?: (nome: string) => void;
  renderDetalhe?: (nome: string) => React.ReactNode;
}) {
  const total = itens.reduce((sum, item) => sum + item.valor, 0);
  if (total <= 0) {
    return <p className="text-sm text-[#9AA0A8]">Nenhum gasto neste mês.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {itens
        .filter((item) => item.valor > 0)
        .map((item) => (
          <div key={item.nome} className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={!onSelect}
              onClick={() => onSelect && onSelect(item.nome)}
              className="flex flex-col gap-1.5 text-left w-full disabled:cursor-default"
            >
            <div className="flex justify-between text-sm w-full">
              <span>
                {item.nome}
                {onSelect && (
                  <span className="text-[#9AA0A8]">
                    {" "}
                    {selecionado === item.nome ? "▴" : "▾"}
                  </span>
                )}
              </span>
              <span className="tabular-nums font-semibold">
                {money(item.valor)}{" "}
                <span className="text-[#9AA0A8] font-normal">
                  {Math.round((item.valor / total) * 100)}%
                </span>
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#22262C] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${(item.valor / total) * 100}%`, background: item.cor }}
              />
            </div>
            </button>
            {selecionado === item.nome && renderDetalhe && renderDetalhe(item.nome)}
          </div>
        ))}
    </div>
  );
}

function Graficos({
  month,
  saidas,
  trabalhos,
  onEditCusto,
}: {
  month: string;
  saidas: Saida[];
  trabalhos: Trabalho[];
  onEditCusto: (custo: Custo) => void;
}) {
  const [categoriaAberta, setCategoriaAberta] = useState<string | null>(null);

  useEffect(() => {
    setCategoriaAberta(null);
  }, [month]);

  const totais = new Map<string, number>();
  saidas.forEach((item) => totais.set(item.categoria, (totais.get(item.categoria) || 0) + item.valor));
  const categorias = Array.from(totais.entries())
    .map(([nome, valor]) => ({ nome, valor }))
    .sort((a, b) => b.valor - a.valor);

  const nomeDoTrabalho = (id?: string | null) => {
    if (!id) return "";
    const trabalho = trabalhos.find((item) => item.id === id);
    if (!trabalho) return "";
    return [trabalho.tipo_trabalho, trabalho.cliente].filter(Boolean).join(" · ");
  };

  const detalheCategoria = (nome: string) => {
    const itens = saidas.filter((item) => item.categoria === nome);
    const total =
      itens.reduce((sum, item) => sum + item.valor, 0);

    return (
      <div className="mt-1 mb-2 rounded-2xl bg-[#0F1114] border border-[#2A2F36] px-3 py-2 flex flex-col">
        <div className="flex justify-between text-xs text-[#9AA0A8] py-1.5">
          <span>
            {itens.length}{" "}
            {itens.length === 1 ? "lançamento" : "lançamentos"}
          </span>
          <span className="tabular-nums">Total {money(total)}</span>
        </div>
        {itens.map((item) => {
          const trabalho = nomeDoTrabalho(item.trabalho_id);
          return (
            <button
              key={item.id}
              type="button"
              disabled={!item.custo}
              onClick={() => item.custo && onEditCusto(item.custo)}
              className="flex items-start gap-3 py-2.5 text-left border-t border-white/5 disabled:cursor-default"
            >
              <span className="text-xs text-[#9AA0A8] tabular-nums w-12 shrink-0 pt-0.5">
                {shortDate(item.data)}
              </span>
              <span className="flex flex-col flex-1 min-w-0">
                <span className="font-medium text-sm">{item.nome}</span>
                {trabalho && <span className="text-xs text-[#4FB3D9]">{trabalho}</span>}
                {item.observacoes && (
                  <span className="text-xs text-[#9AA0A8]">{item.observacoes}</span>
                )}
                <span className="text-xs text-[#9AA0A8]">{item.detalhe}</span>
              </span>
              <span className="tabular-nums font-semibold text-sm">{money(item.valor)}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-3 max-w-xl mx-auto md:max-w-3xl">
      <div className="bg-[#181B20] border border-[#2A2F36] rounded-[22px] p-4 flex flex-col gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold">Pra onde foi</span>
          <span className="text-xs text-[#9AA0A8]">
            Toque numa categoria pra ver cada gasto
          </span>
        </div>
        <BarrasHorizontais
          itens={categorias.map((categoria, index) => ({
            nome: categoria.nome,
            valor: categoria.valor,
            cor: CORES_CATEGORIAS[index % CORES_CATEGORIAS.length],
          }))}
          selecionado={categoriaAberta}
          onSelect={(nome) =>
            setCategoriaAberta((atual) => (atual === nome ? null : nome))
          }
          renderDetalhe={detalheCategoria}
        />
      </div>

    </div>
  );
}

function TelaLogin() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"livre" | "enviando" | "enviado" | "erro">("livre");

  const erroNoLink =
    typeof window !== "undefined" && window.location.hash.includes("error")
      ? new URLSearchParams(window.location.hash.slice(1)).get("error_description")
      : null;

  async function enviar() {
    if (!email.trim()) return;
    try {
      setEstado("enviando");
      await enviarLinkDeAcesso(email.trim());
      setEstado("enviado");
    } catch (error) {
      console.error(error);
      setEstado("erro");
    }
  }

  return (
    <main className="min-h-screen bg-[#0F1114] text-[#F2F1EE] flex items-center justify-center p-6">
      <div className="w-full max-w-sm flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-[0.2em] text-[#9AA0A8]">
            Jean Novaes Audiovisual
          </span>
          <h1 className="text-3xl font-bold">Financeiro</h1>
        </div>

        {estado === "enviado" ? (
          <div className="bg-[#16242B] border border-[#23404D] rounded-2xl p-5 flex flex-col gap-2">
            <span className="font-semibold">Link enviado!</span>
            <span className="text-sm text-[#9FC3D3]">
              Abra seu e-mail neste aparelho e toque no link pra entrar. Se não
              aparecer, olhe no spam.
            </span>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-2">
              <span className="text-sm text-[#9AA0A8]">Seu e-mail</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") enviar();
                }}
                placeholder="voce@gmail.com"
                className="h-14 rounded-2xl bg-[#181B20] border border-[#2A2F36] px-4 text-base outline-none focus:border-[#4FB3D9]"
              />
            </label>
            <button
              onClick={enviar}
              disabled={estado === "enviando"}
              className="h-14 rounded-2xl bg-[#4FB3D9] text-[#0F1114] font-semibold disabled:opacity-60"
            >
              {estado === "enviando" ? "Enviando..." : "Enviar link de acesso"}
            </button>
            {(estado === "erro" || erroNoLink) && (
              <p className="text-sm text-[#F2994A]">
                {erroNoLink
                  ? "O link expirou ou já foi usado. Peça um novo."
                  : "Não consegui enviar o link. Tente de novo em alguns minutos."}
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
