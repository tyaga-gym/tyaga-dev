# `tyaga-dev`

Meta-репозиторий оркестрации локальной экосистемы `@tyaga-app` (`tyaga-core`, `tyaga-api`, `tyaga-app`, `tyaga-verified-core`, `.github`).

## Быстрый старт
```bash
make doctor           # проверить тулчейн
make up               # Docker Compose: api (:8787) + web (:5173)
make up-rattle        # Docker Compose + Rattle/Go sidecar (:8788, VERIFIER_MODE=shadow)
make up-node          # Запуск без Docker (только Node 24)
make test             # Прогнать все проверки во всех 4 рабочих репо
make verify-diff      # 1 000+ differential-тестов Go shim vs TS oracle
make publish-dry-run  # План создания и публикации всех 6 репо в GitHub Org
```

## Публикация в GitHub Organization
Имя `tyaga` на GitHub уже занято чужим аккаунтом. Сначала создайте организацию (например, `tyaga-app`) на <https://github.com/account/organizations/new>, затем выполните:
```bash
TYAGA_ORG=tyaga-app VISIBILITY=private ./scripts/publish-org.sh --execute
```
