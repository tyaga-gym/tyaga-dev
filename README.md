# `tyaga-dev`

Meta-репозиторий оркестрации полирепо-экосистемы `@tyaga-gym` (`tyaga-core`, `tyaga-api`, `tyaga-app`, `tyaga-verified-core`, `.github`, `agents`, `docs`).

## Архитектура

```mermaid
flowchart LR
  App["tyaga-app (React 19 PWA + Android)"] -->|"REST / Sync"| API["tyaga-api (Cloudflare Workers + D1)"]
  App -.->|"offline handleApi"| API
  API --> Core["tyaga-core (BiomechanicalVerifier INV-01..15)"]
  API -.->|"optional shadow (waitUntil, off|shadow)"| Shim["tyaga-verified-core / Go HTTP shim (:8788)"]
  Shim -->|"wire-v1 stdin/stdout (rust-v1)"| Worker["tyaga-verified-core / Rust CLI worker"]
```

- **Авторитетный верификатор:** TypeScript `BiomechanicalVerifier` в `tyaga-core`.
- **Sidecar (`tyaga-verified-core`):** опциональная shadow-проверка ограниченной проекции (3 угла, 1 пара антагонистов, 1 мышца). Модульные и differential-тесты **не являются формальным доказательством**.

## Карта репозиториев (1 репо = 1 зона ответственности)

| Репозиторий | Задача | Стек |
| --- | --- | --- |
| `.github` | Профиль организации, reusable GitHub Actions workflows, шаблоны PR/Issues, `CODEOWNERS`, `SECURITY.md` | GitHub Actions YAML |
| `tyaga-core` | Доменная логика, типы, валидаторы, каталог упражнений, схема и SQL-миграции (`@tyaga-app/core`) | TypeScript 5.9, Drizzle ORM |
| `tyaga-api` | Cloudflare Workers API, D1, Durable Objects, Web Push, shadow-адаптер (`@tyaga-app/api-core`) | CF Workers, TypeScript, esbuild |
| `tyaga-app` | Единый React/PWA/Android клиент (Capacitor 8) и Playwright E2E | React 19, Vite 6, Java 21 |
| `tyaga-verified-core` | Dependency-free Rust wire-v1 worker (`rust-v1`) + fail-closed Go HTTP-shim | Rust, Go |
| `tyaga-dev` | Локальный оркестратор (`docker-compose.yml`, `Makefile`, `repos.lock.json`, скрипты) | Docker Compose, Bash, Make |
| `agents` | Единые инструкции для ИИ-агентов (`AGENTS.md`, симлинк в корень workspace) | Markdown |
| `docs` | Реестр исследований (`INDEX.md`), Deep Research промпты/отчёты, спецификации домена | Markdown |

## Быстрый старт
```bash
make doctor           # проверить тулчейн (node 24, cargo/rustc, go, docker)
make bootstrap        # клонировать недостающие репо, npm ci, собрать Rust worker + Go shim
make up               # Docker Compose: api (:8787) + web (:5173), VERIFIER_MODE=off
make up-verifier      # Docker Compose + Rust/Go sidecar (:8788, VERIFIER_MODE=shadow)
make up-node          # Запуск без Docker (только Node 24)
make test             # Прогнать все проверки во всех 4 рабочих репо
make verify-diff      # Собрать Rust worker + Go shim и прогнать 1 024+ differential-кейсов
make smoke-verifier   # Сквозной smoke: tyaga-api VerifierClient -> Go shim -> Rust worker
make publish-dry-run  # План создания и публикации всех 6 репо в GitHub Org
```

`docker-compose.yml` явно передаёт `APP_ENV`, `VERIFIER_MODE` и `VERIFIER_URL` в `wrangler dev` через `--var`.

## Публикация в GitHub Organization (`tyaga-gym`)

1. Организация уже создана: <https://github.com/tyaga-gym>.
2. Убедиться, что во всех 6 локальных репозиториях все изменения закоммичены в `main` (`publish-org.sh --execute` специально останавливается при грязном `git status`).
3. Проверить план публикации:
   ```bash
   ./scripts/publish-org.sh --dry-run
   ```
4. Опубликовать все 6 репозиториев:
   ```bash
   TYAGA_ORG=tyaga-gym VISIBILITY=public ./scripts/publish-org.sh --execute
   ```
5. **Кросс-репо зависимости в CI:** reusable workflows в `tyaga-gym/.github` делают checkout соседних репо (`tyaga-core`, `tyaga-api`, `tyaga-app`), сохраняя схему `file:../`. Для публичных репо отдельный токен не нужен; для приватных задайте org-секрет `ORG_READ_TOKEN` (fine-grained read-only).
6. Настроить branch protection/rulesets, секреты Android-подписи в `tyaga-gym/tyaga-app` (`TYAGA_KEYSTORE_*`, `TYAGA_SIGNING_CERT_SHA256`, `VITE_CLOUD_URL` — см. `tyaga-gym/tyaga-app#1`), секреты Cloudflare в `tyaga-gym/tyaga-api`. Старый монорепозиторий `princeofscale/tyaga` заархивирован (issue `#29` перенесён в `tyaga-gym/tyaga-app#1`).

## Лицензия
Распространяется по **MIT + NO CLAUDE License (`MITNC-1.0`)** — см. [`LICENSE`](LICENSE).
