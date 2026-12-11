// Rodar: node --test web/src/engine.test.ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { regularIncomes } from './engine.ts';
import type { Tx } from './types.ts';

const pix = (date: string, description: string, amount: number) => ({ date, description, amount }) as Tx;
const amounts = (list: Tx[]) => regularIncomes(list, '2026-12-10').map((r) => r.amount);

test('soma o que se repete e ignora Pix avulso', () => {
  assert.deepEqual(
    amounts([
      pix('2026-11-06', 'Pix recebido - EMPRESA', 2500),
      pix('2026-12-07', 'Pix recebido - EMPRESA', 2500),
      pix('2026-10-30', 'Pix recebido - PAI', 1000), // o de novembro, adiantado
      pix('2026-12-02', 'Pix recebido - PAI', 1000),
      pix('2026-12-02', 'Pix recebido - PAI', 400),
      pix('2026-11-20', 'Pix recebido - AMIGO', 11850),
    ]),
    [2500, 1000],
  );
});

test('renda que parou sai da conta', () => {
  assert.deepEqual(amounts([pix('2026-09-18', 'Pix - ANTIGO', 3820), pix('2026-10-15', 'Pix - ANTIGO', 3820)]), []);
});

test('salário em duas partes iguais conta as duas', () => {
  const dates = ['2026-10-30', '2026-11-05', '2026-11-20', '2026-12-05'];
  assert.deepEqual(amounts(dates.slice(1).concat('2026-12-09').map((d) => pix(d, 'SALARIO', 1500))), [3000]);
});
