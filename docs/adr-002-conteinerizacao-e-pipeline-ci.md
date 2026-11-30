# ADR 002 — Conteinerização, Proxy Reverso, Pipeline CI/CD e Estratégia de Branching

> **TL;DR**
> - **Docker Compose** é o método recomendado de execução para unificar Node.js 20, Python 3.12 e PostgreSQL 16 sem conflitos locais.
> - Serviço one-shot `migrate` executa `prisma migrate deploy` antes da subida do `backend`, mantendo a imagem de runtime enxuta.
> - **Nginx** no `frontend` atua como servidor estático não-root (`:8080`) e proxy reverso `/api/` para `backend:3001`, evitando CORS em produção.
> - Pipeline CI no **GitHub Actions** valida docs, backlog, testes com cobertura, **SonarQube Cloud (OIDC)** e build Docker.
> - **GitHub Flow** adotado em vez de Git Flow: trunk único (`master`), branches curtas por HU/ajuste e integração obrigatória via PR.

---

## 1. Contexto

Como o sistema combina dois runtimes distintos (**Node.js 20** para frontend/backend e **Python 3.12** com bibliotecas nativas de sistema para `pdfplumber` e `RapidOCR`) além de um banco **PostgreSQL 16** com migrations versionadas, a execução manual em máquina local exige múltiplos passos de configuração e fica sujeita a divergências de versão entre desenvolvedores e o ambiente de CI.

---

## 2. Decisões de Arquitetura de Infraestrutura

### 2.1 Orquestração Recomendada via Docker Compose

O arquivo [`docker-compose.yml`](../docker-compose.yml) define a topologia completa com rede interna isolada (`app-network`), volume persistente (`postgres_data`) e ordem determinística de inicialização via `healthcheck` e `depends_on`:

```mermaid
flowchart LR
    PG["postgres (PostgreSQL 16-alpine)"] -->|"service_healthy"| MIG["migrate (target: builder, restart: no)"]
    PG -->|"service_healthy"| EXT["pdf-extractor (Python 3.12-slim :8000)"]
    MIG -->|"service_completed_successfully"| API["backend (Node 20 :3001)"]
    EXT -->|"service_healthy"| API
    API -->|"service_healthy"| WEB["frontend (Nginx :8080 -> host :3000)"]
```

### 2.2 Serviço `migrate` Separado (One-Shot) vs. Migration no Startup da API

| Alternativa | Prós | Contras / Decisão |
| :--- | :--- | :--- |
| **Migration no entrypoint do `backend`** | Um container a menos no Compose | Exige manter ferramentas de CLI/build na imagem final e cria risco de *race condition* se houver múltiplas réplicas da API |
| **Serviço dedicado `migrate` (`restart: "no"`)** | Reaproveita o estágio `builder` do `backend/Dockerfile`, garante execução única antes da API subir (`service_completed_successfully`) e mantém a imagem de produção enxuta | **Adotado** no [`docker-compose.yml`](../docker-compose.yml) |

### 2.3 Proxy Reverso no Nginx do Frontend (`frontend/nginx.conf`)

No ambiente conteinerizado, o container `frontend` (Nginx na porta `8080`, mapeada para `3000` no host) serve o bundle estático do Vite e faz proxy reverso de `/api/` e `/api/health` diretamente para `http://backend:3001`:

- **Eliminação de acoplamento de URL no bundle:** o build do Vite recebe `VITE_API_URL=/api`, permitindo que a mesma imagem funcione atrás de qualquer domínio ou porta sem recompilação.
- **Same-origin no navegador:** como frontend e `/api/*` respondem na mesma origem (`http://localhost:3000`), evita-se problemas de CORS em produção.
- **Suporte a uploads e OCR:** [`frontend/nginx.conf`](../frontend/nginx.conf) configura `client_max_body_size 16m` (alinhado ao limite de 15 MB do MVP) e `proxy_read_timeout 120s` para acomodar PDFs que acionem fallback OCR.

### 2.4 Pipeline de CI e Análise Estática (GitHub Actions + SonarQube Cloud)

A esteira em [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) foi desenhada com os seguintes princípios:

- **Falha rápida em gates independentes:** `validate-docs` (integridade de Markdown/Mermaid e regra Zero Emojis) e `validate-backlog` (schema de `.github/backlog/hus.json`) rodam em paralelo aos checks dos módulos (`backend-check`, `frontend-check`, `extractor-check`).
- **Consolidação de cobertura para o SonarQube Cloud:** os relatórios `lcov.info` (Jest e Vitest) e `coverage.xml` (Pytest) são normalizados e enviados em um único job `sonarqube-cloud`.
- **OIDC Secretless Analysis:** a autenticação no SonarQube Cloud utiliza `SonarSource/sonarqube-auth-action` com `id-token: write`, eliminando o armazenamento de `SONAR_TOKEN` estático em secrets.
- **Hardening de Supply Chain:** todas as actions de terceiros são fixadas por hash SHA-1 completo de 40 caracteres, com `permissions: contents: read` por padrão e `persist-credentials: false` no checkout.

### 2.5 Estratégia de Branching: GitHub Flow em vez de Git Flow

O repositório adota intencionalmente o **GitHub Flow** (trunk único em `master` com branches curtas e Pull Requests), descartando o **Git Flow** clássico (`master` + `develop` + `release/*` + `hotfix/*`):

| Critério | Git Flow (`master` + `develop` + `release/*`) | GitHub Flow (`master` + branches curtas + PR) |
| :--- | :--- | :--- |
| **Caso de uso ideal** | Produtos com releases lentas e múltiplas versões mantidas em produção simultaneamente | Aplicações web/CI contínuo com uma única linha principal sempre integrável |
| **Atrito operacional (time de 3 devs)** | Alto: exige merges redundantes entre `feature`, `develop`, `release` e `master` | Baixo: branch curta (`huXX-slug`, `fix/<slug>`, `ci/<slug>`) -> PR -> merge na `master` |
| **Alinhamento com CI e SonarQube** | Exige duplicar gatilhos e manter análises fragmentadas entre branches longas | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) valida todo `pull_request` e `push` diretamente contra `master` |
| **Rastreabilidade de entrega** | Dispersa entre branches intermediárias | Linear na `master`, vinculando cada PR à respectiva issue (`Closes #N`) |

```mermaid
flowchart LR
    M1["master (estavel)"] -->|"git checkout -b huXX-slug"| B["Branch curta (HU / fix / ci)"]
    B -->|"Pull Request para master"| CI["CI + SonarQube Cloud + Review"]
    CI -->|"Checks verdes e aprovado"| M2["Merge em master"]
```

- **Quando o Git Flow voltaria a fazer sentido:** apenas se o sistema passasse a manter múltiplas versões paralelas em produção com janelas longas de homologação, ou se houvesse exigência formal externa pelo modelo `develop`/`release/*`.

---

## 3. Consequências

- **Onboarding em 2 comandos:** qualquer pessoa ou avaliador sobe o ambiente completo com `cp .env.example .env && docker compose up --build -d`.
- **Paridade Dev / CI / Demo:** o job `docker-build` no CI valida `docker compose config -q` e `docker compose build` a cada PR para `master`, garantindo que o fluxo Docker recomendado não quebre silenciosamente.
- **Entrega contínua sem atrito de merge:** branches curtas validadas por PR contra `master` mantêm o histórico limpo e o pipeline único sem sobrecarga de manutenção da branch `develop`.
- **Alternativa nativa preservada:** desenvolvedores que precisem de hot-reload rápido em um módulo específico ainda podem usar a execução local nativa documentada no [`README.md`](../README.md).
