import { useEffect, useMemo, useRef, useState } from 'react';
import {
  USE_MOCK, carregarExemplo, extrairErros, getApontamentos, getAuditoriaSeguranca, getTurnos, getVolumeProducao,
} from '../api.js';
import { Errors, fmtDataCurta } from '../ui.jsx';

// Prévia do overview gerencial. Em produção este painel é o relatório Power BI
// lendo as views vw_bi_* (migration V9); aqui os mesmos indicadores são
// calculados no navegador, com as mesmas regras das medidas DAX
// (bi/powerbi/02_medidas_dax.dax): rejeitados fora dos KPIs, razões de somas,
// divisão por zero = vazio e data de produção do turno que cruza a meia-noite.

const ITENS = [
  { key: 'epiConforme', label: 'EPI' },
  { key: 'protecoesMaquinasConformes', label: 'Proteções de máquinas' },
  { key: 'rotasEmergenciaDesobstruidas', label: 'Rotas de emergência' },
  { key: 'sinalizacaoAdequada', label: 'Sinalização' },
  { key: 'areaSemRiscosEvidentes', label: 'Área sem riscos' },
];
const PERIODOS = [
  { dias: 7, label: 'Últimos 7 dias' },
  { dias: 14, label: 'Últimos 14 dias' },
  { dias: 30, label: 'Últimos 30 dias' },
  { dias: 0, label: 'Todo o período' },
];

const divide = (a, b) => (b ? a / b : null);
const fmtPct = (v) => (v == null ? '–' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const fmtNum = (v) => (v == null ? '–' : Math.round(v).toLocaleString('pt-BR'));
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const diaCurto = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const tom = (v) => (v == null ? '' : v >= 0.95 ? 'ok' : v >= 0.8 ? 'warn' : 'bad');
const ICONE_TOM = { ok: '✓', warn: '!', bad: '✕', '': '·' };
const semMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Mesmo critério da coluna data_producao em vw_bi_apontamento_base.
function dataProducao(dataHora, turno) {
  const d = new Date(dataHora);
  if (turno && turno.horaFim < turno.horaInicio) {
    const hhmmss = d.toTimeString().slice(0, 8);
    if (hhmmss < turno.horaFim) d.setDate(d.getDate() - 1);
  }
  return isoLocal(d);
}

function indicadores(linhas) {
  const validas = linhas.filter((l) => l.valido);
  const comSeg = validas.filter((l) => l.seg);
  const comVol = validas.filter((l) => l.vol);
  const pecas = comVol.reduce((s, l) => s + l.vol.quantidadeProduzida, 0);
  const diasProdutivos = new Set(comVol.map((l) => l.dp)).size;
  const conformes = comSeg.filter((l) => l.seg.status === 'CONFORME').length;
  const itensOk = comSeg.reduce((s, l) => s + ITENS.filter((i) => l.seg.verificacoes?.[i.key]).length, 0);
  return {
    apontamentos: linhas.length,
    validos: validas.length,
    validados: linhas.filter((l) => l.a.status === 'VALIDADO').length,
    rejeitados: linhas.length - validas.length,
    pecas: comVol.length ? pecas : null,
    pecasDia: divide(pecas, diasProdutivos),
    auditorias: comSeg.length,
    pctConformes: divide(conformes, comSeg.length),
    pctItens: divide(itensOk, comSeg.length * ITENS.length),
    acoesSemPlano: comSeg.filter((l) => l.seg.status !== 'CONFORME' && !l.seg.planoAcao?.trim()).length,
    pctDetalhe: divide(validas.filter((l) => l.seg || l.vol).length, validas.length),
    ultimo: linhas.reduce((m, l) => (!m || l.a.dataHora > m ? l.a.dataHora : m), null),
  };
}

// Número que "conta" até o valor ao aparecer ou mudar.
function useContagem(alvo, duracao = 900) {
  const [valor, setValor] = useState(alvo);
  const anterior = useRef(0);
  useEffect(() => {
    if (alvo == null || semMovimento()) { setValor(alvo); anterior.current = alvo ?? 0; return undefined; }
    const de = anterior.current ?? 0;
    const inicio = performance.now();
    let quadro;
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const suave = 1 - (1 - t) ** 3;
      setValor(de + (alvo - de) * suave);
      if (t < 1) quadro = requestAnimationFrame(passo);
      else anterior.current = alvo;
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [alvo, duracao]);
  return valor;
}

function Sparkline({ valores, rotulo }) {
  if (!valores || valores.length < 2) return null;
  const W = 120, H = 34, min = Math.min(...valores), max = Math.max(...valores);
  const x = (i) => 3 + (i * (W - 6)) / (valores.length - 1);
  const y = (v) => H - 4 - ((v - min) / (max - min || 1)) * (H - 8);
  const pontos = valores.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rotulo}>
      <polyline points={pontos} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength="1" className="desenhar" />
      <circle cx={x(valores.length - 1)} cy={y(valores.at(-1))} r="4" fill="var(--yellow)" stroke="var(--black)" strokeWidth="1.5" />
    </svg>
  );
}

