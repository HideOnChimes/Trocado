import { useState } from 'react';
import { cardMood, type Plan } from '../engine.ts';
import { brl, monthLabel, shiftMonth, shortDate } from '../format.ts';
import { MascoteFala } from '../Mascote.tsx';
import { useStore } from '../store.tsx';
import { Card, Empty, Progress } from '../ui.tsx';

/** Descrição de cartão vem em colunas ("AMAZON MARKETPLACE     SAO PAULO     BRA"): fica só a primeira, o nome da loja. */
const shop = (name: string) => name.split(/\s{2,}/)[0].trim();

/** Até quantos meses à frente a tabela mostra, mesmo que alguma parcela vá além. */
const MAX_MONTHS = 12;
/** Fatia da renda a partir da qual o mês fica em alerta. */
const HEAVY_SHARE = 0.3;

/** Número da parcela de `p` que cai `k` meses depois do mês atual (0 = este mês). Null se já acabou. */
function installmentAt(p: Plan, k: number): number | null {
  const n = (p.paidThisMonth ? p.paid : p.paid + 1) + k;
  return n <= p.total ? n : null;
}

/** Cartão de crédito: fatura de agora e quanto do salário as parcelas já pegam em cada mês que vem. */
export function Cartao() {
  const { data, a } = useStore();
  const income = a.free.expectedIncome;
  const cards = data.accounts.filter((acc) => acc.type === 'CREDIT');
  const subs = a.recurring.filter((r) => r.onCard);
  const subsTotal = subs.reduce((t, r) => t + r.amount, 0);
  const lastMonth = a.plans.reduce((m, p) => (p.endMonth > m ? p.endMonth : m), a.month);
  const span = Math.min(MAX_MONTHS, Math.max(3, monthsBetween(a.month, lastMonth) + 1));
  const months = Array.from({ length: span }, (_, k) => {
    const items = a.plans.map((p) => ({ p, n: installmentAt(p, k) })).filter((x): x is { p: Plan; n: number } => x.n != null);
    const installments = items.reduce((t, x) => t + x.p.amount, 0);
    const total = installments + subsTotal;
    return { month: shiftMonth(a.month, k), items, installments, total, share: income > 0 ? total / income : 0 };
  });
  const [open, setOpen] = useState<string | null>(a.month);
  const card = cardMood(a, data.accounts);
  const openPlans = a.plans.reduce((t, p) => t + p.remainingTotal, 0);
  const top = Math.max(...months.map((m) => m.total), 1);

  return (
    <div className="stack">
      <MascoteFala character="alucard" mood={card.mood} line={card.line}>
        <div className="muted small">Parcelas que ainda vão cair: {brl(openPlans, { cents: false })} em {a.plans.length} {a.plans.length === 1 ? 'compra' : 'compras'}</div>
      </MascoteFala>

      {cards.length === 0 ? <Card><Empty>Nenhum cartão de crédito conectado.</Empty></Card> : null}
      {cards.map((acc) => {
        const limit = acc.creditLimit ?? 0;
        return (
          <Card key={acc.id} title={`Fatura · ${acc.name}`} right={acc.dueDate ? <span className="muted small">vence {shortDate(acc.dueDate)}</span> : undefined}>
            <div className="row between" style={{ alignItems: 'baseline' }}>
              <span className="big">{brl(acc.balance, { cents: false })}</span>
              {limit > 0 ? <span className="muted small">de {brl(limit, { cents: false })} de limite</span> : null}
            </div>
            {limit > 0 ? (
              <div style={{ marginTop: 10 }}>
                <Progress value={acc.balance} max={limit} color={acc.balance / limit >= 0.7 ? 'var(--red)' : 'var(--blue)'} />
              </div>
            ) : null}
          </Card>
        );
      })}

      <Card title="Quanto do salário já está no cartão" right={income > 0 ? <span className="muted small">renda {brl(income, { cents: false })}/mês</span> : undefined}>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Parcelas que caem em cada mês{subsTotal > 0 ? ` mais ${brl(subsTotal, { cents: false })} de assinaturas no cartão` : ''}. Toque num mês para ver as compras.
        </p>
        {months.map((m) => {
          const heavy = m.share >= HEAVY_SHARE;
          const expanded = open === m.month;
          return (
            <div key={m.month} className="line">
              <button className="item-head" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : m.month)}>
                <div className="grow">
                  <div className="row between">
                    <strong><span style={{ textTransform: 'capitalize' }}>{monthLabel(m.month)}</span>{m.month === a.month ? ' · este mês' : ''}</strong>
                    <span style={{ whiteSpace: 'nowrap' }}>
                      <strong>{brl(m.total, { cents: false })}</strong>
                      {income > 0 ? <span className={heavy ? 'amber' : 'muted'}> · {Math.round(m.share * 100)}% do salário</span> : null}
                    </span>
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <Progress value={m.total} max={top} color={heavy ? 'var(--amber)' : 'var(--blue)'} />
                  </div>
                </div>
              </button>
              {expanded ? (
                <div style={{ marginTop: 8 }}>
                  {m.items.length === 0 ? <div className="muted small">Nenhuma parcela neste mês.</div> : null}
                  {m.items.map(({ p, n }) => (
                    <div key={p.key} className="row between small" style={{ padding: '4px 0' }}>
                      <span className="ellipsis">{shop(p.name)} <span className="muted">· {n}/{p.total}{n === p.total ? ' (última)' : ''}</span></span>
                      <span>{brl(p.amount)}</span>
                    </div>
                  ))}
                  {subs.map((r) => (
                    <div key={r.key} className="row between small muted" style={{ padding: '4px 0' }}>
                      <span className="ellipsis">{shop(r.name)} · assinatura</span>
                      <span>{brl(r.amount)}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        {monthsBetween(a.month, lastMonth) >= MAX_MONTHS ? <p className="muted small" style={{ marginTop: 8 }}>Algumas parcelas vão além de {monthLabel(shiftMonth(a.month, MAX_MONTHS - 1))}.</p> : null}
      </Card>

      <Card title="Compras parceladas" right={<span className="muted small">{a.plans.length} em aberto</span>}>
        {a.plans.length === 0 ? <Empty>Nenhuma parcela em aberto.</Empty> : null}
        {a.plans.map((p) => (
          <div key={p.key} className="row between line">
            <div>
              <div>{shop(p.name)}</div>
              <div className="muted small">
                {brl(p.amount)} por mês · {p.paid} de {p.total} pagas · termina em {monthLabel(p.endMonth)}
              </div>
            </div>
            <div className="right">
              <div style={{ whiteSpace: 'nowrap' }}>{brl(p.remainingTotal, { cents: false })}</div>
              <div className="muted small">falta</div>
            </div>
          </div>
        ))}
        <p className="muted small" style={{ marginTop: 10 }}>
          O app lê as parcelas que o banco informa. Uma compra parcelada aparece aqui depois que a primeira parcela entra na fatura.
        </p>
      </Card>
    </div>
  );
}

function monthsBetween(from: string, to: string) {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}
