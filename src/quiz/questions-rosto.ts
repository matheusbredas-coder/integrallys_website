import {
  Battery,
  BatteryFull,
  BatteryLow,
  CalendarHeart,
  PartyPopper,
  Search,
  ShieldCheck,
  Smile,
  Sparkles,
  Sun,
  Syringe,
  ThumbsDown,
  ThumbsUp,
  Wallet,
  Zap,
} from 'lucide-react';
import type { CityId } from './grande-vitoria-map';
import type { Option, Semanal } from './questions';
import testaImg from '../assets/images/quiz/testa.jpg';
import glabelaImg from '../assets/images/quiz/glabela.jpg';
import olhosImg from '../assets/images/quiz/olhos.jpg';
import narizImg from '../assets/images/quiz/nariz.jpg';

/**
 * Quiz do rosto (/avaliacao-rosto), para os anúncios de toxina. Mesma ideia do quiz do corpo,
 * mas sem a pergunta de quanto a pessoa quer investir (decisão do Matheus, 27/10): o preço
 * da toxina é conhecido, e quem chega aqui já veio de um anúncio de rosto.
 */

/** As 4 áreas do pacote de toxina. Fotos escolhidas pelo Matheus (27/10). */
export type AreaRosto = 'testa' | 'glabela' | 'olhos' | 'nariz';
export const AREAS_ROSTO: Option<AreaRosto>[] = [
  { value: 'testa', label: 'Linhas da testa', image: testaImg, photo: true },
  { value: 'glabela', label: 'Entre as sobrancelhas', image: glabelaImg, photo: true },
  { value: 'olhos', label: 'Ao redor dos olhos', image: olhosImg, photo: true },
  { value: 'nariz', label: 'Linhas do nariz', image: narizImg, photo: true },
];

export type JaFez = 'sim' | 'nao';
export const JA_FEZ: Option<JaFez>[] = [
  { value: 'sim', label: 'Sim, já fiz', icon: ThumbsUp },
  { value: 'nao', label: 'Nunca fiz', icon: ThumbsDown },
];

/** Só para quem nunca fez toxina. Dá para marcar mais de uma. */
export type Barreira = 'artificial' | 'agulha' | 'confianca' | 'preco' | 'oportunidade';
export const BARREIRAS: Option<Barreira>[] = [
  { value: 'artificial', label: 'Medo de ficar artificial', icon: Smile },
  { value: 'agulha', label: 'Medo da agulha', icon: Syringe },
  { value: 'confianca', label: 'Não sabia em quem confiar', icon: ShieldCheck },
  { value: 'preco', label: 'O preço', icon: Wallet },
  { value: 'oportunidade', label: 'Só faltava a oportunidade', icon: Sparkles },
];

/** Só para quem já fez toxina. */
export type Tempo = 'menos4' | '4a6' | 'mais6';
export const TEMPOS: Option<Tempo>[] = [
  { value: 'menos4', label: 'Menos de 4 meses', icon: BatteryFull },
  { value: '4a6', label: 'De 4 a 6 meses', icon: BatteryLow },
  { value: 'mais6', label: 'Mais de 6 meses', icon: Battery },
];

export type DataAlvo = 'reveillon' | 'carnaval' | 'evento' | 'quantoAntes' | 'pesquisando';
export const DATAS: Option<DataAlvo>[] = [
  { value: 'reveillon', label: 'Réveillon', icon: PartyPopper },
  { value: 'carnaval', label: 'Carnaval', icon: Sun },
  { value: 'evento', label: 'Um evento meu', icon: CalendarHeart },
  { value: 'quantoAntes', label: 'O quanto antes', icon: Zap },
  { value: 'pesquisando', label: 'Só estou pesquisando', icon: Search },
];

/**
 * A urgência do quiz é a conta de verdade: o efeito completo leva cerca de 15 dias (o Pedro
 * precisa confirmar). Passou do prazo, a opção some sozinha da pergunta. Festas novas: some aqui.
 */
export const DIAS_EFEITO = 15;
const FESTAS: Partial<Record<DataAlvo, { nome: string; dia: string }>> = {
  reveillon: { nome: 'o Réveillon', dia: '2026-12-31' },
  carnaval: { nome: 'o Carnaval', dia: '2027-02-06' },
};

const DIA_MS = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const hojeBR = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
export const somaDias = (iso: string, n: number) => new Date(utc(iso) + n * DIA_MS).toISOString().slice(0, 10);
export const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const diaLongo = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(utc(iso)));

export type Prazo = { nome: string; dia: string; aplicarAte: string; faltam: number };

/** Até quando aplicar para estar pronta na festa. `null` = sem festa, ou o prazo já passou. */
export function prazoDe(data: DataAlvo | undefined, now = new Date()): Prazo | null {
  const festa = data && FESTAS[data];
  if (!festa) return null;
  const aplicarAte = somaDias(festa.dia, -DIAS_EFEITO);
  const faltam = Math.round((utc(aplicarAte) - utc(hojeBR(now))) / DIA_MS);
  return faltam < 0 ? null : { ...festa, aplicarAte, faltam };
}

export const datasAbertas = (now = new Date()) => DATAS.filter((o) => !FESTAS[o.value] || prazoDe(o.value, now));

export const faltamTexto = (n: number) => (n === 0 ? 'É hoje' : n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`);

export type RostoAnswers = {
  areas: AreaRosto[];
  jaFez?: JaFez;
  barreiras: Barreira[];
  tempo?: Tempo;
  /** `null` = tocou em "Moro em outra cidade". */
  cidade?: CityId | null;
  semanal?: Semanal;
  data?: DataAlvo;
};

export type RostoTier = 'quente' | 'fria qualificada';

/**
 * Sem a pergunta do orçamento, ninguém que chega ao contato é "fria". Não decide mais o `Lead`
 * do Meta: ele sai quando a pessoa escreve no WhatsApp. "Só estou pesquisando" vira "fria qualificada", igual ao quiz do corpo, para a
 * equipe saber que não é para hoje.
 */
export function rostoTierOf(a: RostoAnswers): RostoTier {
  return a.data === 'pesquisando' ? 'fria qualificada' : 'quente';
}

/** O protocolo facial que já existe no site. Não dizer "Botox": é marca de remédio de receita. */
export const ROSTO_PROTOCOL = { slug: 'rejuvenescimento-facial', name: 'Rejuvenescimento Facial' } as const;
