-- ==========================================================
-- V9__create_views_bi_overview.sql
-- Camada analítica (somente leitura) para o overview gerencial
-- do laboratório no Power BI.
--
-- Princípios:
--   1. As views NÃO alteram nem bloqueiam as tabelas transacionais
--      usadas no gemba; o Power BI lê apenas objetos vw_bi_*.
--   2. Fatos expõem chaves (id_*) + valores BRUTOS (minutos, peças,
--      notas). Índices (OEE, %, médias) são calculados no DAX como
--      razão de somas — nunca média de percentuais.
--   3. data_producao trata o turno que cruza a meia-noite (T3 22h-06h):
--      registros após 00:00 contam no dia em que o turno começou.
--   4. Apontamentos REJEITADOS ficam fora das views de fato de KPI
--      (continuam visíveis em vw_bi_fato_apontamento para auditoria).
--   5. Só são referenciadas colunas mapeadas pelas entidades JPA
--      (ddl-auto=validate garante que existem no banco em uso).
--
-- As views do V2 (vw_bi_oee, vw_bi_paradas_producao, vw_bi_auditoria_5s)
-- foram mantidas por compatibilidade, mas estão DEPRECIADAS:
-- vw_bi_oee lê tb_oee_apuracao, que não é alimentada pela API atual.
-- ==========================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------
-- 0. CALENDÁRIO: popula dim_calendario (2025-01-01 a 2030-12-31)
--    Sem CTE recursiva para não depender de cte_max_recursion_depth.
--    INSERT IGNORE torna a carga idempotente.
-- ----------------------------------------------------------
INSERT IGNORE INTO dim_calendario
    (data, ano, mes, nome_mes, dia, dia_semana, trimestre, is_dia_util)
SELECT
    x.d,
    YEAR(x.d),
    MONTH(x.d),
    CASE MONTH(x.d)
        WHEN 1 THEN 'Janeiro'  WHEN 2 THEN 'Fevereiro' WHEN 3 THEN 'Março'
        WHEN 4 THEN 'Abril'    WHEN 5 THEN 'Maio'      WHEN 6 THEN 'Junho'
        WHEN 7 THEN 'Julho'    WHEN 8 THEN 'Agosto'    WHEN 9 THEN 'Setembro'
        WHEN 10 THEN 'Outubro' WHEN 11 THEN 'Novembro' ELSE 'Dezembro'
    END,
    DAY(x.d),
    CASE DAYOFWEEK(x.d)
        WHEN 1 THEN 'Domingo' WHEN 2 THEN 'Segunda-feira' WHEN 3 THEN 'Terça-feira'
        WHEN 4 THEN 'Quarta-feira' WHEN 5 THEN 'Quinta-feira' WHEN 6 THEN 'Sexta-feira'
        ELSE 'Sábado'
    END,
    QUARTER(x.d),
    CASE WHEN DAYOFWEEK(x.d) BETWEEN 2 AND 6 THEN TRUE ELSE FALSE END
FROM (
    SELECT DATE('2025-01-01') + INTERVAL (u.n + t.n * 10 + h.n * 100 + m.n * 1000) DAY AS d
    FROM       (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
                UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) u
    CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
                UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) t
    CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4
                UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9) h
    CROSS JOIN (SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3) m
) x
WHERE x.d <= DATE('2030-12-31');

-- ----------------------------------------------------------
-- 1. BASE INTERNA: apontamento + data de produção (turno x meia-noite)
--    Usada pelas views de fato; não precisa ser importada no Power BI.
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_apontamento_base AS
SELECT
    a.id_apontamento,
    a.id_area,
    a.id_turno,
    a.id_usuario,
    a.id_tipo_indicador,
    a.data_hora,
    CASE
        WHEN t.hora_fim < t.hora_inicio AND TIME(a.data_hora) < t.hora_fim
            THEN DATE_SUB(DATE(a.data_hora), INTERVAL 1 DAY)
        ELSE DATE(a.data_hora)
    END AS data_producao,
    HOUR(a.data_hora) AS hora,
    a.status,
    CASE WHEN a.status = 'REJEITADO' THEN 0 ELSE 1 END AS considerar_kpi
