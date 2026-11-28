-- ==========================================================
-- 01_usuario_bi_reader.sql
-- Usuário somente leitura para o Power BI / gateway.
-- NÃO é migration Flyway (contém credencial): rodar uma vez,
-- como administrador, no servidor MySQL do laboratório.
--
-- Troque <SENHA_FORTE> antes de executar e guarde a senha
-- fora do repositório (gerenciador de senhas da equipe).
-- Se o Power BI/gateway rodar em outra máquina, troque 'localhost'
-- pelo IP/host dessa máquina (evite '%').
-- ==========================================================

CREATE USER IF NOT EXISTS 'bi_reader'@'localhost' IDENTIFIED BY '<SENHA_FORTE>';

-- Apenas as views analíticas. Nenhuma permissão nas tabelas tb_*:
-- as views usam SQL SECURITY DEFINER, então leem as tabelas com o
-- privilégio de quem as criou (o usuário do Flyway).
GRANT SELECT ON laboratorio_lean.vw_bi_dim_calendario     TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_area           TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_turno          TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_usuario        TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_tipo_indicador TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_equipamento    TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_dim_motivo_parada  TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_apontamento   TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_volume        TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_seguranca     TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_5s            TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_oee           TO 'bi_reader'@'localhost';
GRANT SELECT ON laboratorio_lean.vw_bi_fato_paradas       TO 'bi_reader'@'localhost';

-- Limita o impacto de uma consulta pesada na operação do gemba.
ALTER USER 'bi_reader'@'localhost' WITH MAX_USER_CONNECTIONS 3;

FLUSH PRIVILEGES;

-- Conferência:
-- SHOW GRANTS FOR 'bi_reader'@'localhost';
