import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { closingLine, mascotMood, type Analysis, type Forecast, type Insight, type Mood } from '../engine.ts';
import { brl, monthLabel, pct, shortDate } from '../format.ts';
import { Mascote } from '../Mascote.tsx';
import { api, useStore } from '../store.tsx';
import { Card, chart, compact, Empty, money0, Progress, Stat, useWide } from '../ui.tsx';

/** Cor da barra de ritmo e do selo, pelo humor do Tostão. */
const MOOD_COLOR: Record<Mood, string> = { feliz: 'var(--green)', neutro: 'var(--green)', preocupado: 'var(--amber)', bravo: 'var(--red)' };

/** Saldo previsto da conta corrente até a véspera do salário: menor ponto, linha do caminho e as próximas contas. */
function UntilPayday({ forecast }: { forecast: Forecast }) {
  const { days, min, outflows, dailySpend } = forecast;
  const short = min.balance < 0;
  // Linha desenhada à mão em SVG: este cartão abre junto com a tela, e no telefone o Recharts só é montado dentro de "Mais números".
  const top = Math.max(...days.map((p) => p.balance), 0);
  const bottom = Math.min(min.balance, 0);
  const y = (v: number) => 4 + (1 - (v - bottom) / (top - bottom || 1)) * 40;
  const x = (i: number) => (i / (days.length - 1)) * 300;
  return (
    <>
      <div className="row between" style={{ alignItems: 'baseline' }}>
        <span className={`big ${short ? 'red' : ''}`} style={{ whiteSpace: 'nowrap' }}>{brl(min.balance, { cents: false })}</span>
        <span className="muted small">{days.length > 1 ? `menor saldo no caminho, em ${shortDate(min.date)}` : `saldo de hoje; o salário está previsto para ${forecast.payday === days[0].date ? 'hoje' : 'amanhã'}`}</span>
      </div>
      {forecast.late ? <p className="amber small" style={{ marginTop: 6 }}>O salário deste mês ainda não apareceu. A conta abaixo vai até o próximo.</p> : null}
      {days.length > 1 ? (
        <svg viewBox="0 0 300 48" preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: 48, margin: '10px 0' }} role="img" aria-label={`Saldo previsto de ${brl(days[0].balance, { cents: false })} hoje a ${brl(days[days.length - 1].balance, { cents: false })} na véspera do salário`}>
          <line x1="0" x2="300" y1={y(0)} y2={y(0)} style={{ stroke: 'var(--border)' }} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <polyline points={days.map((p, i) => `${x(i)},${y(p.balance)}`).join(' ')} fill="none" style={{ stroke: short ? 'var(--red)' : 'var(--blue)' }} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}
      {outflows.slice(0, 4).map((o, i) => (
        // A mesma conta pode aparecer duas vezes no mesmo dia (a atrasada e a do mês seguinte): o índice desempata.
        <div key={`${o.date}:${o.name}:${i}`} className="row between line">
          <div>
            <div>{o.name}</div>
            <div className="muted small">{shortDate(o.date)}</div>
          </div>
          <span>{brl(-o.amount, { cents: false })}</span>
        </div>
      ))}
      {outflows.length > 4 ? <div className="muted small line">e mais {outflows.length - 4} até o salário</div> : null}
      <p className="muted small" style={{ marginTop: 10 }}>
        Estimativa: saldo da conta corrente, menos as contas fixas que saem da conta, a fatura do cartão no vencimento e {brl(dailySpend, { cents: false })} por dia de gasto habitual. Entradas além do salário não entram na conta.
      </p>
    </>
  );
}

/** Por quantos dias do mês novo o fechamento do anterior fica à vista no Início; depois vai para "Mais números". */
const CLOSING_DAYS = 10;

