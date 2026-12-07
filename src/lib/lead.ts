/**
 * Envio do formulário de contato.
 *
 * O destino é um webhook do n8n, e NÃO a rota do CRM diretamente: a rota exige o
 * FORM_LEADS_SECRET, e qualquer segredo colocado aqui iria junto no bundle, à vista de
 * quem abrir o site. O n8n guarda o segredo e repassa — é o mesmo caminho que as leads do
 * Meta já percorrem hoje.
 */

import { attributionFields } from './attribution';
import { isValidBrMobile } from './phone';

const WEBHOOK_URL = import.meta.env.VITE_LEAD_WEBHOOK_URL as string | undefined;

export type LeadPayload = {
  nome: string;
  whatsapp: string;
  protocolo: string;
  mensagem: string;
  /** Campo-armadilha: fica escondido, então só um robô preenche. */
  website: string;
};

/**
 * `duplicate`: o CRM já tinha esse telefone (últimos 30 dias) e só anotou o reenvio. Quem
 * chama NÃO deve disparar o `Lead` do Meta de novo.
 */
export type LeadResult = { ok: true; duplicate: boolean; id?: string } | { ok: false; reason: "spam" | "config" | "network" | "phone" };

async function readSaved(res: Response): Promise<{ duplicate: boolean; id?: string }> {
  try {
    const body = (await res.json()) as { duplicate?: unknown; id?: unknown };
    return { duplicate: body.duplicate === true, id: typeof body.id === "string" ? body.id : undefined };
  } catch {
    return { duplicate: false };
  }
}

/**
 * Avisa o CRM que a pessoa tocou no botão do WhatsApp, para ele procurar a mensagem dela.
 * É a mensagem que vira `Lead` no Meta. Vai como texto puro de propósito: JSON faria o
 * navegador perguntar antes (preflight), e não dá tempo quando o WhatsApp abre por cima.
 */
export function confirmOnWhatsApp(leadId: string): void {
  if (!WEBHOOK_URL) return;
  void fetch(`${WEBHOOK_URL}/confirm`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ id: leadId }),
    keepalive: true,
  }).catch(() => {}); // sem rede agora: a varredura diária do CRM encontra
}

/**
 * Os rótulos vão em português porque é assim que o CRM os reconhece: ele normaliza a chave
 * e compara com a lista de apelidos em `form-leads/mapping.ts` ("nome completo" → name,
 * "whatsapp" → phone). Renomear uma chave aqui faz o campo cair só no `raw`, sem erro
 * nenhum — o lead entra, mas com a coluna vazia no quadro.
 */
export async function submitLead(payload: LeadPayload): Promise<LeadResult> {
  // Robô que preencheu a armadilha: respondemos sucesso e não enviamos nada, para ele não
  // ficar tentando outra vez com outro preenchimento. `duplicate: true` para o quiz também
  // não disparar o `Lead` de um robô.
  if (payload.website.trim() !== "") return { ok: true, duplicate: true };
  if (!isValidBrMobile(payload.whatsapp)) return { ok: false, reason: "phone" };

  if (!WEBHOOK_URL) return { ok: false, reason: "config" };

  try {
    const res = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "site_form",
        protocolo: payload.protocolo,
        "Nome completo": payload.nome,
        WhatsApp: payload.whatsapp,
        "Nome do formulário": "Site — formulário de contato",
        "Protocolo de interesse": payload.protocolo,
        Mensagem: payload.mensagem,
        ...attributionFields(),
        submitted_at: new Date().toISOString(),
      }),
    });
    return res.ok ? { ok: true, ...(await readSaved(res)) } : { ok: false, reason: "network" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type QuizLeadPayload = {
  nome: string;
  whatsapp: string;
  protocolo: string;
  /** "quente" ou "fria" — o CRM guarda em `raw`, e é por ele que a equipe prioriza. */
  qualificacao: string;
  /** Cada resposta do quiz, já com o texto que a pessoa viu, rótulo → resposta. */
  respostas: Record<string, string>;
  website: string;
  /** Qual dos quizzes: aparece no CRM como "Nome do formulário". */
  formulario?: string;
  /** O `Lead` do Meta espera a mensagem no WhatsApp, em vez de sair no fim do quiz. */
  confirmaNoWhatsApp?: boolean;
};

/**
 * Envio do quiz de qualificação (/avaliacao). Mesmo webhook do formulário de contato, com
 * `source: "site_quiz"`. As respostas vão como colunas soltas: o CRM não reconhece esses
 * rótulos, e por isso mesmo guarda cada um em `raw`, onde a equipe lê.
 */
export async function submitQuizLead(payload: QuizLeadPayload): Promise<LeadResult> {
  if (payload.website.trim() !== "") return { ok: true, duplicate: true };
  if (!isValidBrMobile(payload.whatsapp)) return { ok: false, reason: "phone" };

  if (!WEBHOOK_URL) return { ok: false, reason: "config" };

  try {
    const res = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "site_quiz",
        protocolo: payload.protocolo,
        "Nome completo": payload.nome,
        WhatsApp: payload.whatsapp,
        "Nome do formulário": payload.formulario ?? "Site — quiz de avaliação",
        "Protocolo de interesse": payload.protocolo,
        Qualificação: payload.qualificacao,
        ...payload.respostas,
        ...(payload.confirmaNoWhatsApp ? { Confirmação: "whatsapp" } : {}),
        ...attributionFields(),
        submitted_at: new Date().toISOString(),
      }),
    });
    return res.ok ? { ok: true, ...(await readSaved(res)) } : { ok: false, reason: "network" };
  } catch {
    return { ok: false, reason: "network" };
  }
}
