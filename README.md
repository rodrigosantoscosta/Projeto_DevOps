# Projeto DevOps — Monitoramento de Preços, Estoque e Compras

Sistema web desacoplado para gestão de produtos e fornecedores, importação automatizada de listas de preços em PDF com conferência assistida e análise histórica de variações de cotação.

<p align="left">
  <a href="https://react.dev/"><img src="https://cdn.simpleicons.org/react/61DAFB" width="16" height="16" alt="React" /> <b>React</b></a> &nbsp;&bull;&nbsp;
  <a href="https://vite.dev/"><img src="https://cdn.simpleicons.org/vite/646CFF" width="16" height="16" alt="Vite" /> <b>Vite</b></a> &nbsp;&bull;&nbsp;
  <a href="https://www.typescriptlang.org/"><img src="https://cdn.simpleicons.org/typescript/3178C6" width="16" height="16" alt="TypeScript" /> <b>TypeScript</b></a> &nbsp;&bull;&nbsp;
  <a href="https://nestjs.com/"><img src="https://cdn.simpleicons.org/nestjs/E0234E" width="16" height="16" alt="NestJS" /> <b>NestJS</b></a> &nbsp;&bull;&nbsp;
  <a href="https://nodejs.org/"><img src="https://cdn.simpleicons.org/nodedotjs/339933" width="16" height="16" alt="Node.js" /> <b>Node.js</b></a> &nbsp;&bull;&nbsp;
  <a href="https://www.prisma.io/"><img src="https://cdn.simpleicons.org/prisma/2D3748" width="16" height="16" alt="Prisma" /> <b>Prisma</b></a> &nbsp;&bull;&nbsp;
  <a href="https://www.postgresql.org/"><img src="https://cdn.simpleicons.org/postgresql/4169E1" width="16" height="16" alt="PostgreSQL" /> <b>PostgreSQL</b></a> &nbsp;&bull;&nbsp;
  <a href="https://www.python.org/"><img src="https://cdn.simpleicons.org/python/3776AB" width="16" height="16" alt="Python" /> <b>Python</b></a> &nbsp;&bull;&nbsp;
  <a href="https://fastapi.tiangolo.com/"><img src="https://cdn.simpleicons.org/fastapi/009688" width="16" height="16" alt="FastAPI" /> <b>FastAPI</b></a> &nbsp;&bull;&nbsp;
  <a href="https://www.docker.com/"><img src="https://cdn.simpleicons.org/docker/2496ED" width="16" height="16" alt="Docker" /> <b>Docker</b></a> &nbsp;&bull;&nbsp;
  <a href="https://github.com/features/actions"><img src="https://cdn.simpleicons.org/githubactions/2088FF" width="16" height="16" alt="GitHub Actions" /> <b>GitHub Actions</b></a> &nbsp;&bull;&nbsp;
  <a href="https://sonarcloud.io/"><img src="https://cdn.simpleicons.org/sonarqubecloud/F3702A" width="16" height="16" alt="SonarQube Cloud" /> <b>SonarQube Cloud</b></a>
</p>

> [!NOTE]
> **TL;DR:**
> - **Stack:** **TypeScript** (**NestJS** + **React/Vite**) + **Prisma ORM** + **PostgreSQL 16** + Microserviço **Python 3.12** (**FastAPI** + `pdfplumber` + `RapidOCR` em CPU).
> - **Escopo MVP:** 3 épicos e 13 histórias de usuário (`HU01`–`HU13`) implementadas ponta a ponta entre Frontend, Backend e Extrator PDF.
> - **Execução recomendada (Docker Compose):** copie `.env.example` para `.env` e execute `docker compose up --build -d` para subir banco, migrations, extrator PDF, backend (`:3001`) e frontend (`:3000`).
> - **Qualidade e CI:** pipeline automatizada em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) com cobertura e análise no SonarQube Cloud.

---

## Contexto Acadêmico e Equipe