FROM tb_apontamento a
INNER JOIN tb_turno t ON t.id_turno = a.id_turno;

-- ----------------------------------------------------------
-- 2. DIMENSÕES
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_dim_calendario AS
SELECT
    c.data,
    c.ano,
    c.mes,
    c.nome_mes,
    LEFT(c.nome_mes, 3)                      AS nome_mes_abrev,
    (c.ano * 100 + c.mes)                    AS ano_mes_num,
    DATE_FORMAT(c.data, '%Y-%m')             AS ano_mes,
    c.trimestre,
    CONCAT(c.ano, '-T', c.trimestre)         AS ano_trimestre,
    WEEK(c.data, 3)                          AS semana_iso,
    c.dia,
    c.dia_semana,
    WEEKDAY(c.data) + 1                      AS dia_semana_num,  -- 1 = segunda
    CASE WHEN c.is_dia_util THEN 1 ELSE 0 END AS is_dia_util
FROM dim_calendario c;

CREATE OR REPLACE VIEW vw_bi_dim_area AS
SELECT
    ar.id_area,
    ar.codigo AS area_codigo,
    ar.nome   AS area_nome,
    ar.descricao,
    CASE WHEN ar.ativo THEN 1 ELSE 0 END AS ativo
FROM tb_area ar;

CREATE OR REPLACE VIEW vw_bi_dim_turno AS
SELECT
    t.id_turno,
    t.codigo AS turno_codigo,
    t.nome   AS turno_nome,
    t.hora_inicio,
    t.hora_fim,
    CASE WHEN t.hora_fim < t.hora_inicio THEN 1 ELSE 0 END AS cruza_meia_noite
FROM tb_turno t;

-- Sem e-mail/matrícula: o BI não precisa de dado pessoal além do nome.
CREATE OR REPLACE VIEW vw_bi_dim_usuario AS
SELECT
    u.id_usuario,
    u.nome   AS usuario_nome,
    u.perfil AS usuario_perfil,
    CASE WHEN u.ativo THEN 1 ELSE 0 END AS ativo
FROM tb_usuario u;

CREATE OR REPLACE VIEW vw_bi_dim_tipo_indicador AS
SELECT
    ti.id_tipo_indicador,
    ti.codigo AS tipo_codigo,
    ti.nome   AS tipo_nome
FROM tb_tipo_indicador ti;

CREATE OR REPLACE VIEW vw_bi_dim_equipamento AS
SELECT
    e.id_equipamento,
    e.id_area,
    e.codigo AS equipamento_codigo,
    e.nome   AS equipamento_nome,
    e.tempo_ciclo_ideal_segundos,
    CASE WHEN e.ativo THEN 1 ELSE 0 END AS ativo
FROM tb_equipamento e;

CREATE OR REPLACE VIEW vw_bi_dim_motivo_parada AS
SELECT
    m.id_motivo_parada,
    m.codigo    AS motivo_codigo,
    m.descricao AS motivo_descricao,
    m.categoria AS motivo_categoria
FROM tb_motivo_parada m;

-- ----------------------------------------------------------
-- 3. FATO: APONTAMENTOS (todos os status) — volume de registros,
--    taxa de validação/rejeição e completude dos registros do gemba.
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_apontamento AS
SELECT
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    b.id_tipo_indicador,
    b.data_hora,
    b.data_producao,
    b.hora,
    b.status,
    b.considerar_kpi,
    CASE WHEN NULLIF(TRIM(a.observacoes), '') IS NULL THEN 0 ELSE 1 END AS tem_observacao,
    CASE WHEN EXISTS (SELECT 1 FROM tb_auditoria_seguranca s WHERE s.id_apontamento = b.id_apontamento) THEN 1 ELSE 0 END AS tem_seguranca,
    CASE WHEN EXISTS (SELECT 1 FROM tb_volume_producao v     WHERE v.id_apontamento = b.id_apontamento) THEN 1 ELSE 0 END AS tem_volume,
    CASE WHEN EXISTS (SELECT 1 FROM tb_apuracao_oee o        WHERE o.id_apontamento = b.id_apontamento) THEN 1 ELSE 0 END AS tem_oee,
    CASE WHEN EXISTS (SELECT 1 FROM tb_auditoria_5s f        WHERE f.id_apontamento = b.id_apontamento) THEN 1 ELSE 0 END AS tem_5s