function Kpi({ titulo, valor, formato, detalhe, classe, delta, serie, atraso = 0 }) {
  const animado = useContagem(typeof valor === 'number' ? valor : null);
  return (
    <div className={`kpi ${classe || ''}`} data-tilt style={{ animationDelay: `${atraso}ms` }}>
      <span className="kpi-titulo">
        {classe && <span className={`kpi-icone ${classe}`} aria-hidden="true">{ICONE_TOM[classe]}</span>}
        {titulo}
      </span>
      <strong>{typeof valor === 'number' ? formato(animado) : valor}</strong>
      <div className="kpi-rodape">
        <div>
          {delta && <span className={`delta ${delta.tom}`}>{delta.texto}</span>}
          {detalhe && <span className="kpi-detalhe">{detalhe}</span>}
        </div>
        <Sparkline valores={serie} rotulo={`Tendência de ${titulo}`} />
      </div>
    </div>
  );
}

// Escala "redonda" para o eixo: 0, metade e topo.
function topoRedondo(max) {
  if (max <= 0) return 10;
  const ordem = 10 ** Math.floor(Math.log10(max));
  return Math.ceil(max / (ordem / 2)) * (ordem / 2);
}

function GraficoTendencia({ serie }) {
  const [dica, setDica] = useState(null);
  if (!serie.length) return <p className="sub">Sem volume registrado no período.</p>;
  const W = 820, H = 250, esq = 44, dir = 96, topo = 22, base = 208;
  const maxValor = Math.max(...serie.map((s) => s.pecas));
  const teto = topoRedondo(maxValor);
  const media = serie.reduce((s, d) => s + d.pecas, 0) / serie.length;
  const passo = (W - esq - dir) / serie.length;
  const larg = Math.max(6, Math.min(34, passo - 6));
  const Y = (v) => base - ((base - topo) * v) / teto;
  const ultimo = serie.at(-1);
  const pico = serie.reduce((m, s) => (s.pecas > m.pecas ? s : m), serie[0]);
  const mostrarRotuloX = (i) => serie.length <= 16 || i % Math.ceil(serie.length / 14) === 0 || i === serie.length - 1;
  const barra = (x, y, w) => {
    const r = Math.min(4, w / 2, base - y);
    return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
  };

  return (
    <div className="grafico-wrap" onMouseLeave={() => setDica(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="grafico" role="img"
        aria-label={`Peças produzidas por dia. Média de ${fmtNum(media)} peças por dia; pico de ${pico.pecas} em ${diaCurto(pico.dia)}.`}>
        {[0, teto / 2, teto].map((v) => (
          <g key={v}>
            <line x1={esq} x2={W - dir + 8} y1={Y(v)} y2={Y(v)} stroke="var(--grid)" />
            <text x={esq - 8} y={Y(v) + 4} textAnchor="end" className="eixo">{fmtNum(v)}</text>
          </g>
        ))}
        {serie.map((s, i) => {
          const x = esq + i * passo + (passo - larg) / 2;
          const destaque = s === ultimo;
          return (
            <g key={s.dia}>
              <path d={barra(x, Y(s.pecas), larg)} className={`barra-dia ${s.pecas >= media ? 'acima' : 'abaixo'} ${destaque ? 'destaque' : ''} ${dica?.dia === s.dia ? 'hover' : ''}`}
                style={{ animationDelay: `${i * 35}ms` }} />
              {mostrarRotuloX(i) && <text x={x + larg / 2} y={base + 18} textAnchor="middle" className="eixo">{diaCurto(s.dia)}</text>}
              {(destaque || s === pico) && (
                <text x={x + larg / 2} y={Y(s.pecas) - 8} textAnchor="middle" className="rotulo-valor">{s.pecas}</text>
              )}
              <rect x={esq + i * passo} y={topo} width={passo} height={base - topo} fill="transparent"
                onMouseEnter={() => setDica({ dia: s.dia, pecas: s.pecas, x: ((x + larg / 2) / W) * 100, y: (Y(s.pecas) / H) * 100 })} />
            </g>
          );
        })}
        <line x1={esq} x2={W - dir + 8} y1={Y(media)} y2={Y(media)} className="linha-media" />
        <text x={W - dir + 14} y={Y(media) - 4} className="rotulo-media">média</text>
        <text x={W - dir + 14} y={Y(media) + 12} className="rotulo-media forte">{fmtNum(media)}/dia</text>
        <line x1={esq} x2={W - dir + 8} y1={base} y2={base} stroke="var(--axis)" />
      </svg>
      {dica && (
        <div className="dica-grafico" style={{ left: `${dica.x}%`, top: `${dica.y}%` }} role="status">
          <strong>{fmtNum(dica.pecas)} peças</strong>
          <span>{diaCurto(dica.dia)} · {dica.pecas >= media ? '+' : ''}{fmtNum(dica.pecas - media)} vs média</span>
        </div>
      )}
    </div>
  );
}

// Lista de barras horizontais (ranking): nome, barra e número alinhados.
function Ranking({ linhas, formato, classe }) {
  const max = Math.max(...linhas.map((l) => l.valor), 1);
  return (
    <div className="ranking">
      {linhas.map((l, i) => (
        <div className="ranking-linha" key={l.nome} title={l.dica}>
          <span className="ranking-nome">{l.nome}</span>
          <div className="ranking-trilho">
            <div className={`ranking-barra ${classe || ''} ${l.tom || ''}`} style={{ width: `${(l.valor / max) * 100}%`, animationDelay: `${i * 80}ms` }} />
          </div>
          <span className="ranking-valor">{formato(l)}</span>
        </div>
      ))}
    </div>
  );
}

// Uma barra por item contra o limite de 100% (lista de medidores), com ícone + rótulo de status.
function Medidores({ itens }) {
  return (
    <div className="ranking">
      {itens.map((i, n) => (
        <div className="ranking-linha" key={i.label}>
          <span className="ranking-nome">{i.label}</span>
          <div className="ranking-trilho medidor">
            <div className={`ranking-barra status ${tom(i.valor)}`} style={{ width: `${(i.valor ?? 0) * 100}%`, animationDelay: `${n * 80}ms` }} />
            <span className="marca-meta" style={{ left: '95%' }} title="Referência 95%" />
          </div>
          <span className="ranking-valor">
            <span className={`kpi-icone ${tom(i.valor)}`} aria-hidden="true">{ICONE_TOM[tom(i.valor)]}</span>{fmtPct(i.valor)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Overview() {
  const [linhas, setLinhas] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [erros, setErros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [area, setArea] = useState('');
  const [turno, setTurno] = useState('');
  const [periodo, setPeriodo] = useState(14);

  const carregar = async () => {
    setLoading(true);
    try {
      const [aps, ts] = await Promise.all([getApontamentos(), getTurnos()]);
      const detalhes = await Promise.all(aps.map((a) => Promise.all([
        getAuditoriaSeguranca(a.idApontamento).catch(() => null),
        getVolumeProducao(a.idApontamento).catch(() => null),
      ])));
      setTurnos(ts);
      setLinhas(aps.map((a, i) => ({
        a,
        seg: detalhes[i][0],
        vol: detalhes[i][1],
        dp: dataProducao(a.dataHora, ts.find((t) => t.nome === a.nomeTurno)),
        valido: a.status !== 'REJEITADO',
      })));
      setErros([]);
    } catch (e) {
      setErros(extrairErros(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { carregar(); }, []);

  const gerarExemplo = async () => { await carregarExemplo(); carregar(); };

  const areas = useMemo(() => [...new Set(linhas.map((l) => l.a.nomeArea))].sort(), [linhas]);
  const nomesTurno = turnos.length ? turnos.map((t) => t.nome) : [...new Set(linhas.map((l) => l.a.nomeTurno))];

  // Janela atual e janela anterior de mesmo tamanho (para as variações dos cartões).
  const { filtradas, anteriores } = useMemo(() => {
    const doFiltro = linhas.filter((l) => (!area || l.a.nomeArea === area) && (!turno || l.a.nomeTurno === turno));
    if (!periodo) return { filtradas: doFiltro, anteriores: null };
    const d1 = new Date(); d1.setDate(d1.getDate() - periodo + 1);
    const d0 = new Date(); d0.setDate(d0.getDate() - 2 * periodo + 1);
    const corte = isoLocal(d1), corteAnterior = isoLocal(d0);
    return {
      filtradas: doFiltro.filter((l) => l.dp >= corte),
      anteriores: doFiltro.filter((l) => l.dp >= corteAnterior && l.dp < corte),
    };
  }, [linhas, area, turno, periodo]);

  const k = indicadores(filtradas);
  const kAnt = anteriores && anteriores.length ? indicadores(anteriores) : null;

  const porDia = useMemo(() => {
    const mapa = {};
    filtradas.filter((l) => l.valido).forEach((l) => {
      const d = (mapa[l.dp] ||= { dia: l.dp, pecas: 0, aud: 0, conf: 0 });
      if (l.vol) d.pecas += l.vol.quantidadeProduzida;
      if (l.seg) { d.aud += 1; if (l.seg.status === 'CONFORME') d.conf += 1; }
    });
    return Object.values(mapa).sort((a, b) => a.dia.localeCompare(b.dia));
  }, [filtradas]);
  const serie = porDia.filter((d) => d.pecas > 0);

  const deltaPct = (atual, ant) => {
    if (atual == null || ant == null || !ant) return null;
    const v = (atual - ant) / ant;
    return { texto: `${v >= 0 ? '▲' : '▼'} ${fmtPct(Math.abs(v))} vs período anterior`, tom: v >= 0 ? 'sobe' : 'desce' };
  };
  const deltaPp = (atual, ant) => {
    if (atual == null || ant == null) return null;
    const v = (atual - ant) * 100;
    return { texto: `${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} p.p. vs período anterior`, tom: v >= 0 ? 'sobe' : 'desce' };
  };

  const auditadas = filtradas.filter((l) => l.valido && l.seg);
  const itens = ITENS.map((i) => ({ label: i.label, valor: divide(auditadas.filter((l) => l.seg.verificacoes?.[i.key]).length, auditadas.length) }));

  // Pareto: itens com não conformidade, do mais frequente ao menos, com % acumulado.
  const pareto = useMemo(() => {
    const contagem = ITENS.map((i) => ({ nome: i.label, valor: auditadas.filter((l) => l.seg.verificacoes?.[i.key] === false).length }))
      .filter((c) => c.valor > 0)
      .sort((a, b) => b.valor - a.valor);
    const total = contagem.reduce((s, c) => s + c.valor, 0);
    let acc = 0;
    return contagem.map((c) => { acc += c.valor; return { ...c, acumulado: acc / total }; });
  }, [auditadas]);

  const porArea = (area ? [area] : areas).map((ar) => {
    const ka = indicadores(filtradas.filter((l) => l.a.nomeArea === ar));
    return { nome: ar, valor: ka.pecas || 0, dica: `${fmtNum(ka.pecas)} peças · ${fmtPct(ka.pctConformes)} das auditorias conformes` };
  }).sort((a, b) => b.valor - a.valor);

  const matrizAreas = area ? [area] : areas;
  const matrizTurnos = turno ? [turno] : nomesTurno;
  const celulas = matrizAreas.flatMap((ar) => matrizTurnos.map((t) => indicadores(filtradas.filter((l) => l.a.nomeArea === ar && l.a.nomeTurno === t)).pecas || 0));
  const maxCelula = Math.max(...celulas, 1);
  // Rampa sequencial de um só tom (amarelo Renault), do claro (pouco) ao escuro (muito).
  const corCelula = (v) => `color-mix(in oklab, var(--yellow) ${Math.round(12 + (v / maxCelula) * 78)}%, #ffffff)`;

  return (
    <>
      <div className="card overview-aviso">
        <h2>Overview gerencial <span className="badge">Prévia do Power BI</span></h2>
        <p className="sub">
          No laboratório, este painel é o relatório Power BI que lê as views analíticas do MySQL (atualizado pelo gateway, sem
          interferir nos registros do posto). Aqui os mesmos indicadores são calculados com os dados {USE_MOCK ? 'do modo demonstração' : 'da API'},
          com as mesmas regras: apontamentos rejeitados ficam fora e o 3º turno conta no dia em que começou.
        </p>
        <Errors erros={erros} />
        <div className="grid filtros">
          <div>
            <label htmlFor="ov-periodo">Período</label>
            <select id="ov-periodo" value={periodo} onChange={(e) => setPeriodo(Number(e.target.value))}>
              {PERIODOS.map((p) => <option key={p.dias} value={p.dias}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ov-area">Área</label>
            <select id="ov-area" value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Todas</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="ov-turno">Turno</label>
            <select id="ov-turno" value={turno} onChange={(e) => setTurno(e.target.value)}>
              <option value="">Todos</option>
              {nomesTurno.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="actions">
          <button type="button" className="btn" onClick={carregar} disabled={loading}>{loading ? 'Atualizando...' : 'Atualizar dados'}</button>
          {USE_MOCK && (
            <button type="button" className="btn ghost" onClick={gerarExemplo} disabled={loading}>
              {linhas.length ? 'Adicionar 14 dias de exemplo' : 'Gerar dados de exemplo'}
            </button>
          )}
        </div>
      </div>

      {!loading && !linhas.length ? (
        <div className="card vazio-overview">
          <div className="vazio-icone" aria-hidden="true">▦</div>
          <p className="sub">
            Ainda não há apontamentos. {USE_MOCK ? 'Use "Gerar dados de exemplo" para ver o painel preenchido, ou registre apontamentos nas outras abas.' : 'Registre apontamentos nas outras abas.'}
          </p>
        </div>
      ) : (
        <>
          <div className="kpis" key={`${periodo}-${area}-${turno}`}>
            <Kpi atraso={0} titulo="Peças produzidas" valor={k.pecas} formato={fmtNum}
              detalhe={k.pecasDia == null ? null : `${fmtNum(k.pecasDia)} por dia produtivo`}
              delta={deltaPct(k.pecas, kAnt?.pecas)} serie={serie.map((d) => d.pecas)} />
            <Kpi atraso={60} titulo="Auditorias conformes" valor={k.pctConformes} formato={fmtPct} classe={tom(k.pctConformes)}
              detalhe={`${k.auditorias} auditorias · meta 100%`} delta={deltaPp(k.pctConformes, kAnt?.pctConformes)}
              serie={porDia.filter((d) => d.aud).map((d) => d.conf / d.aud)} />
            <Kpi atraso={120} titulo="Itens de segurança conformes" valor={k.pctItens} formato={fmtPct} classe={tom(k.pctItens)}
              detalhe={`${k.auditorias * ITENS.length} itens verificados`} delta={deltaPp(k.pctItens, kAnt?.pctItens)} />
            <Kpi atraso={180} titulo="Não conformidades sem plano" valor={k.acoesSemPlano} formato={fmtNum} classe={k.acoesSemPlano ? 'bad' : 'ok'}
              detalhe="precisam de plano de ação no posto" />
            <Kpi atraso={240} titulo="Apontamentos válidos" valor={k.validos} formato={fmtNum}
              detalhe={`${fmtPct(divide(k.validados, k.apontamentos))} validados · ${k.rejeitados} rejeitados`} />
            <Kpi atraso={300} titulo="Apontamentos com detalhe" valor={k.pctDetalhe} formato={fmtPct} classe={tom(k.pctDetalhe)}
              detalhe="completude do registro no gemba" />
            <Kpi atraso={360} titulo="OEE" valor="–" detalhe="aparece quando a apuração de OEE for registrada no posto" />
            <Kpi atraso={420} titulo="Último apontamento" valor={k.ultimo ? fmtDataCurta(k.ultimo) : '–'} detalhe="atualidade dos dados" />
          </div>

          <div className="card">
            <div className="titulo-linha">
              <div>
                <h2>Peças produzidas por dia</h2>
                <p className="sub">Amarelo: dia na média ou acima · vermelho: abaixo da média. Por data de produção; o 3º turno após a meia-noite conta no dia em que começou.</p>
              </div>
              <div className="legenda">
                <span><i className="leg-barra acima" /> na média ou acima</span>
                <span><i className="leg-barra abaixo" /> abaixo da média</span>
                <span><i className="leg-barra contorno" /> mais recente</span>
                <span><i className="leg-media" /> média do período</span>
              </div>
            </div>
            <GraficoTendencia serie={serie} />
          </div>

          <div className="overview-duas">
            <div className="card">
              <h2>Mapa de calor · Área × turno</h2>
              <p className="sub">Cor = peças produzidas (mais escuro, mais peças). Selo = % de auditorias de segurança conformes.</p>
              <div className="tabela-scroll">
                <table className="matriz calor">
                  <thead>
                    <tr><th>Área</th>{matrizTurnos.map((t) => <th key={t}>{t}</th>)}<th>Total</th></tr>
                  </thead>
                  <tbody>
                    {matrizAreas.map((ar) => {
                      const daArea = filtradas.filter((l) => l.a.nomeArea === ar);
                      const tot = indicadores(daArea);
                      return (
                        <tr key={ar}>
                          <td><strong>{ar}</strong></td>
                          {matrizTurnos.map((t) => {
                            const c = indicadores(daArea.filter((l) => l.a.nomeTurno === t));
                            return (
                              <td key={t} className="celula-calor" style={{ background: corCelula(c.pecas || 0) }}
                                title={`${ar} · ${t}: ${fmtNum(c.pecas)} peças, ${fmtPct(c.pctConformes)} conformes`}>
                                <div className="celula-num">{fmtNum(c.pecas)}</div>
                                <span className={`mini ${tom(c.pctConformes)}`}>{ICONE_TOM[tom(c.pctConformes)]} {fmtPct(c.pctConformes)}</span>
                              </td>
                            );
                          })}
                          <td className="celula-total">
                            <div className="celula-num">{fmtNum(tot.pecas)}</div>
                            <span className={`mini ${tom(tot.pctConformes)}`}>{ICONE_TOM[tom(tot.pctConformes)]} {fmtPct(tot.pctConformes)}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="escala-calor" aria-hidden="true">
                <span>menos peças</span><i /><span>mais peças</span>
              </div>
            </div>
            <div className="card">
              <h2>Peças por área</h2>
              <p className="sub">Ranking do período selecionado.</p>
              <Ranking linhas={porArea} formato={(l) => fmtNum(l.valor)} />
            </div>
          </div>

          <div className="overview-duas">
            <div className="card">
              <h2>Segurança por item</h2>
              <p className="sub">% de auditorias em que o item estava conforme. A marca vertical indica a referência de 95%.</p>
              <Medidores itens={itens} />
            </div>
            <div className="card">
              <h2>Pareto das não conformidades</h2>
              <p className="sub">Onde agir primeiro: itens mais reprovados e participação acumulada no total.</p>
              {pareto.length ? (
                <Ranking linhas={pareto} classe="critico"
                  formato={(l) => `${l.valor} · ${fmtPct(l.acumulado)} acum.`} />
              ) : (
                <p className="sub">Nenhuma não conformidade no período. ✓</p>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
