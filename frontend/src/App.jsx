import { useCallback, useEffect, useState } from 'react';
import ApontamentoForm from './components/ApontamentoForm.jsx';
import AuditoriaSegurancaForm from './components/AuditoriaSegurancaForm.jsx';
import VolumeProducaoForm from './components/VolumeProducaoForm.jsx';
import Historico from './components/Historico.jsx';
import Overview from './components/Overview.jsx';
import { USE_MOCK, getApontamentos, getAuditoriaSeguranca, getVolumeProducao } from './api.js';
import { StatusChip, fmtDataCurta } from './ui.jsx';

const ICONES = {
  apontamento: 'M12 5v14M5 12h14',
  seguranca: 'M12 3 4 7v5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V7l-8-4Zm-3 9 2 2 4-4',
  volume: 'M3 3v18h18M7 15v-3m5 3V7m5 8V5',
  historico: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
};

// A navegação deixa explícita a divisão do sistema:
// operação no posto (gemba) x visão gerencial (Power BI).
const GRUPOS = [
  {
    titulo: 'Operação no posto',
    abas: [
      { id: 'apontamento', label: 'Apontamento' },
      { id: 'seguranca', label: 'Segurança' },
      { id: 'volume', label: 'Volume' },
      { id: 'historico', label: 'Histórico' },
    ],
  },
  { titulo: 'Gestão', abas: [{ id: 'overview', label: 'Overview gerencial' }] },
];

const ETAPAS = [
  { id: 'apontamento', label: 'Apontamento' },
  { id: 'seguranca', label: 'Auditoria de segurança' },
  { id: 'volume', label: 'Volume produzido' },
];