- **Instituição:** Centro Universitário UNIESP
- **Disciplina:** DevOps
- **Equipe:**
  - Alexander Augusto de Figueiredo Baxendale
  - Pedro Neto Amâncio de Lima
  - Rodrigo Santos Costa

---

## Como Executar o Projeto

### 1. Execução com Docker Compose (Recomendado)

A forma recomendada de subir toda a aplicação é via **Docker Compose**, pois garante paridade com o ambiente de CI, isola os ecossistemas Node.js 20 e Python 3.12 (incluindo bibliotecas de sistema do `RapidOCR`/OpenCV) e executa automaticamente as migrations do banco antes de iniciar a API.

```mermaid
flowchart LR
    PG["postgres (PostgreSQL 16)"] -->|"healthy"| MIG["migrate (Prisma migrate deploy)"]
    PG -->|"healthy"| EXT["pdf-extractor (FastAPI :8000)"]
    MIG -->|"completed_successfully"| API["backend (NestJS :3001)"]
    EXT -->|"healthy"| API
    API -->|"healthy"| WEB["frontend (Nginx :3000 -> :8080)"]
```

#### Pré-requisitos

| Ferramenta | Versão Recomendada | Finalidade |
| :--- | :--- | :--- |
| <a href="https://www.docker.com/"><img src="https://cdn.simpleicons.org/docker/2496ED" width="14" height="14" alt="" /> **Docker Engine + Compose**</a> | `>= 24.x` / Compose `v2` | Build e orquestração dos containers (`postgres`, `migrate`, `pdf-extractor`, `backend`, `frontend`) |
| **Git** | Qualquer versão recente | Clonagem e versionamento do repositório |

#### Passo a passo

1. **Clone o repositório:**

```bash
git clone https://github.com/rodrigosantoscosta/Projeto_DevOps.git
cd Projeto_DevOps
```

2. **Crie o arquivo `.env` na raiz a partir do modelo [`.env.example`](.env.example):**

**Linux / macOS / Git Bash:**
```bash
cp .env.example .env
```

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```

3. **Suba toda a stack em segundo plano:**

```bash
docker compose up --build -d
```

4. **Acompanhe o status e os healthchecks dos containers:**

```bash
docker compose ps
docker compose logs -f backend pdf-extractor
```

#### Verificação Rápida dos Serviços (Docker)

| Serviço | URL no Host | Endpoint / Verificação |
| :--- | :--- | :--- |
| **Frontend (React + Nginx)** | `http://localhost:3000` | Interface web principal (proxy `/api` para `backend:3001`) |
| **Backend (NestJS)** | `http://localhost:3001` | `GET /health` e `GET /api/info` |
| **Extrator PDF (FastAPI)** | `http://127.0.0.1:8000` | `GET /health` e `GET /docs` (Swagger FastAPI) |
| **PostgreSQL 16** | `127.0.0.1:5432` | Volume persistente `postgres_data` |

Para encerrar os containers mantendo os dados do banco:

```bash
docker compose down
```

Para encerrar e remover containers e volumes locais:

```bash
docker compose down -v
```

---

### 2. Execução Local Nativa (Sem Docker — Alternativa para Desenvolvimento)

Caso prefira rodar os serviços diretamente no sistema operacional (por exemplo, para depuração rápida sem rebuild de imagem), siga as etapas abaixo.

#### 1. Pré-requisitos do Sistema

