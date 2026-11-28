-- ==========================================================
-- 02_validacao_views.sql
-- Validação cruzada da camada analítica (rodar após subir o
-- backend com a V9). Cada bloco indica o resultado esperado.
-- ==========================================================

-- 0. Pré-requisito: conferir quais migrations o Flyway aplicou.
--    Esperado: V9 com success = 1.
SELECT installed_rank, version, script, success
FROM flyway_schema_history
ORDER BY installed_rank;

-- 1. Calendário populado. Esperado: 2191 dias, 2025-01-01 a 2030-12-31.
SELECT COUNT(*) AS dias, MIN(data) AS inicio, MAX(data) AS fim FROM vw_bi_dim_calendario;

-- 2. Toda data_producao dos fatos existe no calendário.
--    Esperado: 0 linhas (senão, ampliar o intervalo do calendário).
SELECT DISTINCT f.data_producao
FROM vw_bi_fato_apontamento f
LEFT JOIN vw_bi_dim_calendario c ON c.data = f.data_producao
WHERE c.data IS NULL;

-- 3. Contagem de linhas: view x tabela (sem rejeitados).
--    Esperado: colunas "view" e "tabela" iguais em cada linha.
SELECT 'volume' AS fato,
       (SELECT COUNT(*) FROM vw_bi_fato_volume) AS `view`,
       (SELECT COUNT(*) FROM tb_volume_producao v JOIN tb_apontamento a USING (id_apontamento)
         WHERE a.status <> 'REJEITADO') AS tabela
UNION ALL
SELECT 'seguranca',
       (SELECT COUNT(*) FROM vw_bi_fato_seguranca),
       (SELECT COUNT(*) FROM tb_auditoria_seguranca s JOIN tb_apontamento a USING (id_apontamento)
         WHERE a.status <> 'REJEITADO')
UNION ALL
SELECT 'oee',
       (SELECT COUNT(*) FROM vw_bi_fato_oee),
       (SELECT COUNT(*) FROM tb_apuracao_oee o JOIN tb_apontamento a USING (id_apontamento)
         WHERE a.status <> 'REJEITADO')
UNION ALL
SELECT '5s',
       (SELECT COUNT(*) FROM vw_bi_fato_5s),
       (SELECT COUNT(*) FROM tb_auditoria_5s f JOIN tb_apontamento a USING (id_apontamento)
         WHERE a.status <> 'REJEITADO');

-- 4. OEE recalculado na view x OEE gravado pelo backend (por apontamento).
--    Esperado: 0 linhas com diferença > 0,001.
SELECT id_apontamento,
       oee_registrado,
       CAST(tempo_ideal_boas_min / NULLIF(tempo_planejado_min, 0) AS DECIMAL(8,4)) AS oee_recalculado
FROM vw_bi_fato_oee
WHERE ABS(COALESCE(oee_registrado, 0)
          - COALESCE(tempo_ideal_boas_min / NULLIF(tempo_planejado_min, 0), 0)) > 0.001;

-- 5. Status da auditoria de segurança coerente com os itens.
--    Esperado: 0 linhas.
SELECT id_apontamento, status_auditoria, itens_conformes
FROM vw_bi_fato_seguranca
WHERE (auditoria_conforme = 1 AND status_auditoria <> 'CONFORME')
   OR (auditoria_conforme = 0 AND status_auditoria =  'CONFORME');

-- 6. Turno 3 (cruza meia-noite): registros entre 00:00 e 06:00
--    devem cair no dia anterior. Conferência visual.
SELECT id_apontamento, data_hora, data_producao
FROM vw_bi_fato_apontamento f
JOIN vw_bi_dim_turno t USING (id_turno)
WHERE t.cruza_meia_noite = 1
ORDER BY data_hora DESC
LIMIT 20;

-- 7. Dados de qualidade do registro: desempenho > 100% indica tempo
--    de ciclo ideal mal cadastrado ou produção apontada errada.
SELECT id_apontamento, quantidade_produzida, tempo_ciclo_ideal_segundos,
       tempo_operacional_min, tempo_ideal_min
FROM vw_bi_fato_oee
WHERE tempo_ideal_min > tempo_operacional_min;

-- 8. Custo da leitura (rodar com EXPLAIN): deve usar as PKs/UNIQUE
--    de id_apontamento; volume do laboratório é pequeno.
EXPLAIN SELECT * FROM vw_bi_fato_apontamento;
