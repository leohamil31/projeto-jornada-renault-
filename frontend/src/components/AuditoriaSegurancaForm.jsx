import { useState } from 'react';
import { criarAuditoriaSeguranca, extrairErros } from '../api.js';
import { Errors } from '../ui.jsx';

export const VERIFICACOES_SEGURANCA = [
  { key: 'epiConforme', label: 'EPIs adequados e em boas condições' },
  { key: 'protecoesMaquinasConformes', label: 'Proteções e dispositivos de segurança das máquinas em condições de uso' },
  { key: 'rotasEmergenciaDesobstruidas', label: 'Rotas de fuga e equipamentos de emergência desobstruídos' },
  { key: 'sinalizacaoAdequada', label: 'Sinalização de segurança visível e adequada' },
  { key: 'areaSemRiscosEvidentes', label: 'Área sem riscos evidentes, como piso escorregadio ou cabos expostos' },
];

const vazio = {
  verificacoes: Object.fromEntries(VERIFICACOES_SEGURANCA.map(({ key }) => [key, null])),
  planoAcao: '',
};

export default function AuditoriaSegurancaForm({ idApontamento, onSalvo, onProximo }) {
  const [form, setForm] = useState(vazio);
  const [erros, setErros] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);

  const respostas = Object.values(form.verificacoes);
  const respondidas = respostas.filter((v) => v !== null).length;
  const naoConformes = respostas.filter((v) => v === false).length;

  const setVerificacao = (key, value) => {
    setForm((current) => ({ ...current, verificacoes: { ...current.verificacoes, [key]: value } }));
  };
  const todosConformes = () => {
    setForm((current) => ({
      ...current,
      verificacoes: Object.fromEntries(Object.entries(current.verificacoes).map(([k, v]) => [k, v === null ? true : v])),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setErros([]);
    setResultado(null);
    const naoRespondidas = VERIFICACOES_SEGURANCA.filter(({ key }) => form.verificacoes[key] === null);
    if (naoRespondidas.length) {
      return setErros(naoRespondidas.map(({ label }) => `Responda à verificação: ${label}.`));
    }
    if (naoConformes && !form.planoAcao.trim()) {
      return setErros(['Informe o plano de ação para os itens não conformes.']);
    }

    setLoading(true);
    try {
      setResultado(await criarAuditoriaSeguranca({
        idApontamento,
        verificacoes: form.verificacoes,
        planoAcao: form.planoAcao.trim() || null,
      }));
      setForm(vazio);
      onSalvo?.();
    } catch (err) {
      setErros(extrairErros(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <div className="titulo-linha">
        <div>
          <h2>Auditoria de segurança</h2>
          <p className="sub">Verifique os principais riscos da área. Esta checklist não substitui os procedimentos de segurança da unidade.</p>
        </div>
        <div className="progresso" aria-live="polite">
          <strong>{respondidas}/{VERIFICACOES_SEGURANCA.length}</strong>
          <span>respondidos</span>
        </div>
      </div>
      <div className="barra-progresso" aria-hidden="true">
        <div style={{ width: `${(respondidas / VERIFICACOES_SEGURANCA.length) * 100}%` }} />
      </div>
      <Errors erros={erros} />
      {resultado && (
        <div className={`alert ${resultado.status === 'CONFORME' ? 'success' : 'error'}`} role="status">
          Auditoria #{resultado.idAuditoriaSeguranca} registrada: {resultado.status === 'CONFORME' ? 'todos os itens conformes.' : 'há itens que precisam de ação.'}
          {onProximo && <button type="button" className="link forte" onClick={onProximo}>Informar volume produzido →</button>}
        </div>
      )}

      <div className="actions" style={{ marginTop: 4, marginBottom: 14 }}>
        <button type="button" className="btn ghost pequeno" onClick={todosConformes} disabled={respondidas === VERIFICACOES_SEGURANCA.length}>
          ✓ Marcar restantes como conformes
        </button>
      </div>

      <div className="checklist">
        {VERIFICACOES_SEGURANCA.map(({ key, label }, i) => {
          const v = form.verificacoes[key];
          return (
            <div className={`check-item ${v === true ? 'sim' : v === false ? 'nao' : ''}`} key={key} role="group" aria-label={label}>
              <span className="check-num">{i + 1}</span>
              <span className="check-texto">{label}</span>
              <div className="check-botoes">
                <button type="button" aria-pressed={v === true} className={`check-btn sim ${v === true ? 'ativo' : ''}`} onClick={() => setVerificacao(key, true)}>
                  ✓ Conforme
                </button>
                <button type="button" aria-pressed={v === false} className={`check-btn nao ${v === false ? 'ativo' : ''}`} onClick={() => setVerificacao(key, false)}>
                  ✕ Não conforme
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {naoConformes > 0 && (
        <div className="plano-acao">
          <label htmlFor="plano-acao">
            Plano de ação <span className="obrigatorio">obrigatório · {naoConformes} {naoConformes === 1 ? 'item não conforme' : 'itens não conformes'}</span>
          </label>
          <textarea
            id="plano-acao"
            value={form.planoAcao}
            onChange={(e) => setForm((current) => ({ ...current, planoAcao: e.target.value }))}
            placeholder="O que será feito, por quem e até quando"
            required
          />
        </div>
      )}

      <div className="actions">
        <button className="btn btn-grande" disabled={loading}>{loading ? 'Salvando...' : 'Salvar auditoria de segurança'}</button>
      </div>
    </form>
  );
}