FROM vw_bi_apontamento_base b
INNER JOIN tb_apontamento a ON a.id_apontamento = b.id_apontamento;

-- ----------------------------------------------------------
-- 4. FATO: VOLUME DE PRODUÇÃO (fluxo atual do frontend)
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_volume AS
SELECT
    v.id_volume_producao,
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    b.data_hora,
    b.data_producao,
    b.hora,
    b.status,
    v.quantidade_produzida
FROM tb_volume_producao v
INNER JOIN vw_bi_apontamento_base b ON b.id_apontamento = v.id_apontamento
WHERE b.considerar_kpi = 1;

-- ----------------------------------------------------------
-- 5. FATO: AUDITORIA DE SEGURANÇA (fluxo atual do frontend)
--    Itens booleanos convertidos para 0/1 (somáveis no DAX).
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_seguranca AS
SELECT
    s.id_auditoria_seguranca,
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    b.data_hora,
    b.data_producao,
    b.status AS status_apontamento,
    s.status AS status_auditoria,               -- 'CONFORME' | 'AÇÃO NECESSÁRIA'
    CASE WHEN s.epi_conforme                   THEN 1 ELSE 0 END AS item_epi,
    CASE WHEN s.protecoes_maquinas_conformes   THEN 1 ELSE 0 END AS item_protecoes_maquinas,
    CASE WHEN s.rotas_emergencia_desobstruidas THEN 1 ELSE 0 END AS item_rotas_emergencia,
    CASE WHEN s.sinalizacao_adequada           THEN 1 ELSE 0 END AS item_sinalizacao,
    CASE WHEN s.area_sem_riscos_evidentes      THEN 1 ELSE 0 END AS item_sem_riscos,
    5 AS itens_verificados,
    ( CASE WHEN s.epi_conforme                   THEN 1 ELSE 0 END
    + CASE WHEN s.protecoes_maquinas_conformes   THEN 1 ELSE 0 END
    + CASE WHEN s.rotas_emergencia_desobstruidas THEN 1 ELSE 0 END
    + CASE WHEN s.sinalizacao_adequada           THEN 1 ELSE 0 END
    + CASE WHEN s.area_sem_riscos_evidentes      THEN 1 ELSE 0 END ) AS itens_conformes,
    CASE WHEN s.epi_conforme AND s.protecoes_maquinas_conformes AND s.rotas_emergencia_desobstruidas
              AND s.sinalizacao_adequada AND s.area_sem_riscos_evidentes
         THEN 1 ELSE 0 END AS auditoria_conforme,
    CASE WHEN NULLIF(TRIM(s.plano_acao), '') IS NULL THEN 0 ELSE 1 END AS tem_plano_acao,
    s.plano_acao
FROM tb_auditoria_seguranca s
INNER JOIN vw_bi_apontamento_base b ON b.id_apontamento = s.id_apontamento
WHERE b.considerar_kpi = 1;

-- ----------------------------------------------------------
-- 6. FATO: AUDITORIA 5S
--    Nota recalculada a partir das 5 notas (não depende de nota_total,
--    que pode estar NULL dependendo de qual migration criou a tabela).
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_5s AS
SELECT
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    b.data_hora,
    b.data_producao,
    b.status AS status_apontamento,
    f.nota_seiri,
    f.nota_seiton,
    f.nota_seiso,
    f.nota_seiketsu,
    f.nota_shitsuke,
    (f.nota_seiri + f.nota_seiton + f.nota_seiso + f.nota_seiketsu + f.nota_shitsuke) AS soma_notas,
    25 AS soma_maxima,
    CAST((f.nota_seiri + f.nota_seiton + f.nota_seiso + f.nota_seiketsu + f.nota_shitsuke) / 5.0
         AS DECIMAL(4,2)) AS nota_media,
    CASE WHEN NULLIF(TRIM(f.plano_acao), '') IS NULL THEN 0 ELSE 1 END AS tem_plano_acao,
    f.plano_acao