| Ferramenta | Versão Recomendada | Finalidade |
| :--- | :--- | :--- |
| <a href="https://nodejs.org/"><img src="https://cdn.simpleicons.org/nodedotjs/339933" width="14" height="14" alt="" /> **Node.js**</a> | `20.x LTS` (ou `>= 20.6`) | Execução do Backend NestJS e build/dev do Frontend Vite |
| **npm** | `>= 10.x` | Gerenciador de pacotes dos módulos `backend` e `frontend` |
| <a href="https://www.python.org/"><img src="https://cdn.simpleicons.org/python/3776AB" width="14" height="14" alt="" /> **Python**</a> | `3.12` | Runtime do microserviço `pdf-extractor` (`FastAPI` + `pdfplumber` + `RapidOCR`) |
| <a href="https://www.postgresql.org/"><img src="https://cdn.simpleicons.org/postgresql/4169E1" width="14" height="14" alt="" /> **PostgreSQL**</a> | `16` | Banco de dados relacional local rodando na porta `5432` |
| **Git** | Qualquer versão recente | Clonagem e versionamento do repositório |

> [!TIP]
> Em Linux (Debian/Ubuntu), caso a extração via fallback `RapidOCR` / OpenCV exija bibliotecas de sistema, instale `libglib2.0-0`, `libgl1` e `libgomp1` (`sudo apt-get install -y libglib2.0-0 libgl1 libgomp1`).

---

#### 2. Preparação do PostgreSQL Local

Certifique-se de que o serviço do PostgreSQL 16 esteja ativo localmente e crie o usuário e o banco de dados utilizados pelo projeto:

```sql
CREATE USER devops WITH PASSWORD 'devops_local_change_me';
CREATE DATABASE projeto_devops OWNER devops;
```

Exemplo rápido via `psql` (substitua pelo seu superusuário local, se necessário):

```bash
psql -U postgres -c "CREATE USER devops WITH PASSWORD 'devops_local_change_me';"
psql -U postgres -c "CREATE DATABASE projeto_devops OWNER devops;"
```

> [!NOTE]
> Caso prefira usar um usuário, senha, porta ou banco já existente no seu PostgreSQL local, basta ajustar a variável `DATABASE_URL` no passo seguinte.

---

#### 3. Configuração das Variáveis de Ambiente (`backend/.env`)

O Prisma CLI (`npx prisma migrate deploy`) lê automaticamente o arquivo `backend/.env`. Além disso, como o Backend NestJS lê `process.env` diretamente (sem pacote `dotenv` em runtime), utilizaremos `--env-file=.env` no Node.js ou variáveis exportadas no terminal ao iniciar a API.

Crie o arquivo `backend/.env` com os endereços locais (usando `localhost` / `127.0.0.1` em vez dos hostnames da rede Docker):

**No Linux / macOS / Git Bash:**
```bash
cat <<'EOF' > backend/.env
DATABASE_URL="postgresql://devops:devops_local_change_me@localhost:5432/projeto_devops?schema=public"
PORT=3001
EXTRACTOR_URL="http://127.0.0.1:8000"
CORS_ORIGIN="http://localhost:3000"
EOF
```

**No Windows PowerShell:**
```powershell
@"
DATABASE_URL="postgresql://devops:devops_local_change_me@localhost:5432/projeto_devops?schema=public"
PORT=3001
EXTRACTOR_URL="http://127.0.0.1:8000"
CORS_ORIGIN="http://localhost:3000"
"@ | Set-Content -Path backend/.env -Encoding UTF8
```

| Variável | Descrição | Valor Padrão Local (Sem Docker) |
| :--- | :--- | :--- |
| `DATABASE_URL` | String de conexão do PostgreSQL usada pelo Prisma | `postgresql://devops:devops_local_change_me@localhost:5432/projeto_devops?schema=public` |
| `PORT` | Porta HTTP em que o Backend NestJS escuta | `3001` |
| `EXTRACTOR_URL` | URL base do microserviço Python de extração de PDF | `http://127.0.0.1:8000` |
| `CORS_ORIGIN` | Origens permitidas no CORS do Backend | `http://localhost:3000` |

- **Frontend (`frontend/`):** em modo de desenvolvimento (`npm run dev`), [`frontend/vite.config.ts`](frontend/vite.config.ts) faz proxy automático de `/api` e `/api/health` para `http://localhost:3001`, não exigindo `.env`. Caso queira apontar para outra URL da API, defina `VITE_API_URL`.
- **Extrator PDF (`services/pdf-extractor/`):** serviço stateless que escuta na porta `8000` por padrão e não requer `.env`.

