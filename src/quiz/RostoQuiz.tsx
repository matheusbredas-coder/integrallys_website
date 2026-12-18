import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarClock, CheckCircle, MapPin } from 'lucide-react';
import heroImg from '../assets/images/hero.jpg';
import antesImg from '../assets/images/quiz/rosto-antes.jpg';
import depoisImg from '../assets/images/quiz/rosto-depois.jpg';
import { trackEvent } from '../lib/analytics';
import { identifyPixelUser, trackPixelCustom } from '../lib/pixel';
import { markSentFromThisBrowser } from '../lib/leadOnce';
import { confirmOnWhatsApp, submitQuizLead } from '../lib/lead';
import { CityMap } from './CityMap';
import { IN_AREA, labelOf } from './questions';
import {
  AREAS_ROSTO,
  BARREIRAS,
  DATAS,
  JA_FEZ,
  ROSTO_PROTOCOL,
  TEMPOS,
  datasAbertas,
  diaCurto,
  prazoDe,
  rostoTierOf,
  type Prazo,
  type RostoAnswers,
} from './questions-rosto';
import { JanelaInsight, MapaResultado, RespostaInsight } from './rosto-insights';
import {
  SEMANAL,
  ContactForm,
  Cover,
  Ending,
  Question,
  QuizShell,
  SemanalQuestion,
  WhatsAppEnding,
  cityName,
  contactCheck,
  devStart,
  toggle,
  type Contact,
} from './shared';
import { OptionCircle, OptionGrid, OptionRow } from './ui';

type Screen =
  | 'capa'
  | 'areas'
  | 'jaFez'
  | 'barreira'
  | 'tempo'
  | 'resposta'
  | 'cidade'
  | 'semanal'
  | 'data'
  | 'janela'
  | 'mapa'
  | 'contato'
  | 'fimQuente'
  | 'fimFora';

const STEP_LABELS = ['Objetivo', 'Experiência', 'Sobre você', 'Cidade', 'Data', 'Contato'];

/** Número da etapa no topo. As páginas sem pergunta ficam na etapa da resposta que explicam. */
const STEP_OF: Partial<Record<Screen, number>> = {
  areas: 1,
  jaFez: 2,
  barreira: 3,
  tempo: 3,
  resposta: 3,
  cidade: 4,
  semanal: 4,
  data: 5,
  janela: 5,
  mapa: 6,
  contato: 6,
};

/** Só no localhost: pular direto para uma tela precisa de respostas para ela mostrar. */
const DEV_ANSWERS: RostoAnswers = {
  areas: ['testa', 'olhos'],
  jaFez: 'nao',
  barreiras: ['agulha'],
  cidade: 'vila-velha',
  data: 'reveillon',
};

/** O tempo de ver a resposta marcada antes de a tela andar sozinha. */
const ADVANCE_MS = 300;

/** Separa este quiz do quiz do corpo no GA4 e nos eventos próprios do Pixel. */
const QUIZ = 'rosto';