function Icone({ d, size = 18 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Etapas({ aba, feito, onIr, temAtual }) {
  return (
    <ol className="etapas">
      {ETAPAS.map((e, i) => {
        // Na tela de novo apontamento, o fluxo recomeça: nenhuma etapa aparece concluída.
        const concluida = aba !== 'apontamento' && (e.id === 'apontamento' ? temAtual : feito[e.id]);
        const atual = aba === e.id;
        return (
          <li key={e.id} className={`${atual ? 'atual' : ''} ${concluida ? 'feita' : ''}`}>
            <button type="button" data-tilt onClick={() => onIr(e.id)} disabled={e.id !== 'apontamento' && !temAtual}>
              <span className="etapa-num">{concluida ? '✓' : i + 1}</span>
              {e.label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

// Inclinação 3D que segue o mouse em qualquer elemento com data-tilt.
// Só em dispositivos com mouse e quando o usuário não pediu "reduzir movimento".
function useInclinacao3D() {
  useEffect(() => {
    const ok = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!ok) return undefined;
    let atual = null;
    const limpar = (el) => { ['--rx', '--ry', '--gx', '--gy'].forEach((v) => el.style.removeProperty(v)); el.classList.remove('inclinado'); };
    const mover = (e) => {
      const el = e.target.closest?.('[data-tilt]');
      if (atual && atual !== el) { limpar(atual); atual = null; }
      if (!el) return;
      atual = el;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--ry', `${(px - 0.5) * 12}deg`);
      el.style.setProperty('--rx', `${(0.5 - py) * 10}deg`);
      el.style.setProperty('--gx', `${px * 100}%`);
      el.style.setProperty('--gy', `${py * 100}%`);
      el.classList.add('inclinado');
    };
    const sair = () => { if (atual) { limpar(atual); atual = null; } };
    document.addEventListener('pointermove', mover, { passive: true });
    document.addEventListener('pointerleave', sair);
    return () => { document.removeEventListener('pointermove', mover); document.removeEventListener('pointerleave', sair); };
  }, []);
}

export default function App() {
  useInclinacao3D();
  const [aba, setAba] = useState('apontamento');
  const [atual, setAtual] = useState(null);
  const [lista, setLista] = useState([]);
  const [feito, setFeito] = useState({ seguranca: false, volume: false });

  useEffect(() => {
    if (aba === 'historico' || aba === 'overview') return;
    getApontamentos().then((l) => {
      // Mais recente primeiro, independente da ordem devolvida pela API ou pelo mock.
      const ordenada = [...l].sort((a, b) => b.idApontamento - a.idApontamento);
      setLista(ordenada);
      setAtual((cur) => cur || ordenada[0] || null);
    }).catch(() => setLista([]));
  }, [aba]);

  const conferirEtapas = useCallback(() => {
    if (!atual) return setFeito({ seguranca: false, volume: false });
    Promise.all([
      getAuditoriaSeguranca(atual.idApontamento).then(() => true).catch(() => false),
      getVolumeProducao(atual.idApontamento).then(() => true).catch(() => false),
    ]).then(([seguranca, volume]) => setFeito({ seguranca, volume }));
  }, [atual]);

  useEffect(conferirEtapas, [conferirEtapas]);

  const selecionar = (a, destino = 'seguranca') => { setAtual(a); setAba(destino); };
  const escolher = (e) => setAtual(lista.find((x) => String(x.idApontamento) === e.target.value) || null);
  const operacao = ['apontamento', 'seguranca', 'volume'].includes(aba);

  return (
    <>
      <header className="header">
        <div className="header-top">
          <img className="logo-img logo-3d" src={`${import.meta.env.BASE_URL}renault-logo.svg`} alt="Renault" />
          <div className="header-title">
            <strong>Lab Lean Digital</strong>
            <span>Laboratório de Lean Manufacturing · UniSENAI PR</span>
          </div>
          {USE_MOCK && <span className="badge demo">Modo demonstração</span>}
        </div>
        <nav className="nav-grupos" aria-label="Seções">
          {GRUPOS.map((g) => (
            <div className="nav-grupo" key={g.titulo}>
              <span className="nav-titulo">{g.titulo}</span>
              <div className="tabs">
                {g.abas.map((t) => (
                  <button
                    key={t.id}
                    className={`tab ${aba === t.id ? 'active' : ''}`}
                    aria-current={aba === t.id ? 'page' : undefined}
                    onClick={() => setAba(t.id)}
                  >
                    <span className="icon-glass"><Icone d={ICONES[t.id]} /></span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </header>

      <main className={`container ${aba === 'overview' ? 'wide' : ''}`}>
        {/* key = aba: cada troca de tela reinicia a animação de entrada */}
        <div className="tela" key={aba}>
        {operacao && <Etapas aba={aba} feito={feito} temAtual={!!atual} onIr={setAba} />}

        {(aba === 'seguranca' || aba === 'volume') && (
          <div className="card contexto-card">
            {atual ? (
              <>
                <div className="contexto-info">
                  <span className="contexto-id">#{atual.idApontamento}</span>
                  <div>
                    <strong>{atual.nomeArea} · {atual.nomeTurno}</strong>
                    <span>{atual.nomeUsuario} · {fmtDataCurta(atual.dataHora)}</span>
                  </div>
                  <StatusChip status={atual.status} />
                </div>
                <div className="contexto-troca">
                  <label htmlFor="troca-apontamento">Trocar apontamento</label>
                  <select id="troca-apontamento" value={atual.idApontamento} onChange={escolher}>
                    {lista.map((a) => (
                      <option key={a.idApontamento} value={a.idApontamento}>
                        #{a.idApontamento} · {a.nomeArea} · {a.nomeTurno} · {a.nomeUsuario}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <p className="sub" style={{ margin: 0 }}>
                Nenhum apontamento ainda. <button className="link" onClick={() => setAba('apontamento')}>Criar apontamento</button>
              </p>
            )}
          </div>
        )}

        {aba === 'apontamento' && <ApontamentoForm onCriado={(a) => { setLista((l) => [a, ...l]); selecionar(a); }} />}
        {aba === 'seguranca' && atual && (
          <AuditoriaSegurancaForm key={atual.idApontamento} idApontamento={atual.idApontamento}
            onSalvo={() => { conferirEtapas(); }} onProximo={() => setAba('volume')} />
        )}
        {aba === 'volume' && atual && (
          <VolumeProducaoForm key={atual.idApontamento} idApontamento={atual.idApontamento}
            onSalvo={conferirEtapas} onNovo={() => setAba('apontamento')} />
        )}
        {aba === 'historico' && <Historico onSelecionar={selecionar} />}
        {aba === 'overview' && <Overview />}
        </div>
      </main>
    </>
  );
}