---

#### 4. Instalação das Dependências e Migrations

**A. Extrator PDF (`services/pdf-extractor`):**

**No Linux / macOS / Git Bash:**
```bash
cd services/pdf-extractor
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
cd ../..
```

**No Windows PowerShell:**
```powershell
cd services/pdf-extractor
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt -r requirements-dev.txt
cd ../..
```

**B. Backend (`backend`) e Banco de Dados (Prisma):**

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
cd ..
```

**C. Frontend (`frontend`):**

```bash
cd frontend
npm install
cd ..
```

---

#### 5. Execução em 3 Terminais

```mermaid
flowchart LR
    T3["Terminal 3: Frontend Vite (localhost:3000)"] -->|"/api/* (Proxy Vite)"| T2["Terminal 2: Backend NestJS (localhost:3001)"]
    T2 -->|"Prisma ORM"| PG["PostgreSQL 16 (localhost:5432)"]
    T2 -->|"POST /extract"| T1["Terminal 1: Extrator PDF FastAPI (127.0.0.1:8000)"]
```

##### Terminal 1 — Extrator PDF (<img src="https://cdn.simpleicons.org/fastapi/009688" width="14" height="14" alt="" /> FastAPI)

**Linux / macOS / Git Bash:**
```bash
cd services/pdf-extractor
source .venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Windows PowerShell:**
```powershell
cd services/pdf-extractor
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

##### Terminal 2 — Backend API (<img src="https://cdn.simpleicons.org/nestjs/E0234E" width="14" height="14" alt="" /> NestJS)

```bash
cd backend
npm run build
node --env-file=.env dist/main.js
```

> [!TIP]
> Se estiver usando uma versão do Node.js anterior à `20.6` (sem suporte a `--env-file`), exporte as variáveis no shell antes de executar `npm start`:
> - **Linux/macOS:** `set -a && source .env && set +a && npm start`
> - **Windows PowerShell:** `$env:DATABASE_URL="postgresql://devops:devops_local_change_me@localhost:5432/projeto_devops?schema=public"; $env:EXTRACTOR_URL="http://127.0.0.1:8000"; npm start`

##### Terminal 3 — Frontend SPA (<img src="https://cdn.simpleicons.org/react/61DAFB" width="14" height="14" alt="" /> React + <img src="https://cdn.simpleicons.org/vite/646CFF" width="14" height="14" alt="" /> Vite)

```bash
cd frontend
npm run dev
```

##### Verificação Rápida dos Serviços (Nativo)

| Serviço | URL Local | Endpoint de Saúde / Teste |
| :--- | :--- | :--- |
| **Frontend (React + Vite)** | `http://localhost:3000` | Interface web principal (proxy `/api` ativo) |
| **Backend (NestJS)** | `http://localhost:3001` | `GET /health` e `GET /api/info` |
| **Extrator PDF (FastAPI)** | `http://127.0.0.1:8000` | `GET /health` e `GET /docs` (Swagger FastAPI) |
| **PostgreSQL 16** | `127.0.0.1:5432` | `psql -U devops -d projeto_devops -c "SELECT 1;"` |

---

## Arquitetura e Stack Tecnológica

O sistema adota uma arquitetura de serviços desacoplados projetada para rodar nativamente em CPU comum (sem dependência de GPU), tanto em desenvolvimento local quanto nos runners de CI.

