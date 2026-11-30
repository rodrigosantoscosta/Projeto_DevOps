# Guia de Teste Manual — Validação Humana (MVP)

> [!NOTE]
> **TL;DR**
> - Roteiro passo a passo para validar manualmente as funcionalidades básicas (`HU01`–`HU13`) pela interface web (`http://localhost:3000`).
> - Usa as amostras reais [`Fornecedor_1.pdf`](Fornecedor_1.pdf) e [`Fornecedor_2.pdf`](Fornecedor_2.pdf) versionadas em `docs/`.
> - Inclui validação de saúde dos serviços, cadastros, extração PDF, controle de duplicidade, conferência, conclusão e classificação de variações de preço.
> - Para validação automatizada complementar, execute a suíte E2E de UI no frontend (`npm test`) e o fluxo real contra a API ativa ([`scripts/test-flow.py`](../scripts/test-flow.py)).

---

## Fluxo Geral da Validação

```mermaid
flowchart LR
    S0["0. Visao Geral (Saude)"] --> S1["1. Produtos (HU01-HU02)"]
    S1 --> S2["2. Fornecedores (HU03)"]
    S2 --> S3["3. Importacoes PDF (HU05-HU06)"]
    S3 --> S4["4. Conferencia e Conclusao (HU04, HU07-HU09)"]
    S4 --> S5["5. Historico e Comparacoes (HU10-HU13)"]
```

---

## 0. Pré-requisito: Subir e Conferir os Serviços

Certifique-se de que PostgreSQL 16, Extrator PDF (`:8000`), Backend NestJS (`:3001`) e Frontend Vite (`:3000`) estejam em execução conforme o [`README.md`](../README.md).

1. Acesse `http://localhost:3000` (aba **Visao Geral**).
2. No card **Saude dos Servicos**, verifique:
   - **Backend API:** `ok`
   - **PostgreSQL 16:** `up`
3. Opcionalmente, abra `http://127.0.0.1:8000/health` no navegador e confirme `{"status":"ok","service":"pdf-extractor"}`.

> `[INFO]` As amostras em `docs/` contêm dois itens cada:
> - [`Fornecedor_1.pdf`](Fornecedor_1.pdf): tabela com código interno (`1076` — `ACUCAR DE COCO`, `KG`, preço `32`; e `1077` — `DOCANTE STEVIA COLOR ANDINA 40G`, `UN`, preço `78`).
> - [`Fornecedor_2.pdf`](Fornecedor_2.pdf): tabela sem coluna de código interno (`ACUCAR DE COCO`, preço `32`; e `DOCANTE STEVIA COLOR ANDINA 40G`, preço `78`).

---

## 1. Cadastrar, Buscar e Editar Produto (`Produtos` — HU01 / HU02)

1. Na barra superior, clique em **Produtos**.
2. Clique em **Novo produto**.
3. Preencha os campos obrigatórios (exemplo compatível com os PDFs de amostra):
   - **Codigo:** `P001`
   - **Nome:** `Acucar de Coco`
   - **Categoria:** `Mercearia`
   - **Unidade:** `KG`
   - **Preco de compra:** `30.00`
   - **Preco de venda:** `45.00`
   - **Estoque atual:** `10`
   - **Estoque minimo:** `2`
4. Clique em **Salvar produto**.
5. **Validar consulta e edição:**
   - Digite `P001` ou `Acucar` no campo **Buscar por codigo ou nome**, clique em **Buscar** e depois em **Limpar**.
   - Clique no ícone de lápis (**Editar**) na linha do produto, altere **Estoque atual** para `12` e salve novamente.

**Critério `[OK]`:** produto exibido na tabela com status `Ativo`, localizado pela busca e com alteração persistida após recarregar a página (`F5`).

---

## 2. Cadastrar e Consultar Fornecedor (`Fornecedores` — HU03)

1. Na barra superior, clique em **Fornecedores**.
2. Clique em **Novo fornecedor**.
3. Preencha:
   - **Nome:** `Fornecedor Teste 1`
   - **Documento (opcional):** `12.345.678/0001-90`
4. Clique em **Salvar fornecedor**.
5. Use o campo **Buscar por nome ou documento** para confirmar que o filtro localiza o fornecedor cadastrado.

**Critério `[OK]`:** fornecedor listado com status `Ativo`.

---

## 3. Enviar PDF e Extrair Itens (`Importacoes` — HU05 / HU06)

1. Na barra superior, clique em **Importacoes**.
2. No card **Enviar PDF de fornecedor**:
   - Em **Fornecedor**, selecione `Fornecedor Teste 1`.
   - Em **Arquivo PDF (ate 15 MB)**, selecione [`Fornecedor_1.pdf`](Fornecedor_1.pdf).
3. Clique em **Enviar PDF**.
4. Aguarde a mensagem de confirmação (`Importacao #X registrada com 2 item(ns).`).

**Critério `[OK]`:** nova linha na listagem com status `Extraida`, método `native` e `2` itens.

> `[AVISO]` Teste de duplicidade: tente enviar exatamente o mesmo arquivo [`Fornecedor_1.pdf`](Fornecedor_1.pdf) novamente para `Fornecedor Teste 1`. O sistema deve rejeitar o envio por hash SHA-256 duplicado e registrar uma tentativa com status `Duplicada`.

