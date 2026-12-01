import { useState, type FormEvent } from 'react';
import { brl, monthOf, shortDate, toNumber } from '../format.ts';
import { api, useStore } from '../store.tsx';
import type { Goal } from '../types.ts';
import { Card, Empty, Progress } from '../ui.tsx';

function monthsUntil(from: string, deadline: string): number {
  const [fy, fm] = monthOf(from).split('-').map(Number);
  const [ty, tm] = deadline.slice(0, 7).split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/** Valor no campo de edição com vírgula decimal, como a pessoa digitaria: "1500,5". */
const plain = (v: number) => String(v).replace('.', ',');

function GoalEdit({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { data, run } = useStore();
  const [name, setName] = useState(goal.name);
  const [target, setTarget] = useState(plain(goal.target));
  const [saved, setSaved] = useState(plain(goal.saved));
  const [deadline, setDeadline] = useState(goal.deadline?.slice(0, 7) ?? '');

  const save = (e: FormEvent) => {
    e.preventDefault();
    const t = toNumber(target);
    const s = toNumber(saved);
    if (!name.trim() || t <= 0 || s < 0) return;
    const before = { name: goal.name, target: goal.target, saved: goal.saved, deadline: goal.deadline };
    const next = { name: name.trim(), target: Math.round(t * 100) / 100, saved: Math.round(s * 100) / 100, deadline: deadline || null };
    const same = next.name === before.name && next.target === before.target && next.saved === before.saved && next.deadline === (before.deadline?.slice(0, 7) ?? null);
    if (same) return onClose();
    run(api.patchGoal(goal.id, next), { done: `Meta "${next.name}" salva.`, undo: () => api.patchGoal(goal.id, before) }).then((ok) => ok && onClose());
  };

  return (
    <form className="row wrap" onSubmit={save} style={{ alignItems: 'flex-end', marginTop: 8 }}>
      <label className="field grow">Nome<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus /></label>
      <label className="field">Valor alvo (R$)<input className="input num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} required /></label>
      <label className="field">Já guardado (R$)<input className="input num" inputMode="decimal" value={saved} onChange={(e) => setSaved(e.target.value)} /></label>
      <label className="field">Até quando<input className="input" type="month" value={deadline} min={monthOf(data.today)} onChange={(e) => setDeadline(e.target.value)} /></label>
      <button className="btn primary" type="submit">Salvar</button>
      <button className="btn" type="button" onClick={onClose}>Cancelar</button>
    </form>
  );
}

function GoalRow({ goal }: { goal: Goal }) {
  const { data, run } = useStore();
  const [add, setAdd] = useState('');
  const [editing, setEditing] = useState(false);
  const missing = Math.max(0, goal.target - goal.saved);
  const months = goal.deadline ? monthsUntil(data.today, goal.deadline) : null;
  const perMonth = months != null && months > 0 ? missing / months : null;
  const done = missing === 0;

  const deposit = (e: FormEvent) => {
    e.preventDefault();
    const v = toNumber(add);
    if (v <= 0) return;
    const before = goal.saved;
    run(api.patchGoal(goal.id, { saved: before + v }), {
      done: `${brl(v)} somados a "${goal.name}".`,
      undo: () => api.patchGoal(goal.id, { saved: before }),
    }).then((ok) => ok && setAdd(''));
  };

  // Sem pergunta de "tem certeza?": o aviso embaixo deixa desfazer, com o valor guardado e tudo.
  const remove = () => run(api.removeGoal(goal.id), { done: `Meta "${goal.name}" excluída.`, undo: () => api.restoreGoal(goal) });

  return (
    <div style={{ padding: '14px 0', borderTop: '1px solid var(--border)' }}>
      <div className="row between wrap">
        <div>
          <strong>{goal.name}</strong>
          {goal.deadline ? <span className="muted small"> · até {shortDate(goal.deadline)}</span> : null}
        </div>
        <div>
          <strong>{brl(goal.saved, { cents: false })}</strong> <span className="muted">de {brl(goal.target, { cents: false })}</span>
        </div>
      </div>
      <div style={{ margin: '8px 0' }}>
        <Progress value={goal.saved} max={goal.target} color="var(--green)" />
      </div>
      {editing ? (
        <GoalEdit goal={goal} onClose={() => setEditing(false)} />
      ) : (
        <div className="row between wrap">
          <span className="muted small">
            {done
              ? 'Meta alcançada.'
              : perMonth != null
                ? `Faltam ${brl(missing, { cents: false })}: ${brl(perMonth, { cents: false })} por mês (${brl(perMonth / 30, { cents: false })} por dia) em ${months} meses.`
                : months != null && months <= 0
                  ? `Faltam ${brl(missing, { cents: false })}. O prazo chegou; ajuste a data ou o valor.`
                  : `Faltam ${brl(missing, { cents: false })}.`}
          </span>
          <form className="row" onSubmit={deposit}>
            <input className="input num" inputMode="decimal" placeholder="valor" value={add} onChange={(e) => setAdd(e.target.value)} aria-label={`Valor guardado para ${goal.name}`} />
            <button className="btn sm" type="submit">Guardei</button>
            <button className="btn sm" type="button" onClick={() => setEditing(true)} aria-label={`Editar a meta ${goal.name}`}>Editar</button>
            <button className="btn sm danger" type="button" onClick={remove} aria-label={`Excluir a meta ${goal.name}`}>Excluir</button>
          </form>
        </div>
      )}
    </div>
  );
}

export function Metas() {
  const { data, a, run } = useStore();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const e = a.emergency;
  const targetReserve = e.essentialMonthly * e.targetMonths;

  const create = (ev: FormEvent) => {
    ev.preventDefault();
    const t = toNumber(target);
    if (!name.trim() || t <= 0) return;
    run(api.addGoal({ name: name.trim(), target: t, saved: 0, deadline: deadline || null }), { done: `Meta "${name.trim()}" criada.` }).then((ok) => {
      if (ok) {
        setName('');
        setTarget('');
        setDeadline('');
      }
    });
  };

  return (
    <div className="stack">
      <Card title="Reserva de emergência" right={<span className={`badge ${e.months >= e.targetMonths ? 'green' : 'amber'}`}>{e.months.toFixed(1).replace('.', ',')} de {e.targetMonths} meses</span>}>
        <div className="row between wrap" style={{ alignItems: 'baseline' }}>
          <span className="big">{brl(e.reserve, { cents: false })}</span>
          <span className="muted">alvo {brl(targetReserve, { cents: false })}</span>
        </div>
        <div style={{ margin: '10px 0' }}>
          <Progress value={e.reserve} max={targetReserve} color="var(--green)" />
        </div>
        <p className="muted small">
          Conta: saldo em conta e poupança mais renda fixa, dividido pelos seus gastos essenciais ({brl(e.essentialMonthly, { cents: false })}/mês). Fundos e bolsa ficam de fora porque podem estar em baixa justo quando você precisar.
          {e.months >= e.targetMonths ? ' Reserva completa: o que entrar a partir de agora pode ir para investimentos de prazo mais longo.' : ` Faltam ${brl(Math.max(0, targetReserve - e.reserve), { cents: false })}. Até completar, prefira Tesouro Selic ou CDB com liquidez diária.`}
        </p>
      </Card>

      <Card title="Suas metas">
        {data.goals.length === 0 ? <Empty>Nenhuma meta ainda. Dar nome, valor e data a um objetivo é o que faz o dinheiro chegar lá.</Empty> : null}
        {data.goals.map((g) => <GoalRow key={g.id} goal={g} />)}
        {data.goals.length > 0 ? <p className="muted small" style={{ marginTop: 8 }}>O valor guardado é você quem informa: o banco não diz para qual meta o dinheiro foi.</p> : null}
        {data.goals.length > 1 ? <p className="muted small" style={{ marginTop: 8 }}>Dica: concentrar o que você investe em uma meta por vez costuma render mais do que dividir entre várias.</p> : null}

        <div className="divider" />
        <form className="row wrap" onSubmit={create} style={{ alignItems: 'flex-end' }}>
          <label className="field grow">Nome<input className="input" value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Ex.: Entrada do apartamento" maxLength={60} required /></label>
          <label className="field">Valor alvo (R$)<input className="input num" inputMode="decimal" value={target} onChange={(ev) => setTarget(ev.target.value)} required /></label>
          <label className="field">Até quando<input className="input" type="month" value={deadline} min={monthOf(data.today)} onChange={(ev) => setDeadline(ev.target.value)} /></label>
          <button className="btn primary" type="submit">Criar meta</button>
        </form>
      </Card>
    </div>
  );
}
