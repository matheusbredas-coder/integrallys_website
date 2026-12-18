/**
 * As páginas do quiz do rosto que não perguntam nada: explicam a resposta que a pessoa acabou
 * de dar (resposta, janela) e, no fim, juntam tudo no resultado dela.
 *
 * Texto de saúde: o Pedro revisa antes de publicar. Não prometer resultado nem "sem dor".
 */
import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { CalendarClock, LockKeyhole, MapPin, ScanFace, Star } from 'lucide-react';
import pedroImg from '../assets/images/quiz/pedro.jpg';
import { labelOf } from './questions';
import {
  AREAS_ROSTO,
  BARREIRAS,
  DIAS_EFEITO,
  TEMPOS,
  diaCurto,
  diaLongo,
  faltamTexto,
  hojeBR,
  somaDias,
  type Barreira,
  type DataAlvo,
  type Prazo,
  type RostoAnswers,
  type Tempo,
} from './questions-rosto';
import { ContinueButton } from './ui';

// ─── Esqueleto ──────────────────────────────────────────────────────────────────────────────

function Insight({ eyebrow, title, visual, text, note, onNext }: {
  eyebrow: string;
  title: string;
  visual: ReactNode;
  text: ReactNode;
  note?: string;
  onNext: () => void;
}) {
  return (
    <div className="mx-auto flex h-full min-h-0 max-w-lg flex-col justify-center-safe gap-[clamp(0.85rem,2.6dvh,1.75rem)] text-center">
      <div className="shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-brand-gold">{eyebrow}</span>
        <h2 className="mt-1.5 font-serif text-[1.6rem] font-bold leading-tight tracking-tight text-brand-accent sm:text-3xl">{title}</h2>
      </div>
      <div className="shrink-0">{visual}</div>
      <p className="shrink-0 leading-normal text-slate-700 [@media(max-height:700px)]:text-sm">{text}</p>
      <div className="flex shrink-0 flex-col items-center gap-2.5">
        <ContinueButton onClick={onNext} />
        {note && <p className="text-xs leading-snug text-brand-muted">{note}</p>}
      </div>
    </div>
  );
}