---

## 4. Conferir, Associar e Concluir (`Conferir` — HU04 / HU07 / HU08 / HU09)

1. Na tabela de **Importacoes**, clique em **Conferir** na linha recém-criada.
2. Observe os itens extraídos: inicialmente, itens sem vínculo prévio aparecem com os badges `Pendente` e `Nao reconhecido`.
3. Na linha de `ACUCAR DE COCO`:
   - Confira ou ajuste **Referencia**, **Descricao**, **Unid.**, **Qtd.** e **Preco** (o preço precisa ser maior que zero para validar).
   - Em **Produto interno**, selecione `P001 - Acucar de Coco (KG)`.
   - Clique em **Validar** na coluna **Acoes**.
4. Na segunda linha (`DOCANTE STEVIA COLOR ANDINA 40G`), clique em **Ignorar** (ou associe a outro produto cadastrado e clique em **Validar**).
5. Observe que o status da importação passa para `Em conferencia` e o botão **Concluir importacao** fica habilitado.
6. Clique em **Concluir importacao** e depois em **Confirmar conclusao**.

**Critério `[OK]`:**
- Mensagem `Importacao concluida e precos validados gravados no historico.`
- Status da importação muda para `Concluida`.
- Os campos da tabela ficam bloqueados contra edição e surge o botão **Ver comparacao desta importacao**.

---

## 5. Consultar Histórico e Comparações (`Comparacoes` — HU10 a HU13)

1. Clique em **Ver comparacao desta importacao** (ou acesse **Comparacoes** no menu superior e selecione a importação no filtro).
2. **Na primeira importação:**
   - `P001 - Acucar de Coco` deve aparecer com **Preco anterior** `-`, **Preco atual** `R$ 32,00` e classificação `Novo`.
3. **Para validar variação de preço (`Aumentou` / `Diminuiu` / `Sem alteracao`):**
   - Volte em **Importacoes**, selecione o mesmo `Fornecedor Teste 1` e envie [`Fornecedor_2.pdf`](Fornecedor_2.pdf).
   - Clique em **Conferir** na nova importação.
   - Associe `ACUCAR DE COCO` a `P001 - Acucar de Coco (KG)` e **altere o campo Preco** para `35.00` (simular aumento) ou `28.00` (simular queda).
   - Clique em **Validar** e depois em **Concluir importacao** -> **Confirmar conclusao**.
   - Clique em **Ver comparacao desta importacao** e confira **Preco anterior** (`R$ 32,00`), **Preco atual**, **Diferenca**, **Variacao %** e a classificação (`Aumentou` para `35.00` ou `Diminuiu` para `28.00`).
4. Clique em **Limpar filtros** para visualizar o **Historico geral** e teste os filtros por **Produto** e **Fornecedor**.

---

## Checklist de Aprovação Humana

| Etapa | Tela | O que confirmar | Resultado esperado |
| :--- | :--- | :--- | :--- |
| Saúde | `Visao Geral` | Telemetria no carregamento | Backend `ok` e PostgreSQL `up` |
| Produto | `Produtos` | Criar, buscar e editar produto | Registro salvo, encontrado na busca e persistido |
| Fornecedor | `Fornecedores` | Criar e buscar fornecedor | Registro salvo e listado como `Ativo` |
| Upload PDF | `Importacoes` | Enviar `Fornecedor_1.pdf` | Status `Extraida` com `2` itens |
| Duplicidade | `Importacoes` | Reenviar o mesmo PDF no mesmo fornecedor | Alerta de arquivo já importado e registro `Duplicada` |
| Conferência | `Conferir` | Associar produto interno e clicar em `Validar` | Item muda de `Nao reconhecido` para `Validado` |
| Conclusão | `Conferir` | Clicar em `Concluir importacao` -> confirmar | Status `Concluida` e edição bloqueada |
| Comparação | `Comparacoes` | 1a importação vs 2a importação com preço editado | 1a como `Novo`; 2a como `Aumentou` ou `Diminuiu` |

---

## Validação E2E Automatizada Complementar

Além da validação humana acima, o repositório conta com duas camadas E2E para validar o mesmo fluxo:

1. **E2E de Interface (Vitest + React Router no Frontend, sem dependência de banco externo):**
   ```bash
   cd frontend
   npm test
   ```
   A suíte [`frontend/src/App.flow.e2e.test.tsx`](../frontend/src/App.flow.e2e.test.tsx) percorre todas as rotas e ações de usuário da aplicação (`Visao Geral` -> `Produtos` -> `Fornecedores` -> `Importacoes` -> `Conferir` -> `Comparacoes`).

2. **E2E Real Ponta a Ponta (contra Backend + PostgreSQL + Extrator PDF ativos):**
   ```bash
   python scripts/test-flow.py --base-url http://127.0.0.1:3001/api
   ```
   Ou, quando o Frontend Vite estiver ativo com proxy em `:3000`:
   ```bash
   python scripts/test-flow.py --base-url http://localhost:3000/api
   ```
