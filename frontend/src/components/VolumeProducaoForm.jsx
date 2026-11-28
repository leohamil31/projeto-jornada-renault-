import { useEffect, useState } from 'react';
import { criarVolumeProducao, extrairErros, getVolumeProducao } from '../api.js';
import { Errors } from '../ui.jsx';

const AJUSTES = [-10, -1, 1, 10];

export default function VolumeProducaoForm({ idApontamento, onSalvo, onNovo }) {
  const [quantidadeProduzida, setQuantidadeProduzida] = useState('');
  const [existente, setExistente] = useState(null);
  const [erros, setErros] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);

  // Mostra o volume já registrado: salvar de novo substitui o valor (mesmo comportamento da API).
  useEffect(() => {
    getVolumeProducao(idApontamento)
      .then((v) => { setExistente(v); setQuantidadeProduzida(String(v.quantidadeProduzida)); })
      .catch(() => setExistente(null));
  }, [idApontamento]);

  const ajustar = (delta) => setQuantidadeProduzida((q) => String(Math.max(0, (Number(q) || 0) + delta)));

  const submit = async (e) => {
    e.preventDefault();
    setErros([]);
    setResultado(null);
    if (quantidadeProduzida === '' || !Number.isInteger(Number(quantidadeProduzida)) || Number(quantidadeProduzida) < 0) {
      return setErros(['Informe um volume produzido em número inteiro igual ou maior que zero.']);
    }

    setLoading(true);
    try {
      const salvo = await criarVolumeProducao({ idApontamento, quantidadeProduzida: Number(quantidadeProduzida) });
      setResultado(salvo);
      setExistente(salvo);
      onSalvo?.();
    } catch (err) {
      setErros(extrairErros(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>Volume de produção</h2>
      <p className="sub">Informe a quantidade total de peças produzidas neste apontamento.</p>
      <Errors erros={erros} />
      {resultado && (
        <div className="alert success" role="status">
          Volume registrado: <strong>{resultado.quantidadeProduzida} peças</strong>. Apontamento concluído.
          {onNovo && <button type="button" className="link forte" onClick={onNovo}>Novo apontamento →</button>}
        </div>
      )}
      {existente && !resultado && (
        <div className="alert info" role="status">
          Já existe um volume registrado para este apontamento ({existente.quantidadeProduzida} peças). Salvar de novo substitui o valor.
        </div>
      )}

      <label htmlFor="quantidade-produzida">Quantidade produzida (peças)</label>
      <div className="contador">
        {AJUSTES.slice(0, 2).map((d) => (
          <button type="button" key={d} className="contador-btn" onClick={() => ajustar(d)} aria-label={`Diminuir ${-d}`}>{d}</button>
        ))}
        <input
          id="quantidade-produzida"
          className="contador-valor"
          type="number"
          inputMode="numeric"
          min="0"
          step="1"
          placeholder="0"
          value={quantidadeProduzida}
          onChange={(e) => setQuantidadeProduzida(e.target.value)}
          required
        />
        {AJUSTES.slice(2).map((d) => (
          <button type="button" key={d} className="contador-btn" onClick={() => ajustar(d)} aria-label={`Aumentar ${d}`}>+{d}</button>
        ))}
      </div>
      <div className="actions">
        <button className="btn btn-grande" disabled={loading}>{loading ? 'Salvando...' : existente ? 'Atualizar volume' : 'Salvar volume de produção'}</button>
      </div>
    </form>
  );
}
