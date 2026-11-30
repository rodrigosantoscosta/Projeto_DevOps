# Projeto DevOps — Monitoramento de Preços, Estoque e Compras

> **TL;DR**
> - Repositório da disciplina de DevOps (Centro Universitário UNIESP).
> - Stack: **TypeScript (NestJS + React) + Prisma ORM + PostgreSQL 16 + Microserviço Python (FastAPI + pdfplumber + RapidOCR fallback)**.
> - Backlog e HUs vivem no GitHub: Issues + Project **Product Backlog — Projeto DevOps**.
> - Escopo do MVP: 3 épicos, 13 histórias de usuário e 13 itens de Product Backlog.
> - CI automatizada em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) e decisão técnica em [`docs/adr-001-stack-e-arquitetura.md`](docs/adr-001-stack-e-arquitetura.md).

## Equipe

- Alexander Augusto de Figueiredo Baxendale
- Pedro Neto Amâncio de Lima
- Rodrigo Santos Costa

---

## Arquitetura e Stack Tecnológica

O sistema foi desenhado para operar com serviços desacoplados em containers Docker, viabilizando execução local leve e pipelines de CI em CPU padrão (sem dependência de GPU).

```mermaid
flowchart LR
    subgraph UI ["Interface do Usuário"]
        SPA["Frontend (React + Vite + TypeScript)"]
    end

    subgraph Backend ["Core da Aplicação"]
        API["Backend API (NestJS + TypeScript)"]
        ORM["Prisma ORM"]
        API --> ORM
    end

    subgraph Storage ["Persistência"]
        DB["PostgreSQL 16"]
        ORM --> DB
    end

    subgraph Parsing ["Ingestão de Documentos"]
        EXT["Extrator PDF (Python 3.12 + FastAPI)"]
        PLUMBER["Extração Direta (pdfplumber)"]
        OCR["Fallback OCR CPU (RapidOCR ONNX)"]
        EXT --> PLUMBER
        EXT --> OCR
    end

    SPA -->|"REST / JSON"| API
    API -->|"Upload de PDF"| EXT
    EXT -->|"JSON estruturado"| API
```

### Componentes Principais

| Componente | Tecnologia | Papel no Sistema |
| :--- | :--- | :--- |
| **Backend API** | TypeScript, NestJS, Prisma ORM | Regras de negócio, autenticação, cadastro de produtos/fornecedores (HU01–HU04), histórico e comparação de preços (HU10–HU13). |
| **Frontend SPA** | React, TypeScript, Vite | Telas de cadastro, conferência e correção humana de extração (HU07, HU08) e dashboards de cotação (HU13). |
| **Extrator PDF** | Python 3.12, FastAPI, pdfplumber | Serviço stateless de extração tabular direta (milissegundos) com fallback OCR em CPU via RapidOCR para documentos rasterizados. |
| **Banco de Dados** | PostgreSQL 16 | Armazenamento relacional com integridade estrita e controle de migrations versionadas. |
| **Infraestrutura** | Docker Compose, GitHub Actions | Orquestração de containers para ambiente local e esteira de CI contínua para lint, testes e validação. |

Para entender os trade-offs e o descarte de modelos pesados com GPU, consulte o documento de decisão arquitetural: [`docs/adr-001-stack-e-arquitetura.md`](docs/adr-001-stack-e-arquitetura.md).

---

## Estrutura do Repositório