/** Como fechou o mês anterior: entrou, gastou, investiu, sobrou, e o que pesou. */
function Closing({ closing }: { closing: NonNullable<Analysis['closing']> }) {
  const { spendDiff, limits } = closing;
  const figures = [
    { label: 'Entrou', value: closing.income, hint: null },
    { label: 'Gastou', value: closing.spend, hint: spendDiff != null ? `${brl(Math.abs(spendDiff), { cents: false })} ${spendDiff > 0 ? 'a mais' : 'a menos'} que no mês anterior` : null },
    { label: 'Investiu', value: closing.invested, hint: closing.investTarget > 0 ? (closing.investHit ? 'meta batida' : `a meta era ${brl(closing.investTarget, { cents: false })}`) : null },
    { label: 'Sobrou', value: closing.left, hint: null },
  ];
  return (
    <Card title={`Como fechou ${monthLabel(closing.month)}`}>
      <p style={{ marginBottom: 12 }}>{closingLine(closing)}</p>
      {/* Sempre 2 colunas: no PC este cartão mora numa coluna estreita, onde as 4 do `.g4` não cabem. */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        {figures.map((f) => (
          <div key={f.label}>
            <div className="label">{f.label}</div>
            <div className={`big ${f.value < 0 ? 'red' : ''}`}>{brl(f.value, { cents: false })}</div>
            {f.hint ? <div className="muted small">{f.hint}</div> : null}
          </div>
        ))}
      </div>
      <div className="divider" />
      {closing.top.map((c) => (
        <div key={c.category} className="row between line">
          <span>{c.category}</span>
          <span>{brl(c.value, { cents: false })}</span>
        </div>
      ))}
      <p className="muted small" style={{ marginTop: 10 }}>
        {limits.total > 0 ? `${limits.kept} de ${limits.total} limites cumpridos. ` : ''}
        {closing.fees > 0 ? `${brl(closing.fees)} em juros e tarifas.` : 'Nenhum juro ou tarifa.'}
      </p>
    </Card>
  );
}

/** Gráfico do gasto do dia a dia contra o plano e o mês passado. No PC fica sempre à vista; no telefone, dentro de "Mais números". */
function PaceChart({ pace }: { pace: Analysis['pace'] }) {
  return (
    <Card title="Ritmo do gasto do dia a dia" right={<span className="muted small">sem fixos e parcelas</span>}>
      <div style={{ height: 240 }}>
        <ResponsiveContainer>
          <LineChart data={pace} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={chart.grid} vertical={false} />
            <XAxis dataKey="day" stroke={chart.axis} tickLine={false} fontSize={12} interval={3} />
            <YAxis stroke={chart.axis} tickLine={false} axisLine={false} fontSize={12} width={44} tickFormatter={compact} />
            <Tooltip contentStyle={chart.tooltip} formatter={money0} labelFormatter={(d) => `Dia ${d}`} />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Line name="Plano do mês" dataKey="limite" stroke={chart.muted} strokeDasharray="5 5" dot={false} strokeWidth={1.5} />
            <Line name="Mês passado" dataKey="anterior" stroke={chart.axis} dot={false} strokeWidth={1.5} />
            <Line name="Este mês" dataKey="atual" stroke={chart.blue} dot={false} strokeWidth={3} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/** Quantos avisos ficam à vista em "Para você ver"; o resto abre em "ver mais". */
const INSIGHTS_SHOWN = 3;
/** Quantas categorias entram em "Contra o mês passado". */
const TOP_CATEGORIES = 5;

export function Painel() {
  const { data, a, run } = useStore();
  const { free, wealth, invest } = a;
  const wide = useWide();
  const over = free.left < 0;
  // Se passou do plano: quanto dá para gastar por dia e ainda fechar o mês sem gastar mais do que ganha.
  const breakEvenPerDay = Math.max(0, free.expectedIncome - free.fixedExpected - free.flexSpent) / free.daysLeft;
  const lastMonthByNow = a.pace[a.day - 1]?.anterior ?? null;
  const diffLast = lastMonthByNow != null ? free.flexSpent - lastMonthByNow : null;
  const talk = mascotMood(a);
  // "Acima do plano" só ganha cor de alerta quando o Tostão já se preocupou; um pouco acima ainda é texto normal.
  const behind = free.ahead > 0;
  // Acima do ritmo é sempre âmbar (vermelho quando o Tostão já ficou bravo); abaixo é verde.
  const aheadColor = !behind ? 'var(--green)' : talk.mood === 'bravo' ? 'var(--red)' : 'var(--amber)';
  // No telefone os gráficos só são montados quando "Mais números" abre: fechado, o Recharts mediria tamanho zero.
  const [showMore, setShowMore] = useState(false);

  const worth = data.snapshots.map((s) => ({ date: s.date, valor: s.cash + s.invested - s.cardDebt }));
  const bars = a.months.filter((m) => m.income > 0 || m.spend > 0).map((m) => ({ mes: monthLabel(m.month, true), Receitas: Math.round(m.income), Gastos: Math.round(m.spend), Investido: Math.round(Math.max(0, m.invested)) }));
  const account = [
    { label: 'Entra', hint: 'renda do mês', value: free.expectedIncome },
    { label: 'Investir primeiro', hint: `${pct(data.settings.savingsTargetPct)} da renda`, value: -free.saveTarget },
    { label: 'Fixos e parcelas', hint: free.fixedPending > 0 ? `falta pagar ${brl(free.fixedPending, { cents: false })}` : 'tudo pago', value: -free.fixedExpected },
    { label: 'Dia a dia', hint: 'já gasto até hoje', value: -free.flexSpent },
  ];
  const insight = (i: Insight) => (
    <div key={i.id} className="insight">
      <span className={`dot ${i.tone}`} />
      <div className="grow">
        <div style={{ fontWeight: 600 }}>{i.title}</div>
        <div className="muted">{i.text}</div>
      </div>
      <button className="btn sm" onClick={() => run(api.dismiss(i.id), { done: 'Aviso escondido até o mês que vem.', undo: () => api.undismiss(i.id) })} aria-label={`Dispensar aviso: ${i.title}`}>Ok, vi</button>
    </div>
  );
  const topCategories = [...a.categories].filter((c) => c.mtd > 0).sort((x, y) => y.mtd - x.mtd).slice(0, TOP_CATEGORIES);

  return (
    <div className="stack">
      <div className="cols">
        <div className="stack">
          <section className="card home">
            <div className="talk">
              <Mascote mood={talk.mood} size={96} />
              <p className="bubble side">{talk.line}</p>
            </div>
            {/* O número principal é o ritmo: quanto do orçamento do dia a dia já foi, contra quanto o plano deixaria até hoje.
                "Saldo ÷ dias que faltam" sozinho engana: gastar demais hoje só faz o valor por dia baixar um pouco amanhã. */}
            {/* O número que responde "quanto posso gastar hoje e continuar no plano". Gastar hoje desconta daqui na hora. */}
            <div className="label" style={{ marginTop: 14 }}>{over ? 'Para não piorar, gaste hoje no máximo' : 'Pode gastar hoje'}</div>
            <div className={`huge ${free.todayLeft <= 0 ? 'red' : ''}`}>{brl(Math.max(0, over ? breakEvenPerDay - free.spentToday : free.todayLeft), { cents: false })}</div>
            <div className="muted small">
              {free.spentToday > 0 ? `Já saiu ${brl(free.spentToday, { cents: false })} hoje. ` : ''}
              {over
                ? 'O plano do mês já estourou; esse valor fecha o mês sem gastar mais do que entra.'
                : `Ficando em até ${brl(free.perDay, { cents: false })} por dia ${free.daysLeft === 1 ? 'hoje' : `nos ${free.daysLeft} dias que faltam`}, você fecha ${monthLabel(a.month, true)} no plano${behind && free.perDay < free.idealPerDay ? `. É menos que os ${brl(free.idealPerDay, { cents: false })} do ritmo certo porque até aqui saiu mais` : ''}.`}
            </div>
            <div className="divider" />
            <div className="label">Dia a dia em {monthLabel(a.month)}</div>
            <div className="row" style={{ alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
              <span className={`big ${over ? 'red' : ''}`}>{brl(free.flexSpent, { cents: false })}</span>
              <span className="muted">de {brl(free.flexBudget, { cents: false })}</span>
            </div>
            <strong style={{ display: 'block', marginTop: 4, color: aheadColor }}>
              {Math.abs(free.ahead) < 1 ? 'Exatamente no ritmo' : `${brl(Math.abs(free.ahead), { cents: false })} ${behind ? 'acima' : 'abaixo'} do ritmo`}
              <span className="muted" style={{ fontWeight: 400 }}> · até hoje o plano era {brl(free.idealByNow, { cents: false })}</span>
            </strong>
            {/* Barra de ritmo: o que já foi do gasto do dia a dia; o risco marca onde o plano estaria hoje (0.99: no último dia ele ainda aparece). */}
            <div className="pace">
              <Progress value={free.flexSpent} max={free.flexBudget} mark={Math.min(a.day / a.daysInMonth, 0.99)} color={MOOD_COLOR[talk.mood]} />
            </div>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', marginTop: 8 }}>
              <div>
                <div className="label">Ritmo certo</div>
                <div className="big">{brl(free.idealPerDay, { cents: false })}<span className="muted small"> /dia</span></div>
              </div>
              <div>
                <div className="label">Você está gastando</div>
                <div className="big" style={{ color: behind ? aheadColor : 'var(--green)' }}>{brl(free.actualPerDay, { cents: false })}<span className="muted small"> /dia</span></div>
              </div>
            </div>
            {over ? (
              <p className="small" style={{ marginTop: 10 }}>
                O dia a dia já passou <strong className="red">{brl(-free.left, { cents: false })}</strong> do plano do mês.
                {breakEvenPerDay > 0 ? ` Ficando em até ${brl(breakEvenPerDay, { cents: false })} por dia, o mês ainda fecha sem gastar mais do que entra (mas sem o investimento completo).` : ' Daqui até o fim, o ideal é só o essencial.'}
              </p>
            ) : null}
            {a.day >= 3 && free.flexBudget > 0 && Math.abs(free.projectedAtPace - free.flexBudget) >= 1 ? (
              <p className="muted small" style={{ marginTop: 6 }}>
                No seu ritmo, o dia a dia fecha o mês em {brl(free.projectedAtPace, { cents: false })}:{' '}
                <span style={{ color: free.projectedAtPace > free.flexBudget ? aheadColor : 'var(--green)' }}>
                  {brl(Math.abs(free.projectedAtPace - free.flexBudget), { cents: false })} {free.projectedAtPace > free.flexBudget ? 'acima' : 'abaixo'} do plano
                </span>
                .
              </p>
            ) : null}
            {/* A conta do orçamento, colada nele: quem não sabe de onde o valor vem para de confiar. Toque abre linha por linha. */}
            <details className="more">
              <summary className="muted small" style={{ textAlign: 'left', cursor: 'pointer', marginTop: 8 }}>
                Orçamento do dia a dia: {brl(free.expectedIncome, { cents: false })} de renda − {brl(free.saveTarget, { cents: false })} para investir − {brl(free.fixedExpected, { cents: false })} de fixos. <u>Ver a conta</u>
              </summary>
              <div style={{ marginTop: 10 }}>
                {account.map((line) => (
                  <div key={line.label} className="row between line">
                    <div>
                      <div>{line.label}</div>
                      <div className="muted small">{line.hint}</div>
                    </div>
                    <span>{brl(line.value, { cents: false, sign: true })}</span>
                  </div>
                ))}
                <div className="row between line total">
                  <strong>Sobra para o resto do mês</strong>
                  <strong className={over ? 'red' : 'green'}>{brl(free.left, { cents: false })}</strong>
                </div>
              </div>
            </details>
          </section>

          {a.insights.length > 0 ? (
            <Card title="Para você ver" right={<span className="muted small">{a.insights.length} agora</span>}>
              {/* A div de fora faz o primeiro aviso não ganhar linha em cima (regra `.insight:first-of-type`). */}
              <div>{a.insights.slice(0, INSIGHTS_SHOWN).map(insight)}</div>
              {a.insights.length > INSIGHTS_SHOWN ? (
                <details className="more" style={{ marginTop: 10 }}>
                  <summary className="btn sm">Ver mais {a.insights.length - INSIGHTS_SHOWN}</summary>
                  <div style={{ marginTop: 10 }}>{a.insights.slice(INSIGHTS_SHOWN).map(insight)}</div>
                </details>
              ) : null}
            </Card>
          ) : null}

          {wide ? <PaceChart pace={a.pace} /> : null}
        </div>

        <div className="stack">
          {a.closing && a.day <= CLOSING_DAYS ? <Closing closing={a.closing} /> : null}

          <Card title="Até o próximo salário" right={a.forecast ? <span className="muted small">{shortDate(a.forecast.payday)}</span> : undefined}>
            {a.forecast ? <UntilPayday forecast={a.forecast} /> : <Empty>Ainda não achei o dia do seu salário. Preciso de 2 meses com uma entrada grande na conta, em dia parecido.</Empty>}
          </Card>

          <Card title="Investir este mês">
            <div className="row between" style={{ alignItems: 'baseline' }}>
              <span className="big">{brl(invest.thisMonth, { cents: false })}</span>
              <span className="muted">de {brl(invest.target, { cents: false })}</span>
            </div>
            <div style={{ margin: '10px 0' }}>
              <Progress value={invest.thisMonth} max={invest.target} color="var(--green)" />
            </div>
            {invest.gap > 0 && invest.now >= 50 ? (
              <p>
                Pelo saldo de hoje dá para mandar <strong className="green">{brl(invest.now, { cents: false })}</strong> agora sem apertar o resto do mês.
              </p>
            ) : invest.gap > 0 ? (
              <p className="muted">Faltam {brl(invest.gap, { cents: false })}. Hoje o saldo da conta não comporta; o próximo salário resolve.</p>
            ) : (
              <p className="green">Meta do mês cumprida.</p>
            )}
            <p className="muted small" style={{ marginTop: 8 }}>
              Meta: {pct(data.settings.savingsTargetPct)} da renda, separados antes de gastar. <a href="#investir">Ver carteira e simuladores</a>
            </p>
          </Card>

          <Card title="Contra o mês passado">
            {diffLast != null ? (
              <p style={{ marginBottom: 10 }}>
                No dia a dia, até hoje: <strong className={diffLast > 0 ? 'amber' : 'green'}>{brl(Math.abs(diffLast), { cents: false })} {diffLast > 0 ? 'a mais' : 'a menos'}</strong> que no mesmo dia do mês passado.
              </p>
            ) : null}
            {topCategories.length === 0 ? <Empty>Nenhum gasto neste mês ainda.</Empty> : null}
            {/* A div de fora faz a primeira linha não ganhar borda em cima depois do parágrafo. */}
            <div>
              {topCategories.map((c) => (
                <div key={c.category} className="row between line">
                  <span>{c.category}</span>
                  <span>{brl(c.mtd, { cents: false })}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <details className="more" onToggle={(e) => setShowMore(e.currentTarget.open)}>
        <summary className="btn">Mais números</summary>
        {showMore ? (
          <div className="stack" style={{ marginTop: 12 }}>
      {a.closing && a.day > CLOSING_DAYS ? <Closing closing={a.closing} /> : null}
      <div className="grid g4">
        <Stat
          label="Gasto do dia a dia até hoje"
          value={brl(free.flexSpent, { cents: false })}
          hint={diffLast != null ? `${brl(Math.abs(diffLast), { cents: false })} ${diffLast > 0 ? 'a mais' : 'a menos'} que mês passado nesta data` : undefined}
          tone={diffLast != null && diffLast < 0 ? 'green' : undefined}
        />
        <Stat label="Sua média no dia a dia" value={`${brl(free.avgFlex3, { cents: false })}/mês`} hint={`Projeção deste mês: ${brl(free.projectedFlex, { cents: false })}`} />
        <Stat label="Saldo real da conta" value={brl(wealth.trueBalance, { cents: false })} tone={wealth.trueBalance < 0 ? 'amber' : undefined} hint="Conta corrente menos fatura aberta e fixos a vencer" />
        <Stat label="Patrimônio líquido" value={brl(wealth.netWorth, { cents: false })} hint={`Equivale a ${brl(wealth.passiveMonthly, { cents: false })}/mês de renda para sempre`} />
      </div>

      {wide ? null : <PaceChart pace={a.pace} />}

      <Card title="Receitas, gastos e investimento">
        <div style={{ height: 240 }}>
          <ResponsiveContainer>
            <BarChart data={bars} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis dataKey="mes" stroke={chart.axis} tickLine={false} fontSize={12} />
              <YAxis stroke={chart.axis} tickLine={false} axisLine={false} fontSize={12} width={44} tickFormatter={compact} />
              <Tooltip contentStyle={chart.tooltip} formatter={money0} cursor={{ fill: chart.cursor }} />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              <Bar dataKey="Receitas" fill={chart.green} radius={[3, 3, 0, 0]} />
              <Bar dataKey="Gastos" fill={chart.red} radius={[3, 3, 0, 0]} />
              <Bar dataKey="Investido" fill={chart.blue} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Patrimônio líquido">
        {worth.length < 2 ? (
          <p className="muted">O gráfico aparece depois de alguns dias de uso: o app guarda um retrato do patrimônio a cada atualização.</p>
        ) : (
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <AreaChart data={worth} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="worth" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chart.green} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={chart.green} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="date" stroke={chart.axis} tickLine={false} fontSize={12} tickFormatter={(d: string) => monthLabel(d.slice(0, 7), true)} minTickGap={30} />
                <YAxis stroke={chart.axis} tickLine={false} axisLine={false} fontSize={12} width={44} tickFormatter={compact} domain={['auto', 'auto']} />
                <Tooltip contentStyle={chart.tooltip} formatter={money0} />
                <Area name="Patrimônio" dataKey="valor" stroke={chart.green} strokeWidth={2} fill="url(#worth)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
          </div>
        ) : null}
      </details>
    </div>
  );
}