```mermaid
flowchart LR
    subgraph UI ["Interface do Usuário"]
        SPA["Frontend SPA (React + Vite + TypeScript)"]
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

| Componente | Tecnologias | Papel no Sistema |
| :--- | :--- | :--- |
| **Backend API** | <a href="https://nestjs.com/"><img src="https://cdn.simpleicons.org/nestjs/E0234E" width="14" height="14" alt="" /> **NestJS 10**</a>, <a href="https://www.typescriptlang.org/"><img src="https://cdn.simpleicons.org/typescript/3178C6" width="14" height="14" alt="" /> **TypeScript**</a>, <a href="https://www.prisma.io/"><img src="https://cdn.simpleicons.org/prisma/2D3748" width="14" height="14" alt="" /> **Prisma ORM**</a> | Regras de negócio, cadastro de produtos e fornecedores (`HU01`–`HU04`), orquestração de importações (`HU05`–`HU09`), histórico e comparação de preços (`HU10`–`HU13`). |
| **Frontend SPA** | <a href="https://react.dev/"><img src="https://cdn.simpleicons.org/react/61DAFB" width="14" height="14" alt="" /> **React 18**</a>, <a href="https://vite.dev/"><img src="https://cdn.simpleicons.org/vite/646CFF" width="14" height="14" alt="" /> **Vite 6**</a>, <a href="https://www.typescriptlang.org/"><img src="https://cdn.simpleicons.org/typescript/3178C6" width="14" height="14" alt="" /> **TypeScript**</a> | Interface web para gestão de catálogo, envio de PDFs, conferência/correção linha a linha (`HU07`, `HU08`) e consulta de variações de preço (`HU13`). |
| **Extrator PDF** | <a href="https://www.python.org/"><img src="https://cdn.simpleicons.org/python/3776AB" width="14" height="14" alt="" /> **Python 3.12**</a>, <a href="https://fastapi.tiangolo.com/"><img src="https://cdn.simpleicons.org/fastapi/009688" width="14" height="14" alt="" /> **FastAPI**</a>, `pdfplumber`, `RapidOCR` | Serviço stateless de extração tabular direta com fallback OCR em CPU (ONNX Runtime) para PDFs digitalizados. |
| **Banco de Dados** | <a href="https://www.postgresql.org/"><img src="https://cdn.simpleicons.org/postgresql/4169E1" width="14" height="14" alt="" /> **PostgreSQL 16**</a> | Armazenamento relacional com integridade referencial estrita e migrations SQL versionadas via Prisma. |
| **Testes e Qualidade** | <a href="https://jestjs.io/"><img src="https://cdn.simpleicons.org/jest/C21325" width="14" height="14" alt="" /> **Jest**</a>, <a href="https://vitest.dev/"><img src="https://cdn.simpleicons.org/vitest/6E9F18" width="14" height="14" alt="" /> **Vitest**</a>, <a href="https://docs.pytest.org/"><img src="https://cdn.simpleicons.org/pytest/0A9EDC" width="14" height="14" alt="" /> **Pytest**</a>, <a href="https://sonarcloud.io/"><img src="https://cdn.simpleicons.org/sonarqubecloud/F3702A" width="14" height="14" alt="" /> **SonarQube Cloud**</a> | Testes automatizados nos 3 módulos com exportação de cobertura (`lcov.info` e `coverage.xml`) e inspeção estática via OIDC. |
| **CI e Containers** | <a href="https://github.com/features/actions"><img src="https://cdn.simpleicons.org/githubactions/2088FF" width="14" height="14" alt="" /> **GitHub Actions**</a>, <a href="https://www.docker.com/"><img src="https://cdn.simpleicons.org/docker/2496ED" width="14" height="14" alt="" /> **Docker**</a>, <a href="https://nginx.org/"><img src="https://cdn.simpleicons.org/nginx/009639" width="14" height="14" alt="" /> **Nginx**</a> | Esteira de integração contínua, orquestração recomendada via Compose e empacotamento em containers para publicação. |

Para entender os trade-offs técnicos (como a escolha de um microserviço Python para PDFs em vez de TypeScript puro, o descarte de modelos dependentes de GPU, a estratégia de containers e o pipeline CI), consulte:
- [`docs/adr-001-stack-e-arquitetura.md`](docs/adr-001-stack-e-arquitetura.md)
- [`docs/adr-002-conteinerizacao-e-pipeline-ci.md`](docs/adr-002-conteinerizacao-e-pipeline-ci.md)

---

## Estrutura do Repositório

```text
Projeto_DevOps/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Formulários padronizados para issues
│   ├── PULL_REQUEST_TEMPLATE.md    # Checklist de Definition of Done e rastreabilidade
│   ├── workflows/
│   │   └── ci.yml                  # Pipeline CI (docs, backlog, módulos, SonarQube e Docker)
│   └── backlog/
│       ├── hus.json                # Fonte versionada canônica (épicos, HUs e critérios)
│       └── INDEX.md                # Índice gerado de rastreabilidade
├── backend/
│   ├── prisma/
│   │   ├── migrations/             # Migrations SQL versionadas do PostgreSQL
│   │   └── schema.prisma           # Schema relacional Prisma
│   ├── src/                        # API NestJS (products, suppliers, imports, comparisons)
│   ├── Dockerfile                  # Imagem multi-stage (Node 20)
│   └── package.json                # Scripts de build, lint e testes (Jest)
├── frontend/
│   ├── src/                        # SPA React (pages, api client e testes Vitest)
│   ├── nginx.conf                  # Servidor estático não-root (porta 8080) e proxy /api
│   ├── Dockerfile                  # Build Vite + servidor Nginx
│   ├── vite.config.ts              # Configuração Vite e proxy local (/api -> :3001)
│   └── package.json                # Scripts dev, build, lint e testes (Vitest)
├── services/
│   └── pdf-extractor/
│       ├── app/                    # API FastAPI (pdfplumber + PyMuPDF + fallback RapidOCR)
│       ├── tests/                  # Testes Pytest com amostras reais em docs/
│       ├── Dockerfile              # Imagem Python 3.12-slim
│       ├── pyproject.toml          # Configuração Ruff e Pytest
│       ├── requirements.txt        # Dependências de runtime Python
│       └── requirements-dev.txt    # Dependências de teste/lint (pytest, pytest-cov, ruff)
├── docs/
│   ├── adr-001-stack-e-arquitetura.md
│   ├── adr-002-conteinerizacao-e-pipeline-ci.md
│   ├── guia-teste-manual.md
│   ├── Fornecedor_1.pdf            # Amostra tabular com código interno
│   └── Fornecedor_2.pdf            # Amostra tabular sem código interno
├── scripts/
│   ├── sync-backlog.ps1            # Sincronização idempotente com GitHub Projects
│   └── validate-docs.py            # Validador de links GFM, Mermaid e regra Zero Emojis
├── .env.example                    # Modelo de variáveis de ambiente
├── docker-compose.yml              # Orquestração recomendada da stack via Docker
├── sonar-project.properties        # Configuração do SonarQube Cloud
├── HU e Backlog.md                 # Entregável acadêmico formal para a UNIESP
└── README.md                       # Documentação principal (este arquivo)
```

---

## Funcionalidades do MVP e Endpoints da API

Todas as histórias de usuário do MVP (`HU01`–`HU13`) estão implementadas ponta a ponta:

| Bloco | HUs | Funcionalidades | Endpoints principais |
| :--- | :--- | :--- | :--- |
| **Produtos** | `HU01`, `HU02` | Cadastro, consulta com busca textual, edição e exclusão de produtos internos | `GET/POST /api/products`, `GET/PUT/DELETE /api/products/:id` |
| **Fornecedores e Vínculos** | `HU03`, `HU04` | Cadastro de fornecedores e memorização automática de associação por chave comercial (`SupplierItemMapping`) | `GET/POST /api/suppliers`, `GET/PUT/DELETE /api/suppliers/:id` |
| **Importação e Extração PDF** | `HU05`, `HU06` | Envio de PDFs até 15 MB por fornecedor, detecção de duplicidade por hash SHA-256, extração tabular (`pdfplumber`) com fallback OCR CPU (`RapidOCR`) | `GET/POST /api/imports`, `GET /api/imports/:id` |
| **Conferência e Conclusão** | `HU07`, `HU08`, `HU09` | Revisão linha a linha, sinalização de itens não reconhecidos, associação manual e conclusão transacional no histórico de preços | `PATCH /api/imports/:importId/items/:itemId`, `POST /api/imports/:id/complete` |
| **Histórico e Comparações** | `HU10`, `HU11`, `HU12`, `HU13` | Histórico imutável de preços (`PriceRecord`), comparação por importação/produto/fornecedor e classificação (`AUMENTOU`, `DIMINUIU`, `SEM_ALTERACAO`, `NOVO`, `PENDENTE`) | `GET /api/comparisons/imports/:importId`, `GET /api/comparisons/history` |

---

## Execução dos Testes Automatizados e Qualidade

### <img src="https://cdn.simpleicons.org/jest/C21325" width="16" height="16" alt="" /> Backend (NestJS + Jest)

```bash
cd backend
npm run lint        # ESLint
npx tsc --noEmit    # Verificacao de tipos TypeScript
npm run build       # Compilacao
npm test            # Testes unitarios (Jest)
npm run test:cov    # Testes + relatorio LCOV em backend/coverage/lcov.info
```

### <img src="https://cdn.simpleicons.org/vitest/6E9F18" width="16" height="16" alt="" /> Frontend (React + Vitest)

```bash
cd frontend
npm run lint        # ESLint
npx tsc -b --noEmit # Verificacao de tipos TypeScript
npm run build       # Build de producao Vite
npm test            # Testes de componentes e paginas (Vitest)
npm run test:cov    # Testes + relatorio LCOV em frontend/coverage/lcov.info
```

### <img src="https://cdn.simpleicons.org/pytest/0A9EDC" width="16" height="16" alt="" /> Extrator PDF (Python + Pytest + Ruff)

Com o ambiente virtual `.venv` ativado em `services/pdf-extractor`:

```bash
python -m compileall -q app
ruff check .
pytest --cov=app --cov-report=xml:coverage.xml -v
```

### Validação de Documentação e Mermaid (Raiz)

```bash
python scripts/validate-docs.py
```

---

## Pipeline de CI e Qualidade Contínua

A esteira de integração contínua em [`.github/workflows/ci.yml`](.github/workflows/ci.yml) é executada a cada `push` ou `pull_request` direcionado para `master`:

1. **Validação de Documentação (`validate-docs`):** executa [`scripts/validate-docs.py`](scripts/validate-docs.py) garantindo links GFM válidos, zero caminhos locais absolutos, sintaxe Mermaid compatível e conformidade com a regra Zero Emojis.
2. **Integridade do Backlog (`validate-backlog`):** valida o schema de [`.github/backlog/hus.json`](.github/backlog/hus.json) (3 épicos e 13 HUs).
3. **Backend (`backend-check`):** instala dependências (`npm ci`), gera Prisma Client, roda `lint`, `tsc --noEmit`, `build` e `npm run test:cov`.
4. **Frontend (`frontend-check`):** instala dependências (`npm ci`), roda `lint`, `tsc -b --noEmit`, `build` e `npm run test:cov`.
5. **Extrator PDF (`extractor-check`):** valida compilação Python 3.12 (`compileall`), roda `ruff` e executa `pytest` com cobertura (`coverage.xml`) contra as amostras em `docs/`.
6. **Qualidade Estática (<img src="https://cdn.simpleicons.org/sonarqubecloud/F3702A" width="14" height="14" alt="" /> `sonarqube-cloud`):** normaliza os relatórios de cobertura dos três módulos, autentica via **OIDC Secretless** (`SonarSource/sonarqube-auth-action`) e executa o scan com `SonarSource/sonarqube-scan-action` usando [`sonar-project.properties`](sonar-project.properties).
7. **Containers (<img src="https://cdn.simpleicons.org/docker/2496ED" width="14" height="14" alt="" /> `docker-build`):** valida `docker compose config -q` e executa `docker compose build`.

---

## Backlog, Histórias de Usuário e Sincronização

O backlog é gerenciado diretamente no GitHub (Issues + Project):

| Recurso | Onde consultar |
| :--- | :--- |
| Product Backlog (board) | [Product Backlog — Projeto DevOps](https://github.com/users/rodrigosantoscosta/projects/2) |
| Épicos | Issues com label `tipo:epico` |
| Histórias de usuário | Issues com label `tipo:hu` |
| Índice gerado | [`.github/backlog/INDEX.md`](.github/backlog/INDEX.md) |
| Entregável acadêmico | [`HU e Backlog.md`](HU%20e%20Backlog.md) |
| Fonte versionada | [`.github/backlog/hus.json`](.github/backlog/hus.json) |

### Fluxo de Trabalho e Rastreabilidade

O projeto adota **GitHub Flow** (trunk único em `master` com branches curtas integradas via Pull Request, sem branch `develop` intermediária; justificativa detalhada em [`docs/adr-002-conteinerizacao-e-pipeline-ci.md`](docs/adr-002-conteinerizacao-e-pipeline-ci.md)):

```mermaid
flowchart LR
    A["Issue HU"] --> B["Backlog no Project"]
    B --> C["Branch huXX-slug"]
    C --> D["PR com Closes #N"]
    D --> E["Pipeline CI Verde"]
    E --> F["Revisão e Aprovação"]
    F --> G["Concluído no board"]
