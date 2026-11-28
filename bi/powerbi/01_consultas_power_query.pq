// ==========================================================
// 01_consultas_power_query.pq
// Consultas Power Query (M) do modelo "Overview Lab Lean".
// Como usar: Power BI Desktop > Transformar dados > Nova fonte >
// Consulta nula > Editor avançado > colar cada bloco em uma
// consulta com o NOME indicado no cabeçalho do bloco.
// ==========================================================


// ---------- PARÂMETROS (Gerenciar parâmetros > Novo) ----------
// pServidor  (Texto)  ex.: "localhost" ou "192.168.0.50:3306"
// pBanco     (Texto)  "laboratorio_lean"
// Trocar o servidor (dev -> laboratório) passa a ser 1 clique.


// ========== CONSULTA: FonteMySQL  (NÃO carregar) ==========
// Uma única fonte de dados estática = uma única credencial no
// gateway e nenhum alerta de "fonte de dados dinâmica" no Service.
let
    Fonte = MySQL.Database(pServidor, pBanco, [CommandTimeout = #duration(0, 0, 5, 0)])
in
    Fonte


// ========== CONSULTA: fnView  (função auxiliar, NÃO carregar) ==========
// Clique direito na consulta > desmarcar "Habilitar carga".
(nomeView as text, tipos as list) as table =>
let
    Tabela   = FonteMySQL{[Schema = pBanco, Item = nomeView]}[Data],
    Tipada   = Table.TransformColumnTypes(Tabela, tipos, "pt-BR")
in
    Tipada


// ========== CONSULTA: dCalendario ==========
let
    T = fnView("vw_bi_dim_calendario", {
        {"data", type date}, {"ano", Int64.Type}, {"mes", Int64.Type},
        {"nome_mes", type text}, {"nome_mes_abrev", type text},
        {"ano_mes_num", Int64.Type}, {"ano_mes", type text},
        {"trimestre", Int64.Type}, {"ano_trimestre", type text},
        {"semana_iso", Int64.Type}, {"dia", Int64.Type},
        {"dia_semana", type text}, {"dia_semana_num", Int64.Type},
        {"is_dia_util", Int64.Type}
    })
in
    T


// ========== CONSULTA: dArea ==========
let
    T = fnView("vw_bi_dim_area", {
        {"id_area", Int64.Type}, {"area_codigo", type text},
        {"area_nome", type text}, {"descricao", type text}, {"ativo", Int64.Type}
    }),
    SemNulo = Table.ReplaceValue(T, null, "(sem descrição)", Replacer.ReplaceValue, {"descricao"})
in
    SemNulo


// ========== CONSULTA: dTurno ==========
let
    T = fnView("vw_bi_dim_turno", {
        {"id_turno", Int64.Type}, {"turno_codigo", type text}, {"turno_nome", type text},
        {"hora_inicio", type time}, {"hora_fim", type time}, {"cruza_meia_noite", Int64.Type}
    })
in
    T


// ========== CONSULTA: dUsuario ==========
let
    T = fnView("vw_bi_dim_usuario", {
        {"id_usuario", Int64.Type}, {"usuario_nome", type text},
        {"usuario_perfil", type text}, {"ativo", Int64.Type}
    })
in
    T


// ========== CONSULTA: dTipoIndicador ==========
let
    T = fnView("vw_bi_dim_tipo_indicador", {
        {"id_tipo_indicador", Int64.Type}, {"tipo_codigo", type text}, {"tipo_nome", type text}
    })
in
    T


// ========== CONSULTA: dEquipamento ==========
let
    T = fnView("vw_bi_dim_equipamento", {
        {"id_equipamento", Int64.Type}, {"id_area", Int64.Type},
        {"equipamento_codigo", type text}, {"equipamento_nome", type text},
        {"tempo_ciclo_ideal_segundos", type number}, {"ativo", Int64.Type}
    })
in
    T


// ========== CONSULTA: dMotivoParada ==========
let
    T = fnView("vw_bi_dim_motivo_parada", {
        {"id_motivo_parada", Int64.Type}, {"motivo_codigo", type text},
        {"motivo_descricao", type text}, {"motivo_categoria", type text}
    })
in
    T


// ========== CONSULTA: fApontamento ==========
let
    T = fnView("vw_bi_fato_apontamento", {
        {"id_apontamento", Int64.Type}, {"id_area", Int64.Type}, {"id_turno", Int64.Type},
        {"id_usuario", Int64.Type}, {"id_tipo_indicador", Int64.Type},
        {"data_hora", type datetime}, {"data_producao", type date}, {"hora", Int64.Type},
        {"status", type text}, {"considerar_kpi", Int64.Type}, {"tem_observacao", Int64.Type},
        {"tem_seguranca", Int64.Type}, {"tem_volume", Int64.Type},
        {"tem_oee", Int64.Type}, {"tem_5s", Int64.Type}
    })
in
    T


// ========== CONSULTA: fVolume ==========
let
    T = fnView("vw_bi_fato_volume", {
        {"id_volume_producao", Int64.Type}, {"id_apontamento", Int64.Type},
        {"id_area", Int64.Type}, {"id_turno", Int64.Type}, {"id_usuario", Int64.Type},
        {"data_hora", type datetime}, {"data_producao", type date}, {"hora", Int64.Type},
        {"status", type text}, {"quantidade_produzida", Int64.Type}
    }),
    SemNulo = Table.ReplaceValue(T, null, 0, Replacer.ReplaceValue, {"quantidade_produzida"})
in
    SemNulo


// ========== CONSULTA: fSeguranca ==========
let
    T = fnView("vw_bi_fato_seguranca", {
        {"id_auditoria_seguranca", Int64.Type}, {"id_apontamento", Int64.Type},
        {"id_area", Int64.Type}, {"id_turno", Int64.Type}, {"id_usuario", Int64.Type},
        {"data_hora", type datetime}, {"data_producao", type date},
        {"status_apontamento", type text}, {"status_auditoria", type text},
        {"item_epi", Int64.Type}, {"item_protecoes_maquinas", Int64.Type},
        {"item_rotas_emergencia", Int64.Type}, {"item_sinalizacao", Int64.Type},
        {"item_sem_riscos", Int64.Type}, {"itens_verificados", Int64.Type},
        {"itens_conformes", Int64.Type}, {"auditoria_conforme", Int64.Type},
        {"tem_plano_acao", Int64.Type}, {"plano_acao", type text}
    })
in
    T


// ========== CONSULTA: f5S ==========
let
    T = fnView("vw_bi_fato_5s", {
        {"id_apontamento", Int64.Type}, {"id_area", Int64.Type}, {"id_turno", Int64.Type},
        {"id_usuario", Int64.Type}, {"data_hora", type datetime}, {"data_producao", type date},
        {"status_apontamento", type text},
        {"nota_seiri", Int64.Type}, {"nota_seiton", Int64.Type}, {"nota_seiso", Int64.Type},
        {"nota_seiketsu", Int64.Type}, {"nota_shitsuke", Int64.Type},
        {"soma_notas", Int64.Type}, {"soma_maxima", Int64.Type},
        {"nota_media", type number}, {"tem_plano_acao", Int64.Type}, {"plano_acao", type text}
    })
in
    T


// ========== CONSULTA: fOEE ==========
let
    T = fnView("vw_bi_fato_oee", {
        {"id_apuracao_oee", Int64.Type}, {"id_apontamento", Int64.Type},
        {"id_area", Int64.Type}, {"id_turno", Int64.Type}, {"id_usuario", Int64.Type},
        {"data_hora", type datetime}, {"data_producao", type date},
        {"status_apontamento", type text},
        {"tempo_planejado_min", Int64.Type}, {"tempo_parada_min", Int64.Type},
        {"tempo_operacional_min", Int64.Type}, {"quantidade_produzida", Int64.Type},
        {"quantidade_refugo", Int64.Type}, {"quantidade_boa", Int64.Type},
        {"tempo_ciclo_ideal_segundos", type number},
        {"tempo_ideal_min", type number}, {"tempo_ideal_boas_min", type number},
        {"disponibilidade_registrada", type number}, {"desempenho_registrado", type number},
        {"qualidade_registrada", type number}, {"oee_registrado", type number}
    }),
    // Nulos em colunas numéricas viram 0 para não sumirem das somas.
    SemNulo = Table.ReplaceValue(T, null, 0, Replacer.ReplaceValue,
        {"tempo_planejado_min", "tempo_parada_min", "tempo_operacional_min",
         "quantidade_produzida", "quantidade_refugo", "quantidade_boa",
         "tempo_ideal_min", "tempo_ideal_boas_min"})
in
    SemNulo


// ========== CONSULTA: fParadas ==========
let
    T = fnView("vw_bi_fato_paradas", {
        {"id_parada", Int64.Type}, {"id_apontamento", Int64.Type},
        {"id_area", Int64.Type}, {"id_turno", Int64.Type}, {"id_usuario", Int64.Type},
        {"id_equipamento", Int64.Type}, {"id_motivo_parada", Int64.Type},
        {"data_producao", type date}, {"hora_inicio", type datetime},
        {"hora_fim", type datetime}, {"duracao_min", Int64.Type}, {"qtd_eventos", Int64.Type}
    })
in
    T
