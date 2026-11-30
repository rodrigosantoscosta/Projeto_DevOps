# AGENTS.md — Guia Operacional do Repositório

> **TL;DR**
> - Repositório do projeto de DevOps (`Projeto_DevOps`), com MVP funcional (HU01–HU13), Docker Compose e pipeline base em [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
> - Branch principal: **`master`** (alvo de `push`, `pull_request` e entrega final).
> - **SonarQube Cloud:** projeto `rodrigosantoscosta_Projeto_DevOps` (org `rodrigosantoscosta`), *Automatic Analysis* desativado e autenticação via **OIDC Secretless Analysis** (`SonarSource/sonarqube-auth-action` com `id-token: write`).
> - Fluxo padrão para entrega/ajustes: **Modo Enxuto (`/code-workflow`)** -> `/github-actions-hardening` -> `/code-review` (`cw-reviewer`) -> `/doc-closeout` -> `/pr`.

---

## Contexto e Ponteiros do Repositório

Consulte os arquivos abaixo antes de alterar arquitetura, backlog, pipeline ou documentação:

| Assunto | Onde consultar | Quando abrir |
| :--- | :--- | :--- |
| Arquitetura, stack e decisões | [`docs/adr-001-stack-e-arquitetura.md`](docs/adr-001-stack-e-arquitetura.md) | Antes de alterar serviços, banco, extrator PDF ou containers |
| Setup Docker e fluxo de trabalho | [`README.md`](README.md) | Para subir o ambiente, validar portas/healthchecks ou conferir convenções de branch/commit |
| Pipeline de CI atual | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Ao configurar cobertura, SonarQube Cloud ou novos checks |
| Backlog e critérios das HUs | [`.github/backlog/INDEX.md`](.github/backlog/INDEX.md) | Ao implementar ou revisar qualquer História de Usuário (`HU01`–`HU13`) |
| Template de Pull Request | [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md) | Ao preparar descrição e evidências de PR para `master` |
| Validador de Markdown/Mermaid | [`scripts/validate-docs.py`](scripts/validate-docs.py) | Sempre que criar ou editar qualquer `.md` no repositório |

---

## Fluxo Recomendado do Harness Local

```mermaid
flowchart TD
    IN["Demanda no Projeto_DevOps"] --> TIPO{"Escopo da Mudanca"}
    TIPO -->|"CI, SonarQube Cloud ou ajuste pontual"| ENXUTO["Modo Enxuto (/code-workflow)<br/>+ /github-actions-hardening"]
    TIPO -->|"1 feature ou HU (1 sessao)"| FEAT["/grill-with-docs -> /implement (/tdd)"]
    TIPO -->|"Multiplas HUs em paralelo"| SPEC["/grill-with-docs -> /to-spec -> /to-tickets -> /implement-spec"]
    ENXUTO --> REV["/code-review via cw-reviewer (Model=pro)<br/>Eixos Standards + Spec separados"]
    FEAT --> REV
    SPEC --> REV
    REV --> CLOSE["/doc-closeout + validate-docs.py -> /pr"]
```

### Decisões de Roteamento Adotadas

1. **Entrega atual (CI + SonarQube Cloud + Docker + App funcional):**
   - Não abrir árvore de specs/tickets desnecessária para a integração do SonarQube Cloud; usar o **Modo Enxuto do `/code-workflow`** (ou `/implement` direto) para criar `sonar-project.properties`, exportar relatórios de cobertura (`lcov` / `coverage.xml`) e plugar o scan do SonarQube Cloud em [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
   - Executar **`/github-actions-hardening`** após qualquer alteração em `.github/workflows/*.yml`.
2. **Novas funcionalidades ou ajustes de HU:**
   - Para 1 feature/ajuste em uma sessão: `/grill-with-docs` -> `/implement` (orientado por `/tdd`).
   - Para múltiplas HUs em paralelo: rodar `/setup-matt-pocock-skills` (uma vez, se ainda não configurado) e seguir `/grill-with-docs` -> `/to-spec` -> `/to-tickets` -> `/implement-spec`.
3. **Fechamento e Revisão Obrigatórios:**
   - Toda revisão de diff deve rodar isolada via **`cw-reviewer` (`Model="pro"`)** mantendo `## Standards` e `## Spec` separados (nunca inline).
   - Atualizar documentação afetada via `/doc-closeout` e abrir PR contra **`master`** usando `/pr` e [`.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md).

---

## Decisões de Infraestrutura, CI e SonarQube Cloud

- **Método de análise SonarQube Cloud:** CI-based via GitHub Actions (Automatic Analysis desativado no SonarQube Cloud).
- **Identificadores SonarQube Cloud:** `sonar.organization=rodrigosantoscosta` e `sonar.projectKey=rodrigosantoscosta_Projeto_DevOps`.
- **Autenticação no CI (OIDC / Secretless Analysis):** usar `SonarSource/sonarqube-auth-action` antes de `SonarSource/sonarqube-scan-action`, concedendo `permissions: id-token: write` e `contents: read` apenas no job de scan (sem `SONAR_TOKEN` estático em secrets).
- **Gatilhos da pipeline:** eventos `push` e `pull_request` direcionados à branch **`master`** (ver [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).
- **Hardening de Workflows (obrigatório):**
  - Declarar `permissions: contents: read` no nível do workflow e conceder `id-token: write` somente no job do SonarQube Cloud.
  - Usar `persist-credentials: false` em `actions/checkout`.
  - Fixar actions de terceiros (incluindo `SonarSource/sonarqube-auth-action` e `SonarSource/sonarqube-scan-action`) por **SHA completo de 40 caracteres** com comentário da tag de versão.
  - Passar dados externos de eventos via `env:` e nunca interpolar `${{ github.event.* }}` diretamente dentro de blocos `run:`.
- **Conteinerização:** manter [`docker-compose.yml`](docker-compose.yml) e [`.env.example`](.env.example) reprodutíveis em máquina limpa (`cp .env.example .env && docker compose up --build -d`), sem dependências de GPU.

---

## Regras Locais de Qualidade e Documentação

- **Zero Emojis:** nunca usar emojis Unicode em código, commits, PRs ou arquivos `.md`; usar tags em texto puro (`[OK]`, `[AVISO]`, `[FALHA]`, `[INFO]`, `[CRITICO]`).
- **Integridade de Docs (`scripts/validate-docs.py`):** iniciar documentos técnicos com bloco `TL;DR` (até 5 linhas), usar apenas links relativos dentro do repositório (nunca `file://` ou caminhos absolutos locais) e colocar labels Mermaid com `()[]{}:/@` entre aspas duplas. Validar alterações com `python scripts/validate-docs.py`.
- **Regra de Ferro dos Testes:** nunca remover, comentar ou marcar testes como `skip` para forçar build verde; após 2 falhas não triviais, acionar `/diagnosing-bugs`.
- **Aprovação Humana:** nunca executar auto-merge em `master` nem publicar releases sem confirmação explícita do usuário.