```text
.github/
  ISSUE_TEMPLATE/           # Formulários para criação padronizada de issues
  PULL_REQUEST_TEMPLATE.md  # Checklist de Definition of Done e rastreabilidade
  workflows/
    ci.yml                  # Pipeline de CI (docs, backlog, módulos e Docker)
  backlog/
    hus.json                # Fonte versionada canônica (épicos, HUs, critérios)
    INDEX.md                # Índice gerado de rastreabilidade
backend/
  prisma/
    migrations/             # Migrations SQL versionadas do PostgreSQL
    schema.prisma           # Schema relacional Prisma para PostgreSQL 16
  src/                      # API NestJS, saúde e endpoints base
  Dockerfile                # Imagem multi-stage de produção (Node 20)
frontend/
  src/                      # SPA React + Vite + TypeScript
  nginx.conf                # Servidor estático não-root (porta 8080) e proxy /api
  Dockerfile                # Build Vite + servidor Nginx unprivileged
services/
  pdf-extractor/
    app/                    # API FastAPI (pdfplumber + fallback RapidOCR CPU)
    tests/                  # Testes automatizados com amostras reais
    Dockerfile              # Imagem Python 3.12-slim para extração em CPU
docs/
  adr-001-stack-e-arquitetura.md # Registro formal de decisões de arquitetura (ADR)
  Fornecedor_1.pdf          # Amostra de referência de PDF tabular
  Fornecedor_2.pdf          # Amostra de referência sem código interno
scripts/
  sync-backlog.ps1          # Sincronização idempotente com o GitHub Projects
  validate-docs.py          # Validador determinístico de links GFM e sintaxe Mermaid
.env.example                # Modelo de variáveis de ambiente para reprodução local
AGENTS.md                   # Guia operacional e regras para agentes no repositório
docker-compose.yml          # Orquestração completa dos 4 serviços
sonar-project.properties    # Configuração do SonarQube Cloud (org, projectKey e cobertura)
HU e Backlog.md             # Entregável acadêmico formal para a UNIESP
README.md                   # Documentação consolidada do repositório
```

---

## Funcionalidades do MVP e Endpoints da API

Todas as histórias de usuário do MVP (HU01–HU13) estão implementadas ponta a ponta entre Frontend, Backend e Extrator PDF:

| Bloco | HUs | Funcionalidades | Endpoints principais |
| :--- | :--- | :--- | :--- |
| **Produtos** | HU01, HU02 | Cadastro, consulta com busca textual, edição e exclusão de produtos internos | `GET/POST /api/products`, `GET/PUT/DELETE /api/products/:id` |
| **Fornecedores e Vínculos** | HU03, HU04 | Cadastro de fornecedores e memorização automática de associação por chave comercial (`SupplierItemMapping`) | `GET/POST /api/suppliers`, `GET/PUT/DELETE /api/suppliers/:id` |
| **Importação e Extração PDF** | HU05, HU06 | Envio de PDFs até 15 MB por fornecedor, detecção de duplicidade por hash SHA-256, extração tabular (`pdfplumber`) com fallback OCR CPU (`RapidOCR`) | `GET/POST /api/imports`, `GET /api/imports/:id` |
| **Conferência e Conclusão** | HU07, HU08, HU09 | Revisão linha a linha, sinalização de itens não reconhecidos, associação manual e conclusão transacional no histórico de preços | `PATCH /api/imports/:importId/items/:itemId`, `POST /api/imports/:id/complete` |
| **Histórico e Comparações** | HU10, HU11, HU12, HU13 | Histórico imutável de preços (`PriceRecord`), comparação por importação/produto/fornecedor e classificação (`AUMENTOU`, `DIMINUIU`, `SEM_ALTERACAO`, `NOVO`, `PENDENTE`) | `GET /api/comparisons/imports/:importId`, `GET /api/comparisons/history` |

---

## Execução com Docker Compose

Pré-requisitos: Docker Engine e Docker Compose instalados.

1. Copie o arquivo modelo de variáveis de ambiente:

```bash
cp .env.example .env
```

2. Construa as imagens e suba todos os serviços em segundo plano:

```bash
docker compose up --build -d
```

3. Confira o status e a saúde dos containers:

```bash
docker compose ps
```

| Serviço | URL / Porta padrão | Verificação rápida |
| :--- | :--- | :--- |
| **Frontend (Nginx não-root + React)** | `http://localhost:3000` | Acesso à interface web e proxy `/api/health` |
| **Backend (NestJS)** | `http://localhost:3001` | `GET /health` e `GET /api/info` |
| **Extrator PDF (FastAPI)** | `http://127.0.0.1:8000` | `GET /health` e `POST /extract` (restrito ao loopback local) |
| **PostgreSQL 16** | `127.0.0.1:5432` | `pg_isready` automático via healthcheck e migrations via serviço `migrate` |

