export function Errors({ erros }) {
  if (!erros || !erros.length) return null;
  return (
    <div className="alert error" role="alert">
      <ul>{erros.map((e, i) => <li key={i}>{e}</li>)}</ul>
    </div>
  );
}

export function Metric({ label, value }) {
  return (
    <div className="metric">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

// Rótulos legíveis para os status do backend (StatusApontamento.java).
export const STATUS = {
  PENDENTE_VALIDACAO: { label: 'Pendente', tom: 'warn' },
  VALIDADO: { label: 'Validado', tom: 'ok' },
  REJEITADO: { label: 'Rejeitado', tom: 'bad' },
  ABERTO: { label: 'Pendente', tom: 'warn' },
};

export function StatusChip({ status }) {
  const s = STATUS[status] || { label: status || '–', tom: '' };
  return <span className={`chip ${s.tom}`}>{s.label}</span>;
}

// Grupo de botões grandes (toque no tablet do posto) que substitui select/radio.
export function Segmented({ opcoes, valor, onChange, nome, colunas }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={nome}
      style={colunas ? { gridTemplateColumns: `repeat(${colunas}, 1fr)` } : undefined}>
      {opcoes.map((o) => (
        <button
          type="button"
          key={o.valor}
          role="radio"
          aria-checked={String(valor) === String(o.valor)}
          className={`seg-opcao ${String(valor) === String(o.valor) ? 'ativo' : ''}`}
          data-tilt
          onClick={() => onChange(o.valor)}
        >
          <span className="seg-selo" aria-hidden="true">✓</span>
          <strong>{o.label}</strong>
          {o.detalhe && <span>{o.detalhe}</span>}
        </button>
      ))}
    </div>
  );
}

export const pct = (v) => (v == null ? '-' : `${Number(v).toFixed(1)}%`);
export const fmtData = (d) => (d ? new Date(d).toLocaleString('pt-BR') : '-');
export const fmtDataCurta = (d) => {
  if (!d) return '–';
  const x = new Date(d);
  return `${x.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
