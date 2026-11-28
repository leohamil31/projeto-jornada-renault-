# Camada analítica — Overview do Laboratório no Power BI

O Sysops opera **no gemba**: os apontamentos são gravados pelo frontend → API Spring Boot → MySQL.
O Power BI **só lê** as views `vw_bi_*` (migration `V9__create_views_bi_overview.sql`) com um usuário
somente leitura, em modo **Importação**, atualizado pelo gateway fora do horário de aula.
Assim o overview gerencial nunca disputa recurso com o registro no posto de trabalho.

```
Gemba (tablet/PC)  →  API REST (JWT)  →  MySQL tb_* (OLTP)
                                            │  views vw_bi_* (somente leitura)
                                            ▼
                    On-premises data gateway (Connector/NET)  →  Power BI Service  →  gestores
```

## Arquivos

| Arquivo | O que é | Onde roda |
|---|---|---|
| `projeto/.../db/migration/V9__create_views_bi_overview.sql` | Calendário + views de dimensão e fato | Flyway, ao subir o backend |
| `bi/sql/01_usuario_bi_reader.sql` | Usuário `bi_reader` só com SELECT nas views | Manual, 1 vez, como admin (contém senha — não versionar a senha real) |
| `bi/sql/02_validacao_views.sql` | Reconciliação views × tabelas × backend | Manual, após a V9 |
| `bi/powerbi/01_consultas_power_query.pq` | Parâmetros e consultas M tipadas | Power BI Desktop |
| `bi/powerbi/02_medidas_dax.dax` | Medidas DAX (OEE, volume, segurança, 5S, paradas) | Power BI Desktop |

## Ordem de execução

1. Subir o backend (`mvn spring-boot:run`) → Flyway aplica a V9.
2. Rodar `bi/sql/01_usuario_bi_reader.sql` (trocar a senha).
3. Rodar `bi/sql/02_validacao_views.sql` e conferir os resultados esperados.
4. Power BI Desktop: instalar o **MySQL Connector/NET**, criar os parâmetros, colar as consultas e as medidas.
5. Publicar no workspace, instalar o gateway (modo padrão) com Connector/NET na mesma máquina e agendar a atualização.

## Modelo (estrela) — relacionamentos 1:* com filtro em direção única

| Dimensão (1) | Fatos (*) | Chave |
|---|---|---|
| `dCalendario[data]` | todos os fatos | `data_producao` |
| `dArea[id_area]` | todos os fatos | `id_area` |
| `dTurno[id_turno]` | todos os fatos | `id_turno` |
| `dUsuario[id_usuario]` | todos os fatos | `id_usuario` |
| `dTipoIndicador[id_tipo_indicador]` | `fApontamento` | `id_tipo_indicador` |
| `dMotivoParada[id_motivo_parada]` | `fParadas` | `id_motivo_parada` |
| `dEquipamento[id_equipamento]` | `fParadas` | `id_equipamento` |

Não relacionar fatos entre si nem `dEquipamento`→`dArea` (criaria caminho ambíguo). Ocultar as colunas `id_*` dos fatos.

## Páginas sugeridas do relatório

1. **Overview do laboratório**: cartões (OEE, Peças Produzidas, % Auditorias Conformes, Nota Média 5S, Apontamentos Válidos, Último Apontamento); tendência diária; matriz Área × Turno.
2. **OEE**: Disponibilidade / Desempenho / Qualidade; cascata de perdas em minutos; OEE por área e turno vs meta.
3. **Paradas**: Pareto de motivos (colunas = minutos, linha = % acumulado), por categoria e equipamento.
4. **Segurança e 5S**: % por item verificado, auditorias com ação necessária, ações sem plano, radar dos 5 sensos.
5. **Validação (oculta)**: OEE BI × backend, % apontamentos com detalhe, rejeitados.

### Visuais — como montar igual à prévia do frontend

Aplique o tema: **Exibir → Temas → Procurar temas → `bi/powerbi/03_tema_lablean_renault.json`** (fundo cinza-claro, cartões brancos com borda amarela, cores de status verde/âmbar/vermelho, paleta categórica validada para daltonismo).

| Visual na prévia | Visual no Power BI | Campos / configuração |
|---|---|---|
| Cartões com tendência | **Cartão (novo)** com *referência* | Valor = medida; Referência = `Var % Peças vs Mês Anterior` / `Var OEE vs Mês Anterior (p.p.)`; cor do valor por `Cor OEE` (formatação condicional → valor do campo) |
| Peças por dia | **Gráfico de colunas** | Eixo X = `dCalendario[data]`; Y = `Peças Produzidas`; *Análise → Linha média* tracejada; cor da coluna mais recente destacada via formatação condicional; rótulos de dados desligados (valor na dica) |
| Mapa de calor Área × Turno | **Matriz** | Linhas = `dArea[area_nome]`; Colunas = `dTurno[turno_nome]`; Valores = `Peças Produzidas` (cor de fundo: escala mínimo `#FFFBD6` → máximo `#A68C00`) e `% Auditorias Conformes` (ícones de status) |
| Peças por área | **Barras clusterizadas** horizontais | Eixo Y = `dArea[area_nome]`, ordenado por `Peças Produzidas` desc.; uma só cor |
| Segurança por item | **Barras** ou **Medidor de KPI** por item | `% EPI Conforme` … `% Área Sem Riscos`; linha constante em 95%; cores pela regra ≥95% verde, ≥80% âmbar, senão vermelho |
| Pareto das não conformidades | **Barras** ordenadas desc. + rótulo `Pareto % Acumulado` | Um só eixo: o % acumulado vai no rótulo/dica, não num segundo eixo |

Boas práticas adotadas: um só eixo por gráfico (sem eixo duplo), rótulos seletivos (destaque/pico) com o resto na dica, linhas de grade sólidas e discretas, cor de status sempre acompanhada de ícone ou texto.

## Pontos de atenção conhecidos (não alterados nesta entrega)

- **Dois modelos de OEE**: a API grava em `tb_apuracao_oee` (V3/V5); as paradas e o equipamento estão ligados a `tb_oee_apuracao` (V1), que nenhum endpoint alimenta. `vw_bi_fato_paradas` fica vazia até existir API de paradas. Recomenda-se unificar em uma migration futura (V10).
- **Migrations duplicadas**: V4 recria `tb_auditoria_5s` (já criada na V1), V5 recria `tb_apuracao_oee` (já criada na V3), V6 adiciona `nota_total` já existente. Num banco novo o Flyway falha na V4. `V7.sql` não segue o padrão `V7__descricao.sql` e tende a ser ignorado.
- **`nota_total` do 5S** pode estar NULL (entidade com `insertable=false` sobre coluna não gerada). As views recalculam a nota a partir das cinco notas.
- **Views do V2** (`vw_bi_oee`, `vw_bi_paradas_producao`, `vw_bi_auditoria_5s`) continuam no banco, mas estão depreciadas — usar apenas as `vw_bi_*` da V9.
- **Conexão sem SSL** (`useSSL=false`): o Power BI perguntará se aceita conexão não criptografada. Aceitável na rede isolada do laboratório; em produção habilitar TLS no MySQL.
- **Calendário** cobre 2025–2030; ampliar o intervalo da V9 (nova migration) antes de 2031.