export function RostoQuiz() {
  const [history, setHistory] = useState<Screen[]>(() => {
    const dev = devStart<Screen>();
    return dev ? ['capa', dev.screen] : ['capa'];
  });
  const screen = history[history.length - 1];
  const [answers, setAnswers] = useState<RostoAnswers>(() => (devStart() ? DEV_ANSWERS : { areas: [], barreiras: [] }));
  const [contact, setContact] = useState<Contact>(() => ({ nome: devStart()?.nome ?? '', whatsapp: '', website: '' }));
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');
  const [leadId, setLeadId] = useState<string | undefined>();
  const tapped = useRef(false);

  // Só anda se a tela que pediu ainda é a atual: um toque duplo, ou um toque na tela que está
  // saindo, não pula uma pergunta.
  const go = (next: Screen) => setHistory((h) => (h[h.length - 1] === screen ? [...h, next] : h));
  const back = () => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
  const set = <K extends keyof RostoAnswers>(key: K, value: RostoAnswers[K]) => setAnswers((a) => ({ ...a, [key]: value }));
  /** Pergunta de uma resposta só: tocar marca e já avança. */
  const choose = <K extends keyof RostoAnswers>(key: K, value: RostoAnswers[K], next: Screen) => {
    set(key, value);
    setTimeout(() => go(next), ADVANCE_MS);
  };

  // Uma tela vista = um evento no GA4: é o que mostra em qual pergunta as pessoas desistem.
  useEffect(() => {
    trackEvent('quiz_step', { step: screen, quiz: QUIZ });
  }, [screen]);

  // Voltou do WhatsApp: agora a mensagem provavelmente já foi. O aviso do toque pode ter se
  // perdido, ou a pessoa demorou mais para enviar do que o CRM espera.
  useEffect(() => {
    if (!leadId) return;
    const onBack = () => {
      if (document.visibilityState === 'visible' && tapped.current) confirmOnWhatsApp(leadId);
    };
    document.addEventListener('visibilitychange', onBack);
    return () => document.removeEventListener('visibilitychange', onBack);
  }, [leadId]);

  const onWhatsAppTap = () => {
    tapped.current = true;
    trackEvent('quiz_whatsapp', { quiz: QUIZ });
    trackPixelCustom('QuizWhatsApp', { quiz: QUIZ });
    if (leadId) confirmOnWhatsApp(leadId);
  };

  const step = STEP_OF[screen];

  const afterCidade = () => go(answers.cidade && IN_AREA.has(answers.cidade) ? 'data' : 'semanal');

  const afterSemanal = () => {
    if (answers.semanal === 'sim') return go('data');
    trackPixelCustom('QuizForaDaArea', { cidade: cityName(answers.cidade), quiz: QUIZ });
    trackEvent('quiz_fora_da_area', { cidade: cityName(answers.cidade), quiz: QUIZ });
    go('fimFora');
  };

  const { phoneDigits, contactValid } = contactCheck(contact);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactValid || status === 'sending') return;
    setStatus('sending');

    const tier = rostoTierOf(answers);
    const result = await submitQuizLead({
      nome: contact.nome.trim(),
      whatsapp: contact.whatsapp,
      protocolo: ROSTO_PROTOCOL.slug,
      qualificacao: tier,
      website: contact.website,
      formulario: 'Site — quiz de rosto',
      confirmaNoWhatsApp: true,
      respostas: {
        Tratamento: 'Toxina botulínica',
        'O que mais incomoda': answers.areas.map((v) => labelOf(AREAS_ROSTO, v)).join(', '),
        // ATENÇÃO: o CRM só guarda os rótulos da lista dele (form-leads/site-lead.ts). Os três
        // novos precisam entrar lá ANTES de publicar, senão a resposta some sem erro.
        'Já fez toxina': labelOf(JA_FEZ, answers.jaFez),
        'O que impediu até hoje': answers.jaFez === 'nao' ? answers.barreiras.map((v) => labelOf(BARREIRAS, v)).join(', ') : '',
        'Última aplicação': answers.jaFez === 'sim' ? labelOf(TEMPOS, answers.tempo) : '',
        Cidade: cityName(answers.cidade),
        'Consegue vir à clínica': answers.semanal ? labelOf(SEMANAL, answers.semanal) : 'Mora na área',
        'Quando quer começar': labelOf(DATAS, answers.data),
      },
    });

    // No localhost não há CRM configurado: mostra a tela final sem enviar nada.
    if (import.meta.env.DEV && 'reason' in result && result.reason === 'config') {
      setStatus('idle');
      return setHistory((h) => [...h, 'fimQuente']);
    }

    if (!result.ok) {
      // A lead não pode morrer aqui: o erro oferece o WhatsApp da clínica.
      setStatus('error');
      return;
    }

    trackEvent('generate_lead', { method: 'quiz', quiz: QUIZ, qualificacao: tier, protocolo: ROSTO_PROTOCOL.slug, repetida: result.duplicate });
    // O `Lead` NÃO sai daqui: terminar o quiz não é mais o que a campanha procura. Ele sai do
    // CRM quando a mensagem dela chega no WhatsApp (features/quiz-confirm). `QuizCompleto` é
    // só para relatório e público.
    markSentFromThisBrowser();
    identifyPixelUser({
      phone: phoneDigits,
      name: contact.nome,
      city: answers.cidade && IN_AREA.has(answers.cidade) ? cityName(answers.cidade) : undefined,
    });
    trackPixelCustom('QuizCompleto', { quiz: QUIZ });
    setLeadId(result.id);
    // Direto, sem o `go`: a lead já foi gravada, então termina mesmo se ela tocou em Voltar.
    setHistory((h) => [...h, 'fimQuente']);
    setStatus('idle');
  };

  const prazo = prazoDe(answers.data);
  const firstName = contact.nome.trim().split(/\s+/)[0] ?? '';

  const body = (() => {
    switch (screen) {
      case 'capa':
        return (
          <Cover
            image={heroImg}
            imageClassName="object-[75%_center]"
            title="Descubra o tratamento ideal para o seu rosto"
            text="Responda 6 perguntas rápidas e receba o seu resultado, com uma oferta exclusiva."
            onStart={() => go('areas')}
          />
        );

      case 'areas':
        return (
          <Question
            title="O que mais te incomoda no rosto?"
            hint="Você pode selecionar mais de uma opção."
            disabled={answers.areas.length === 0}
            onNext={() => go('jaFez')}
          >
            <OptionGrid>
              {AREAS_ROSTO.map((o) => (
                <OptionCircle
                  key={o.value}
                  option={o}
                  selected={answers.areas.includes(o.value)}
                  onClick={() => set('areas', toggle(answers.areas, o.value))}
                />
              ))}
            </OptionGrid>
          </Question>
        );

      case 'jaFez':
        return (
          <Question title="Você já fez aplicação de toxina botulínica?">
            <OptionGrid>
              {JA_FEZ.map((o) => (
                <OptionCircle
                  key={o.value}
                  option={o}
                  selected={answers.jaFez === o.value}
                  onClick={() => choose('jaFez', o.value, o.value === 'sim' ? 'tempo' : 'barreira')}
                />
              ))}
            </OptionGrid>
          </Question>
        );

      case 'barreira':
        return (
          <Question
            title="O que te impediu até hoje?"
            hint="Você pode selecionar mais de uma opção."
            disabled={answers.barreiras.length === 0}
            onNext={() => go('resposta')}
          >
            <div className="grid w-full max-w-md gap-[clamp(0.4rem,1.2dvh,0.7rem)] sm:max-w-2xl sm:grid-cols-2">
              {BARREIRAS.map((o) => (
                <OptionRow
                  key={o.value}
                  multi
                  option={o}
                  selected={answers.barreiras.includes(o.value)}
                  onClick={() => set('barreiras', toggle(answers.barreiras, o.value))}
                />
              ))}
            </div>
          </Question>
        );

      case 'tempo':
        return (
          <Question title="Faz quanto tempo da última aplicação?">
            <div className="flex w-full max-w-md flex-col gap-[clamp(0.5rem,1.6dvh,0.9rem)]">
              {TEMPOS.map((o) => (
                <OptionRow key={o.value} option={o} selected={answers.tempo === o.value} onClick={() => choose('tempo', o.value, 'resposta')} />
              ))}
            </div>
          </Question>
        );

      case 'resposta':
        return (
          <RespostaInsight
            tempo={answers.jaFez === 'sim' ? answers.tempo : undefined}
            barreiras={answers.barreiras}
            onNext={() => go('cidade')}
          />
        );

      case 'cidade':
        return (
          <Question
            title="Clique na cidade onde você mora"
            hint="Escolha uma das cidades no mapa para continuar."
            disabled={!answers.cidade}
            onNext={afterCidade}
            fill
            note={
              answers.cidade ? (
                <span>
                  Você mora em <strong className="text-brand-accent">{cityName(answers.cidade)}</strong>?
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    set('cidade', null);
                    go('semanal');
                  }}
                  className="font-semibold text-brand-accent underline decoration-brand-gold decoration-2 underline-offset-4"
                >
                  Moro em outra cidade
                </button>
              )
            }
          >
            <div className="h-full w-full max-w-md md:h-[44dvh]">
              <CityMap selected={answers.cidade} onSelect={(id) => set('cidade', id)} />
            </div>
          </Question>
        );

      case 'semanal':
        return (
          <SemanalQuestion
            title="Você conseguiria vir até a clínica, em Vila Velha?"
            hint="A aplicação é feita na clínica da Praia da Costa."
            value={answers.semanal}
            onChange={(v) => set('semanal', v)}
            onNext={afterSemanal}
          />
        );

      case 'data':
        return (
          <Question title="Até quando você precisa ver resultados?">
            <div className="flex w-full max-w-md flex-col gap-[clamp(0.4rem,1.2dvh,0.7rem)]">
              {datasAbertas().map((o) => (
                <OptionRow
                  key={o.value}
                  option={o}
                  selected={answers.data === o.value}
                  onClick={() => choose('data', o.value, o.value === 'pesquisando' ? 'mapa' : 'janela')}
                />
              ))}
            </div>
          </Question>
        );

      case 'janela':
        return <JanelaInsight data={answers.data} prazo={prazo} onNext={() => go('mapa')} />;

      case 'mapa':
        return <MapaResultado answers={answers} prazo={prazo} onNext={() => go('contato')} />;

      case 'contato':
        return (
          <ContactForm
            contact={contact}
            setContact={setContact}
            status={status}
            onSubmit={submit}
            badge="Falta pouco"
            offer={<RostoOffer prazo={prazo} />}
            submitLabel="Liberar minha condição"
            whatsappMessage="Olá! Fiz o quiz do rosto no site e quero saber da promoção deste mês."
          />
        );

      case 'fimQuente':
        return (
          <WhatsAppEnding
            icon={<CheckCircle size={34} />}
            firstName={firstName}
            intro={
              <>
                O seu <strong className="font-semibold text-brand-accent">Pague 2, leve 4</strong> está liberado: as 4 áreas em{' '}
                <strong className="font-semibold text-brand-accent">até 10x de R$95</strong>. Mande a mensagem para a clínica e
                escolha o seu horário{prazo ? ` até ${diaCurto(prazo.aplicarAte)}` : ''}.
              </>
            }
            highlight={<BeforeAfter />}
            // O CRM reconhece "Sou <nome>, fiz o quiz do rosto" quando ela escreve de outro
            // número (quiz-confirm/match.ts de lá): mudou aqui, mude lá.
            message={`Olá! Sou ${firstName}, fiz o quiz do rosto e quero garantir o Pague 2, leve 4.`}
            onTap={onWhatsAppTap}
          />
        );

      case 'fimFora':
        return (
          <Ending icon={<MapPin size={30} />} eyebrow="Obrigada pelo interesse" title="Por enquanto, só em Vila Velha">
            <p className="leading-relaxed text-brand-muted">
              A aplicação é feita presencialmente na nossa clínica. Se um dia ficar mais fácil vir até Vila Velha, vamos
              adorar te receber.
            </p>
          </Ending>
        );
    }
  })();

  return (
    <>
      {import.meta.env.DEV && (
        <DevMenu
          current={screen}
          onPick={(s) => {
            // As respostas que já existem ficam; só preenche as que faltam para a tela abrir.
            setAnswers((a) => ({
              ...DEV_ANSWERS,
              ...a,
              areas: a.areas.length ? a.areas : DEV_ANSWERS.areas,
              barreiras: a.barreiras.length ? a.barreiras : DEV_ANSWERS.barreiras,
            }));
            go(s);
          }}
        />
      )}
      <QuizShell screen={screen} step={step} labels={STEP_LABELS} bar onBack={back}>
        {body}
      </QuizShell>
    </>
  );
}

