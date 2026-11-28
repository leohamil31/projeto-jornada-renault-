import { useEffect, useRef, useState } from 'react';
import { extrairErros, getApontamentos, getAuditoriaSeguranca, getVolumeProducao } from '../api.js';
import { Errors, STATUS, StatusChip, fmtData, fmtDataCurta } from '../ui.jsx';
import { VERIFICACOES_SEGURANCA } from './AuditoriaSegurancaForm.jsx';

const POR_PAGINA = 12;

export default function Historico({ onSelecionar }) {
  const [lista, setLista] = useState([]);
  const [erros, setErros] = useState([]);
  const [detalhe, setDetalhe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [area, setArea] = useState('');
  const [status, setStatus] = useState('');
  const [pagina, setPagina] = useState(1);
  const painel = useRef(null);

  const carregar = () => {
    setLoading(true);
    getApontamentos()
      .then((l) => { setLista([...l].sort((a, b) => b.idApontamento - a.idApontamento)); setErros([]); })
      .catch((e) => setErros(extrairErros(e)))
      .finally(() => setLoading(false));
  };

  useEffect(carregar, []);
  useEffect(() => setPagina(1), [busca, area, status]);
  useEffect(() => { if (detalhe) painel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [detalhe]);

  const ver = async (a) => {
    const [seguranca, volume] = await Promise.all([
      getAuditoriaSeguranca(a.idApontamento).catch(() => null),
      getVolumeProducao(a.idApontamento).catch(() => null),
    ]);
    setDetalhe({ a, seguranca, volume });
  };

  const areas = [...new Set(lista.map((a) => a.nomeArea))].sort();
  const q = busca.trim().toLowerCase();
  const filtrada = lista.filter((a) =>
    (!area || a.nomeArea === area) &&
    (!status || (STATUS[a.status]?.label || a.status) === status) &&
    (!q || [a.nomeUsuario, a.nomeTurno, a.nomeArea, a.observacoes, a.idApontamento].join(' ').toLowerCase().includes(q)));
  const paginas = Math.max(1, Math.ceil(filtrada.length / POR_PAGINA));
  const visiveis = filtrada.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  return (
    <div className="card">
      <div className="titulo-linha">
        <div>
          <h2>Histórico de apontamentos</h2>
          <p className="sub">{filtrada.length} de {lista.length} apontamentos · mais recentes primeiro.</p>
        </div>
        <button type="button" className="btn ghost pequeno" onClick={carregar} disabled={loading}>{loading ? 'Atualizando...' : '↻ Atualizar'}</button>
      </div>
      <Errors erros={erros} />
      <div className="grid filtros" style={{ marginBottom: 14 }}>
        <div>
          <label htmlFor="busca">Buscar</label>
          <input id="busca" type="search" placeholder="Responsável, turno, observação, nº..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div>
          <label htmlFor="f-area">Área</label>
          <select id="f-area" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Todas</option>
            {areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-status">Status</label>
          <select id="f-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            {['Pendente', 'Validado', 'Rejeitado'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {detalhe && (
        <div className="detalhe" ref={painel}>
          <div className="titulo-linha">
            <div>
              <h2>Apontamento #{detalhe.a.idApontamento} <StatusChip status={detalhe.a.status} /></h2>
              <p className="sub">{detalhe.a.nomeArea} · {detalhe.a.nomeTurno} · {detalhe.a.nomeUsuario} · {fmtData(detalhe.a.dataHora)}</p>
            </div>
            <button type="button" className="link" onClick={() => setDetalhe(null)} aria-label="Fechar detalhes">✕ Fechar</button>
          </div>
          {detalhe.a.observacoes && <p className="obs">“{detalhe.a.observacoes}”</p>}
          <div className="detalhe-grid">
            <div>
              <h3>Auditoria de segurança</h3>
              {detalhe.seguranca ? (
                <>
                  <span className={`chip ${detalhe.seguranca.status === 'CONFORME' ? 'ok' : 'bad'}`}>{detalhe.seguranca.status}</span>
                  <ul className="lista-check">
                    {VERIFICACOES_SEGURANCA.map(({ key, label }) => (
                      <li key={key} className={detalhe.seguranca.verificacoes[key] ? 'sim' : 'nao'}>
                        {detalhe.seguranca.verificacoes[key] ? '✓' : '✕'} {label}
                      </li>
                    ))}
                  </ul>
                  {detalhe.seguranca.planoAcao && <p className="sub">Plano de ação: {detalhe.seguranca.planoAcao}</p>}
                </>
              ) : (
                <p className="sub">Sem auditoria. <button className="link" onClick={() => onSelecionar(detalhe.a, 'seguranca')}>Registrar agora</button></p>
              )}
            </div>
            <div>
              <h3>Volume de produção</h3>
              {detalhe.volume ? (
                <p className="volume-grande"><strong>{detalhe.volume.quantidadeProduzida}</strong> peças</p>
              ) : (
                <p className="sub">Sem volume. <button className="link" onClick={() => onSelecionar(detalhe.a, 'volume')}>Registrar agora</button></p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="tabela-scroll">
        <table className="tabela-historico">
          <thead>
            <tr><th>#</th><th>Data</th><th>Área</th><th>Turno</th><th>Responsável</th><th>Status</th><th aria-label="Ações" /></tr>
          </thead>
          <tbody>
            {visiveis.map((a) => (
              <tr key={a.idApontamento} className={detalhe?.a.idApontamento === a.idApontamento ? 'selecionada' : ''}>
                <td className="num">{a.idApontamento}</td>
                <td className="nowrap">{fmtDataCurta(a.dataHora)}</td>
                <td>{a.nomeArea}</td>
                <td className="nowrap">{a.nomeTurno}</td>
                <td>{a.nomeUsuario}</td>
                <td><StatusChip status={a.status} /></td>
                <td className="acoes">
                  <button className="btn-acao" onClick={() => ver(a)}>Detalhes</button>
                  <button className="btn-acao" onClick={() => onSelecionar(a, 'seguranca')} title="Auditoria de segurança">Segurança</button>
                  <button className="btn-acao" onClick={() => onSelecionar(a, 'volume')} title="Volume de produção">Volume</button>
                </td>
              </tr>
            ))}
            {!visiveis.length && <tr><td colSpan="7" className="vazio">{loading ? 'Carregando...' : 'Nenhum apontamento encontrado.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {paginas > 1 && (
        <div className="paginacao">
          <button type="button" className="btn ghost pequeno" onClick={() => setPagina((p) => p - 1)} disabled={pagina === 1}>← Anterior</button>
          <span>Página {pagina} de {paginas}</span>
          <button type="button" className="btn ghost pequeno" onClick={() => setPagina((p) => p + 1)} disabled={pagina === paginas}>Próxima →</button>
        </div>
      )}
    </div>
  );
}