/** Três fases lado a lado, com a da pessoa em destaque. */
function Stages({ items, current }: { items: { key: string; label: string; visual: ReactNode }[]; current: number }) {
  return (
    <ol className="relative grid grid-cols-3 pt-9">
      <span className="absolute left-[17%] right-[17%] top-[calc(2.25rem+clamp(2rem,5dvh,2.75rem))] h-px bg-slate-200" />
      {items.map((item, i) => {
        const on = i === current;
        return (
          <li key={item.key} className="relative flex flex-col items-center gap-2.5" aria-current={on ? 'step' : undefined}>
            {on && (
              <motion.span
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35 }}
                className="absolute -top-9 whitespace-nowrap rounded-full bg-brand-accent px-3 py-1 text-xs font-semibold text-white"
              >
                Você está aqui
              </motion.span>
            )}
            <span className={`rounded-full transition-all ${on ? 'ring-4 ring-brand-gold' : 'opacity-60 ring-1 ring-slate-200'}`}>{item.visual}</span>
            <span className={`px-1 text-sm leading-tight ${on ? 'font-semibold text-brand-accent' : 'text-brand-muted'}`}>{item.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

const STAGE_SIZE = 'size-[clamp(4rem,10dvh,5.5rem)]';

// ─── A resposta ao que a segurava ───────────────────────────────────────────────────────────

function PedroCard() {
  return (
    <div className="mx-auto flex flex-col items-center gap-3 sm:gap-2">
      <img src={pedroImg} alt="" className="size-[clamp(6rem,16dvh,8.5rem)] rounded-full sm:size-[clamp(5rem,12dvh,7.5rem)] object-cover ring-4 ring-brand-gold/40" />
      <p className="leading-tight">
        <span className="block font-serif text-lg font-bold text-brand-accent">Pedro Bellumat</span>
        <span className="text-sm text-brand-muted">Farmacêutico, pós-graduado em saúde estética</span>
      </p>
      {/* Os mesmos números que já estão na página inicial do site. */}
      <div className="flex items-center gap-3 text-sm font-medium text-brand-accent">
        <span className="inline-flex items-center gap-1.5">
          <Star size={16} className="fill-brand-gold text-brand-gold" /> 5,0 no Google
        </span>
        <span className="h-4 w-px bg-slate-200" />
        <span>+2.000 atendidos</span>
      </div>
    </div>
  );
}

/** `curto` é a resposta na lista, quando ela marcou mais de uma. */
const BARREIRA_TEXTO: Record<Barreira, { title: string; text: string; curto?: string }> = {
  artificial: {
    title: 'O rosto continua sendo o seu',
    text: 'O aspecto congelado costuma vir de dose demais ou do ponto errado. Por isso o Pedro olha como o seu rosto se mexe antes de decidir onde e quanto aplicar.',
    curto: 'O Pedro olha como o seu rosto se mexe antes de decidir onde e quanto aplicar.',
  },
  agulha: {
    title: 'Muita gente chega com medo da agulha',
    text: 'A agulha é bem fina e a aplicação leva poucos minutos. O Pedro explica cada passo antes de começar e vai no seu ritmo.',
    curto: 'A agulha é bem fina, e a aplicação leva poucos minutos.',
  },
  confianca: {
    title: 'Este é quem vai cuidar do seu rosto',
    text: 'É o próprio Pedro quem avalia e quem aplica. Você conversa com ele, tira as dúvidas e só depois decide.',
    curto: 'É o próprio Pedro quem avalia e quem aplica.',
  },
  preco: {
    title: 'Aqui você paga 2 áreas e leva 4',
    text: 'Testa, entre as sobrancelhas, olhos e nariz na mesma sessão, parcelado. Faltam só 2 perguntas para ver o seu valor.',
    curto: 'Você paga 2 áreas e leva 4, parcelado.',
  },
  oportunidade: {
    title: 'Então a oportunidade é esta',
    text: 'No fim do quiz você libera o Pague 2, leve 4. E é o próprio Pedro quem avalia e quem aplica.',
  },
};

const TEMPO_TEXTO: Record<Tempo, { title: string; text: string }> = {
  menos4: {
    title: 'O seu efeito ainda pode estar ativo',
    text: 'A toxina costuma durar de 3 a 6 meses. Na avaliação, o Pedro diz se já vale reaplicar ou se é melhor esperar um pouco.',
  },
  '4a6': {
    title: 'O seu efeito deve estar acabando',
    text: 'A toxina costuma durar de 3 a 6 meses. Nessa fase o músculo volta a se mexer, e as linhas voltam aos poucos.',
  },
  mais6: {
    title: 'O efeito já deve ter passado',
    text: 'A toxina costuma durar de 3 a 6 meses. Depois disso o músculo volta a dobrar a pele como antes da aplicação.',
  },
};
const TEMPO_FASE: Record<Tempo, string> = { menos4: 'Efeito ativo', '4a6': 'Acabando', mais6: 'Já passou' };

export function RespostaInsight({ tempo, barreiras, onNext }: { tempo?: Tempo; barreiras: Barreira[]; onNext: () => void }) {
  if (tempo) {
    return (
      <Insight
        eyebrow="O efeito hoje"
        title={TEMPO_TEXTO[tempo].title}
        visual={
          <Stages
            current={TEMPOS.findIndex((t) => t.value === tempo)}
            items={TEMPOS.map(({ value, icon: Icon }) => ({
              key: value,
              label: TEMPO_FASE[value],
              visual: (
                <span className={`flex items-center justify-center rounded-full bg-brand-beige ${STAGE_SIZE}`}>
                  {Icon && <Icon strokeWidth={1.5} className="size-1/2 text-brand-accent" />}
                </span>
              ),
            }))}
          />
        }
        text={TEMPO_TEXTO[tempo].text}
        onNext={onNext}
      />
    );
  }
  // "Só faltava a oportunidade" não é um medo: só ganha página própria se for a única marcada.
  const medos = BARREIRAS.filter((b) => b.value !== 'oportunidade' && barreiras.includes(b.value));
  if (medos.length > 1) {
    return (
      <Insight
        eyebrow="Para você ficar tranquila"
        title="Uma resposta para cada ponto"
        visual={
          <ul className="grid gap-x-6 gap-y-[clamp(0.6rem,1.8dvh,1.1rem)] text-left [@media(max-height:700px)]:text-sm">
            {medos.map(({ value, label, icon: Icon }) => (
              <li key={value} className="flex items-start gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-gold/15">
                  {Icon && <Icon size={19} strokeWidth={1.6} className="text-brand-accent" />}
                </span>
                <span className="leading-snug">
                  <strong className="block font-semibold text-brand-accent">{label}</strong>
                  <span className="text-[0.94em] text-slate-700">{BARREIRA_TEXTO[value].curto}</span>
                </span>
              </li>
            ))}
          </ul>
        }
        text={
          <span className="flex items-center justify-center gap-3 text-left">
            <img src={pedroImg} alt="" className="size-12 rounded-full object-cover ring-2 ring-brand-gold/40" />
            <span className="text-sm leading-tight">
              <strong className="block font-semibold text-brand-accent">Pedro Bellumat, farmacêutico</strong>
              <span className="text-brand-muted">5,0 no Google · +2.000 atendidos</span>
            </span>
          </span>
        }
        onNext={onNext}
      />
    );
  }
  const barreira = medos[0]?.value ?? 'oportunidade';
  return (
    <Insight
      eyebrow="Para você ficar tranquila"
      title={BARREIRA_TEXTO[barreira].title}
      visual={<PedroCard />}
      text={BARREIRA_TEXTO[barreira].text}
      onNext={onNext}
    />
  );
}

// ─── O prazo ────────────────────────────────────────────────────────────────────────────────

function DateCard({ label, big, small }: { label: string; big: string; small?: string }) {
  return (
    <div className="rounded-3xl bg-brand-accent px-6 py-[clamp(1rem,3dvh,1.75rem)] text-white">
      <span className="text-sm text-white/75">{label}</span>
      <p className="mt-1 font-serif text-[clamp(1.9rem,8.5vw,2.75rem)] font-bold leading-tight">{big}</p>
      {small && <span className="mt-2 inline-block rounded-full bg-brand-gold px-3.5 py-1 text-sm font-bold text-brand-accent">{small}</span>}
    </div>
  );
}

function Timeline({ points }: { points: [string, string][] }) {
  return (
    <ol className="relative mt-[clamp(1rem,2.5dvh,1.5rem)] grid grid-cols-3">
      <span className="absolute left-[17%] right-[17%] top-[0.4rem] h-0.5 bg-slate-200" />
      {points.map(([when, what], i) => (
        <li key={what} className="relative flex flex-col items-center gap-1.5">
          <span className={`size-3.5 rounded-full ring-4 ring-white ${i === 1 ? 'bg-brand-gold' : 'bg-brand-accent'}`} />
          <span className="text-sm leading-tight">
            <strong className="block font-semibold tabular-nums text-brand-accent">{when}</strong>
            <span className="text-brand-muted">{what}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function JanelaInsight({ data, prazo, onNext }: { data?: DataAlvo; prazo: Prazo | null; onNext: () => void }) {
  if (prazo) {
    const festa = prazo.nome.replace(/^o /, '');
    return (
      <Insight
        eyebrow="O seu prazo"
        title={`Dá tempo de estar pronta para ${prazo.nome}`}
        visual={
          <>
            <DateCard label="Aplique até" big={diaLongo(prazo.aplicarAte)} small={faltamTexto(prazo.faltam)} />
            <Timeline points={[['Hoje', 'Quiz'], [diaCurto(prazo.aplicarAte), 'Aplicação'], [diaCurto(prazo.dia), festa]]} />
          </>
        }
        text={`O efeito completo leva cerca de ${DIAS_EFEITO} dias. Quem aplica depois dessa data pode chegar lá com o resultado pela metade.`}
        onNext={onNext}
      />
    );
  }
  if (data === 'evento') {
    return (
      <Insight
        eyebrow="O seu prazo"
        title="Para o Réveillon, aplique o quanto antes"
        visual={<DateCard label="Aplicando nos próximos dias, efeito completo perto de" big={diaLongo(somaDias(hojeBR(), DIAS_EFEITO + 2))} />}
        text={`As primeiras mudanças costumam aparecer em poucos dias. O efeito completo leva cerca de ${DIAS_EFEITO}, então cada dia conta.`}
        onNext={onNext}
      />
    );
  }
  return (
    <Insight
      eyebrow="O seu prazo"
      title="Quanto antes aplicar, antes aparece"
      visual={<DateCard label="Aplicando nos próximos dias, efeito completo perto de" big={diaLongo(somaDias(hojeBR(), DIAS_EFEITO + 2))} />}
      text={`As primeiras mudanças costumam aparecer em poucos dias. O efeito completo leva cerca de ${DIAS_EFEITO}.`}
      onNext={onNext}
    />
  );
}

// ─── O resultado ─────────────────────────────────────────────────────────────────────────────────

export function MapaResultado({ answers, prazo, onNext }: { answers: RostoAnswers; prazo: Prazo | null; onNext: () => void }) {
  const { areas, data } = answers;
  const quando = prazo
    ? `Aplicar até ${diaCurto(prazo.aplicarAte)} (${faltamTexto(prazo.faltam).toLowerCase()})`
    : data === 'evento'
      ? 'Aplicar o quanto antes, para o Réveillon'
      : data === 'quantoAntes'
        ? 'Aplicar nos próximos dias'
        : 'Aplicar quando você decidir';
  const linhas: [typeof MapPin, string][] = [
    [ScanFace, areas.map((v) => labelOf(AREAS_ROSTO, v)).join(', ')],
    [CalendarClock, quando],
  ];
  return (
    <div className="mx-auto flex h-full min-h-0 max-w-lg flex-col justify-center-safe gap-[clamp(1rem,3.5dvh,2.5rem)]">
      <h2 className="shrink-0 text-center font-serif text-[1.6rem] font-bold leading-tight tracking-tight text-brand-accent sm:text-3xl">
        O seu resultado está pronto
      </h2>
      <ul className="shrink-0 divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
        {linhas.map(([Icon, texto]) => (
          <li key={texto} className="flex items-center gap-3 px-4 py-[clamp(0.75rem,2dvh,1.1rem)] font-medium leading-snug text-slate-900">
            <Icon size={18} className="shrink-0 text-brand-gold" /> {texto}
          </li>
        ))}
        <li className="flex items-center gap-3 rounded-b-2xl bg-brand-accent px-4 py-[clamp(0.85rem,2.2dvh,1.2rem)] font-medium text-white sm:text-base">
          <LockKeyhole size={18} className="shrink-0 text-brand-gold" />
          <span className="flex-1">Pague 2, leve 4</span>
          <span aria-label="valor bloqueado" className="select-none blur-[5px]">
            10x R$ 00
          </span>
        </li>
      </ul>
      <div className="flex shrink-0 justify-center">
        <ContinueButton onClick={onNext}>Ver minha condição</ContinueButton>
      </div>
    </div>
  );
}