/** `horario` força o aviso da ligação da tela final (o `&dentro` / `&fora` do devStart). */
const DEV_SCREENS: { id: Screen; label: string; horario?: 'dentro' | 'fora' }[] = [
  { id: 'capa', label: 'Capa' },
  { id: 'areas', label: '1 Áreas' },
  { id: 'jaFez', label: '2 Já fez' },
  { id: 'barreira', label: '3 Impediu' },
  { id: 'tempo', label: '3 Tempo' },
  { id: 'resposta', label: '3b Resposta' },
  { id: 'cidade', label: '4 Cidade' },
  { id: 'semanal', label: '4b Vem?' },
  { id: 'data', label: '5 Data' },
  { id: 'janela', label: '5b Prazo' },
  { id: 'mapa', label: '6 Resultado' },
  { id: 'contato', label: '6b Contato' },
  { id: 'fimQuente', label: 'Fim · no horário', horario: 'dentro' },
  { id: 'fimQuente', label: 'Fim · fora do horário', horario: 'fora' },
  { id: 'fimFora', label: 'Fim · fora da cidade' },
];

/**
 * Só no `npx vite` (localhost): pula para qualquer tela, para revisar sem responder o quiz.
 * No build de produção `import.meta.env.DEV` é falso e o menu não existe.
 */
