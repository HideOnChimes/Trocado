import { useEffect, useState } from 'react';
import { Cartao } from './pages/Cartao.tsx';
import { Contas } from './pages/Contas.tsx';
import { Investir } from './pages/Investir.tsx';
import { Mais } from './pages/Mais.tsx';
import { Metas } from './pages/Metas.tsx';
import { Orcamento } from './pages/Orcamento.tsx';
import { Painel } from './pages/Painel.tsx';
import { Recorrentes } from './pages/Recorrentes.tsx';
import { Transacoes } from './pages/Transacoes.tsx';
import { StoreProvider, useStore } from './store.tsx';
import { useWide } from './ui.tsx';

// Todas as telas, na ordem do menu lateral do PC. `icon` é traço SVG 24x24.
// No telefone só as de `tab` entram na barra inferior (as outras abrem pela tela Mais); `foot` vai para o pé do menu do PC.
const PAGES = [
  { key: 'painel', label: 'Início', Page: Painel, tab: true, foot: false, icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { key: 'transacoes', label: 'Extrato', Page: Transacoes, tab: true, foot: false, icon: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6' },
  { key: 'orcamento', label: 'Limites', Page: Orcamento, tab: true, foot: false, icon: 'M4 17a8 8 0 1 1 16 0M12 17l4-6' },
  { key: 'cartao', label: 'Cartão', Page: Cartao, tab: true, foot: false, icon: 'M3 6h18v12H3zM3 10h18M7 15h4' },
  { key: 'recorrentes', label: 'Fixos e parcelas', Page: Recorrentes, tab: false, foot: false, icon: 'M4 5h16v14H4zM4 10h16M8 15h4' },
  { key: 'investir', label: 'Investir', Page: Investir, tab: true, foot: false, icon: 'M3 17l6-6 4 4 8-8M15 7h6v6' },
  { key: 'metas', label: 'Metas', Page: Metas, tab: false, foot: false, icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
  { key: 'contas', label: 'Contas e ajustes', Page: Contas, tab: false, foot: true, icon: 'M3 10l9-6 9 6M5 10v9M19 10v9M10 10v9M14 10v9M3 19h18' },
  { key: 'mais', label: 'Mais', Page: Mais, tab: true, foot: false, icon: 'M5 12h.01M12 12h.01M19 12h.01' },
] as const;

// Olho aberto e olho riscado do botão "esconder valores" (traço SVG 24x24, como os ícones das abas).
const EYE = 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
const EYE_OFF = `${EYE}M4 4l16 16`;

type PageKey = (typeof PAGES)[number]['key'];

/** Tempo na tela do aviso de "salvo": mais longo quando dá para desfazer, para dar tempo de achar o botão. */
const TOAST_MS = 4000;
const TOAST_UNDO_MS = 8000;

/** Aviso curto depois de uma ação ("Teto salvo.") com "Desfazer" quando dá. */
function ToastBar() {
  const { toast, closeToast } = useStore();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(closeToast, toast.undo ? TOAST_UNDO_MS : TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, closeToast]);
  // A região fica sempre no DOM: leitor de tela só anuncia mudança dentro de uma região que já existia.
  return (
    <div className="toast-area" role="status" aria-live="polite">
      {toast ? (
        <div className="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo ? <button className="btn sm" onClick={toast.undo}>Desfazer</button> : null}
          <button className="btn sm link" aria-label="Fechar aviso" onClick={closeToast}>✕</button>
        </div>
      ) : null}
    </div>
  );
}

const fromHash = (): PageKey => PAGES.find((p) => `#${p.key}` === location.hash)?.key ?? 'painel';

function Shell() {
  const { data, error, clearError, hidden, toggleHidden } = useStore();
  const [page, setPage] = useState(fromHash);
  const wide = useWide();

  useEffect(() => {
    const onHash = () => setPage(fromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  const current = PAGES.find((p) => p.key === page)!;
  const { Page } = current;
  const inTab = current.tab;
  // Sem banco conectado só fazem sentido as telas que levam a conectar um.
  const blocked = data.items.length === 0 && !['contas', 'mais'].includes(page);

  return (
    <div className={`shell ${hidden ? 'masked' : ''}`}>
      {/* Antes do conteúdo no código: no PC é o menu lateral, e o teclado chega nele primeiro. */}
      <nav className="tabs" aria-label="Seções">
        <div className="brand">Trocado</div>
        {PAGES.map((p) => {
          const on = p.key === page;
          // No telefone, quem está numa tela de dentro de "Mais" vê a aba Mais acesa.
          const via = p.key === 'mais' && !inTab;
          return (
            <button key={p.key} className={`tab ${p.tab ? '' : 'extra'} ${p.foot ? 'foot' : ''} ${on ? 'on' : ''} ${via ? 'via' : ''}`} aria-current={on || (via && !wide) ? 'page' : undefined} onClick={() => (location.hash = p.key)}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={p.key === 'mais' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={p.icon} />
              </svg>
              {p.label}
            </button>
          );
        })}
      </nav>

      <main className="main">
        {data.demo ? (
          <div className="banner">
            <strong>Modo demonstração.</strong> Bancos e valores são falsos e nada é salvo. Para usar seus dados reais, veja o passo a passo em <a href="#contas">Contas e ajustes</a>.
          </div>
        ) : null}
        {error ? (
          <div className="banner error row between">
            <span>{error}</span>
            <button className="btn sm" onClick={clearError}>Fechar</button>
          </div>
        ) : null}
        <div className="head">
          <h1>{current.label}</h1>
          <div className="row">
            <button className="btn sm" aria-pressed={hidden} aria-label="Esconder valores" title={hidden ? 'Mostrar valores' : 'Esconder valores'} onClick={toggleHidden}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ display: 'block' }}>
                <path d={hidden ? EYE_OFF : EYE} />
              </svg>
            </button>
            {inTab ? null : <a className="btn sm only-phone" href="#mais">‹ Mais</a>}
          </div>
        </div>
        {blocked ? (
          // Sem banco conectado não há o que calcular: melhor dizer isso do que mostrar uma tela de zeros.
          <section className="card" style={{ textAlign: 'center', padding: 40 }}>
            <h2 style={{ marginBottom: 8 }}>Nenhum banco conectado ainda</h2>
            <p className="muted" style={{ marginBottom: 16 }}>Conecte suas contas pelo Open Finance e o app monta tudo sozinho, sem lançamento manual.</p>
            <a className="btn primary" href="#contas">Conectar banco</a>
          </section>
        ) : (
          <Page />
        )}
      </main>
      <ToastBar />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