```

| Convenção | Padrão |
| :--- | :--- |
| Branch de HU | `hu01-cadastrar-produtos` (sugestão indicada na issue) |
| Branch de defeito | `fix/<slug>` |
| Commit | `feat(hu01): cadastro de produtos` |
| Pull Request | Título com o ID da HU e `Closes #<issue>` no corpo (ver [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md)) |
| Status do board | `Backlog`, `Refinamento`, `Pronto`, `Em andamento`, `Em review`, `Concluído` |

### Sincronização do Backlog (`scripts/sync-backlog.ps1`)

Pré-requisito: GitHub CLI (`gh`) autenticado com escopo de Projects (`gh auth refresh -h github.com -s project`).

```powershell
# 1. Conferir o plano sem alterar nada
.\scripts\sync-backlog.ps1

# 2. Aplicar labels, milestone, issues e Project
.\scripts\sync-backlog.ps1 -Apply -ExportIndex

# 3. Reexecutar quando o hus.json mudar
.\scripts\sync-backlog.ps1 -Apply -UpdateExisting -ExportIndex

# 4. Apontar para um Project ja criado na interface (por numero ou titulo)
.\scripts\sync-backlog.ps1 -Scope project -ProjectNumber 1 -Apply
```

---

## Referências

- **Decisão Arquitetural e Stack Tecnológica (ADR 001):** [`docs/adr-001-stack-e-arquitetura.md`](docs/adr-001-stack-e-arquitetura.md)
- **Conteinerização, Proxy, CI e GitHub Flow (ADR 002):** [`docs/adr-002-conteinerizacao-e-pipeline-ci.md`](docs/adr-002-conteinerizacao-e-pipeline-ci.md)
- **Guia de Teste Manual (Validação Humana):** [`docs/guia-teste-manual.md`](docs/guia-teste-manual.md)
- **Índice do Backlog e Issues:** [`.github/backlog/INDEX.md`](.github/backlog/INDEX.md)
- **Entregável Acadêmico (HUs e Backlog):** [`HU e Backlog.md`](HU%20e%20Backlog.md)
- **Pipeline de Integração Contínua:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml)
- **Configuração SonarQube Cloud:** [`sonar-project.properties`](sonar-project.properties)