FROM tb_auditoria_5s f
INNER JOIN vw_bi_apontamento_base b ON b.id_apontamento = f.id_apontamento
WHERE b.considerar_kpi = 1;

-- ----------------------------------------------------------
-- 7. FATO: OEE (tabela alimentada pela API: tb_apuracao_oee)
--    Componentes brutos para o DAX:
--      Disponibilidade = Σ tempo_operacional / Σ tempo_planejado
--      Desempenho      = Σ tempo_ideal       / Σ tempo_operacional
--      Qualidade       = Σ quantidade_boa    / Σ quantidade_produzida
--      OEE             = Σ tempo_ideal_boas  / Σ tempo_planejado
--    Índices gravados pelo backend (0-100) vêm convertidos para 0-1
--    apenas para validação cruzada (não usar em agregações).
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_oee AS
SELECT
    o.id_apuracao AS id_apuracao_oee,
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    b.data_hora,
    b.data_producao,
    b.status AS status_apontamento,
    o.tempo_planejado_minutos                                          AS tempo_planejado_min,
    LEAST(o.tempo_parada_minutos, o.tempo_planejado_minutos)           AS tempo_parada_min,
    GREATEST(o.tempo_planejado_minutos - o.tempo_parada_minutos, 0)    AS tempo_operacional_min,
    o.quantidade_produzida,
    LEAST(o.quantidade_refugo, o.quantidade_produzida)                 AS quantidade_refugo,
    GREATEST(o.quantidade_produzida - o.quantidade_refugo, 0)          AS quantidade_boa,
    o.tempo_ciclo_ideal_segundos,
    CAST(o.quantidade_produzida * o.tempo_ciclo_ideal_segundos / 60.0 AS DECIMAL(14,4)) AS tempo_ideal_min,
    CAST(GREATEST(o.quantidade_produzida - o.quantidade_refugo, 0)
         * o.tempo_ciclo_ideal_segundos / 60.0 AS DECIMAL(14,4))                       AS tempo_ideal_boas_min,
    CAST(o.indice_disponibilidade / 100.0 AS DECIMAL(8,4)) AS disponibilidade_registrada,
    CAST(o.indice_performance     / 100.0 AS DECIMAL(8,4)) AS desempenho_registrado,
    CAST(o.indice_qualidade       / 100.0 AS DECIMAL(8,4)) AS qualidade_registrada,
    CAST(o.oee_total              / 100.0 AS DECIMAL(8,4)) AS oee_registrado
FROM tb_apuracao_oee o
INNER JOIN vw_bi_apontamento_base b ON b.id_apontamento = o.id_apontamento
WHERE b.considerar_kpi = 1;

-- ----------------------------------------------------------
-- 8. FATO: PARADAS DE PRODUÇÃO (Pareto de motivos)
--    Estrutura do V1 (tb_parada_producao -> tb_oee_apuracao).
--    Retorna vazio até existir endpoint de paradas na API.
-- ----------------------------------------------------------
CREATE OR REPLACE VIEW vw_bi_fato_paradas AS
SELECT
    p.id_parada,
    b.id_apontamento,
    b.id_area,
    b.id_turno,
    b.id_usuario,
    o.id_equipamento,
    p.id_motivo_parada,
    b.data_producao,
    p.hora_inicio,
    p.hora_fim,
    GREATEST(p.duracao_min, 0) AS duracao_min,
    1 AS qtd_eventos
FROM tb_parada_producao p
INNER JOIN tb_oee_apuracao o        ON o.id_oee_apuracao = p.id_oee_apuracao
INNER JOIN vw_bi_apontamento_base b ON b.id_apontamento  = o.id_apontamento
WHERE b.considerar_kpi = 1;