function DevMenu({ current, onPick }: { current: Screen; onPick: (s: Screen) => void }) {
  const q = new URLSearchParams(window.location.search);
  const horario = q.has('fora') ? 'fora' : q.has('dentro') ? 'dentro' : undefined;
  const pick = (id: Screen, h?: 'dentro' | 'fora') => {
    // A tela final lê o horário da URL (o devStart só olha quando há `tela`): troca os dois
    // antes de abrir. De bônus, recarregar a página volta para a mesma tela.
    const url = new URL(window.location.href);
    url.searchParams.set('tela', id);
    url.searchParams.delete('dentro');
    url.searchParams.delete('fora');
    if (h) url.searchParams.set(h, '');
    window.history.replaceState(null, '', url);
    onPick(id);
  };
  return (
    <nav className="fixed inset-x-0 top-0 z-50 flex gap-1 overflow-x-auto bg-slate-900/90 px-2 py-1.5 text-xs text-white backdrop-blur">
      {DEV_SCREENS.map(({ id, label, horario: h }) => {
        const on = id === current && (!h || h === horario);
        return (
          <button
            key={label}
            type="button"
            onClick={() => pick(id, h)}
            className={`shrink-0 rounded-full px-2.5 py-1 ${on ? 'bg-brand-gold text-brand-accent' : 'hover:bg-white/15'}`}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
}

/** Antes e depois do anúncio, no lugar do cartão "Protocolo indicado" da tela final. */
function BeforeAfter() {
  return (
    <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-3xl bg-brand-accent p-1.5 sm:mb-6">
      {[
        [antesImg, 'Antes'],
        [depoisImg, 'Depois'],
      ].map(([src, label]) => (
        <figure key={label} className="relative overflow-hidden rounded-[1.25rem]">
          <img src={src} alt={`Rosto ${label.toLowerCase()} da aplicação`} className="aspect-square w-full object-cover" />
          <figcaption className="absolute bottom-2 left-2 rounded-full bg-brand-accent/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-white">
            {label}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * A oferta do anúncio (Pague 2 Leve 4) no lugar do "Falta pouco!" do contato. O valor só aparece
 * na tela final: é o que a pessoa libera ao preencher. No lugar do antigo relógio de 10 minutos,
 * que zerava sem nada acontecer, vai o prazo de verdade da festa que ela escolheu.
 */
function RostoOffer({ prazo }: { prazo: Prazo | null }) {
  return (
    <div className="mx-auto max-w-xl shrink-0 text-center">
      <h2 className="font-serif text-[1.6rem] font-bold leading-tight tracking-tight text-brand-accent sm:text-3xl">
        Libere o seu Pague 2, leve 4
      </h2>
      <p className="mt-2 text-sm leading-snug text-brand-muted sm:mt-3 sm:text-base">
        Escolha 2 áreas e ganhe as outras 2. O valor e as parcelas aparecem na próxima tela.
      </p>
      {prazo && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-accent px-4 py-2 text-sm font-medium text-white">
          <CalendarClock size={16} className="text-brand-gold" />
          Para {prazo.nome}, aplique até {diaCurto(prazo.aplicarAte)}
        </p>
      )}
    </div>
  );
}