4. Para encerrar e remover containers e volumes locais:

```bash
docker compose down -v
```

---

## Backlog e Histórias de Usuário

O backlog é operado no GitHub, não em planilha:

| Recurso | Onde |
| :--- | :--- |
| Product Backlog (board) | [Product Backlog — Projeto DevOps](https://github.com/users/rodrigosantoscosta/projects/2) |
| Épicos | issues com label `tipo:epico` |
| Histórias de usuário | issues com label `tipo:hu` |
| Índice gerado | [`.github/backlog/INDEX.md`](.github/backlog/INDEX.md) |
| Entregável acadêmico | [`HU e Backlog.md`](HU%20e%20Backlog.md) |
| Fonte versionada | [`.github/backlog/hus.json`](.github/backlog/hus.json) |

### Fluxo de Trabalho e Rastreabilidade

```mermaid
flowchart LR
    A["Issue HU"] --> B["Backlog no Project"]
    B --> C["Branch huXX-slug"]
    C --> D["PR com Closes #N"]
    D --> E["Pipeline CI Verde"]
    E --> F["Revisão & Aprovação"]
    F --> G["Concluído no board"]
```

| Convenção | Padrão |
| :--- | :--- |
| Branch de HU | `hu01-cadastrar-produtos` (sugestão indicada na issue) |
| Branch de defeito | `fix/<slug>` |
| Commit | `feat(hu01): cadastro de produtos` |
| PR | título com o ID da HU e `Closes #<issue>` no corpo |
| Status do board | Backlog, Refinamento, Pronto, Em andamento, Em review, Concluído |

---

## Pipeline de CI (GitHub Actions)

A esteira de integração contínua é definida em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) e é disparada a cada push ou Pull Request direcionado para a branch `master`:

1. **Validação de Documentação (`validate-docs`):** Executa `scripts/validate-docs.py` para garantir que nenhum link Markdown relativo esteja quebrado, que nenhum caminho absoluto local vaze para o repositório, que a sintaxe dos diagramas Mermaid seja 100% compatível com o GitHub e que a regra Zero Emojis seja respeitada.
2. **Integridade do Backlog (`validate-backlog`):** Verifica o schema do [`.github/backlog/hus.json`](.github/backlog/hus.json) garantindo a presença dos 3 épicos e 13 HUs.
3. **Backend (`backend-check`):** Instala dependências via `npm ci`, gera o Prisma Client e executa `lint`, `tsc --noEmit`, `build` e testes Jest com cobertura (`lcov.info`).
4. **Frontend (`frontend-check`):** Instala dependências via `npm ci` e executa `lint`, `tsc -b --noEmit`, `build` (Vite) e testes Vitest com cobertura (`lcov.info`).
5. **Extrator PDF (`extractor-check`):** Instala dependências Python 3.12, valida compilação (`compileall`), roda `ruff` e executa `pytest` com cobertura (`coverage.xml`) contra as amostras reais em `docs/`.
6. **Qualidade de Código (`sonarqube-cloud`):** Baixa os relatórios de cobertura dos três módulos, autentica no SonarQube Cloud via OIDC Secretless (`SonarSource/sonarqube-auth-action`) e executa a análise estática com `SonarSource/sonarqube-scan-action`.
7. **Containers (`docker-build`):** Valida `docker compose config -q` e executa `docker compose build` garantindo que todas as imagens continuam construindo sem erro.

---

## Sincronização do Backlog

Pré-requisito: `gh` autenticado com escopo de Projects.

```powershell
gh auth refresh -h github.com -s project
```

Comandos úteis:

```powershell
# 1. Conferir o plano sem alterar nada
.\scripts\sync-backlog.ps1

# 2. Aplicar labels, milestone, issues e Project
.\scripts\sync-backlog.ps1 -Apply -ExportIndex

# 3. Reexecutar quando o hus.json mudar
.\scripts\sync-backlog.ps1 -Apply -UpdateExisting -ExportIndex

# 4. Apontar para um Project já criado na interface (por número ou título)
.\scripts\sync-backlog.ps1 -Scope project -ProjectNumber 1 -Apply
```
