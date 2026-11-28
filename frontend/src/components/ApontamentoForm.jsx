import { useEffect, useState } from 'react';
import { criarApontamento, extrairErros, getAreas, getTurnos, TIPOS_INDICADOR, USUARIOS } from '../api.js';
import { Errors, Segmented } from '../ui.jsx';
import Lab3D from './Lab3D.jsx';

const vazio = { idArea: '', idTurno: '', idUsuario: '', idTipoIndicador: '', observacoes: '' };

// Turno em andamento agora (trata o turno que cruza a meia-noite).
function turnoAtual(turnos) {
  const agora = new Date().toTimeString().slice(0, 8);
  const t = turnos.find(({ horaInicio, horaFim }) => (horaFim > horaInicio
    ? agora >= horaInicio && agora < horaFim
    : agora >= horaInicio || agora < horaFim));
  return t ? String(t.idTurno) : '';
}

export default function ApontamentoForm({ onCriado }) {
  const [areas, setAreas] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [erros, setErros] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(vazio);

  useEffect(() => {
    Promise.all([getAreas(), getTurnos()])
      .then(([a, t]) => {
        setAreas(a);
        setTurnos(t);
        setForm((f) => ({ ...f, idTurno: f.idTurno || turnoAtual(t) }));
      })
      .catch((e) => setErros(extrairErros(e)));
  }, []);

  const setValor = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const set = (k) => (e) => setValor(k)(e.target.value);

  const submit = async (e) => {
    e.preventDefault();
    setErros([]);
    const faltando = [];
    if (!form.idArea) faltando.push('Selecione a área.');
    if (!form.idTurno) faltando.push('Selecione o turno.');
    if (!form.idUsuario) faltando.push('Selecione o responsável.');
    if (!form.idTipoIndicador) faltando.push('Selecione o tipo de indicador.');
    if (!form.observacoes.trim()) faltando.push('Informe as observações.');
    if (faltando.length) return setErros(faltando);

    setLoading(true);
    try {
      const criado = await criarApontamento({
        idArea: Number(form.idArea),
        idTurno: Number(form.idTurno),
        idUsuario: Number(form.idUsuario),
        idTipoIndicador: Number(form.idTipoIndicador),
        observacoes: form.observacoes.trim(),
      });
      setForm({ ...vazio, idTurno: turnoAtual(turnos) });
      onCriado(criado);
    } catch (err) {
      setErros(extrairErros(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>Novo apontamento</h2>
      <p className="sub">Registre o que está acontecendo no posto. Em seguida o sistema leva você para a auditoria de segurança e o volume produzido.</p>
      <Errors erros={erros} />

      {areas.length > 0 && <Lab3D areas={areas} selecionada={form.idArea} onSelecionar={setValor('idArea')} />}

      <div className="campo">
        <label>Área</label>
        <Segmented nome="Área" valor={form.idArea} onChange={setValor('idArea')} colunas={areas.length || 3}
          opcoes={areas.map((a) => ({ valor: a.idArea, label: a.nome, detalhe: a.codigo }))} />
      </div>

      <div className="campo">
        <label>Turno {form.idTurno && form.idTurno === turnoAtual(turnos) && <span className="dica">em andamento agora</span>}</label>
        <Segmented nome="Turno" valor={form.idTurno} onChange={setValor('idTurno')} colunas={turnos.length || 3}
          opcoes={turnos.map((t) => ({ valor: t.idTurno, label: t.nome, detalhe: `${t.horaInicio?.slice(0, 5)}–${t.horaFim?.slice(0, 5)}` }))} />
      </div>

      <div className="campo">
        <label>Tipo de registro</label>
        <Segmented nome="Tipo de registro" valor={form.idTipoIndicador} onChange={setValor('idTipoIndicador')} colunas={3}
          opcoes={TIPOS_INDICADOR.map((t) => ({ valor: t.id, label: t.nome }))} />
      </div>

      <div className="grid">
        <div>
          <label htmlFor="responsavel">Responsável / Operador</label>
          <select id="responsavel" value={form.idUsuario} onChange={set('idUsuario')}>
            <option value="">Selecione...</option>
            {USUARIOS.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </div>
        <div className="full">
          <label htmlFor="observacoes">Observações</label>
          <textarea id="observacoes" value={form.observacoes} onChange={set('observacoes')}
            placeholder="Ex.: início da produção do lote, troca de ferramenta às 10h, falta de peça na linha" />
        </div>
      </div>
      <div className="actions">
        <button className="btn btn-grande" disabled={loading}>{loading ? 'Salvando...' : 'Criar apontamento e seguir'}</button>
      </div>
    </form>
  );
}
