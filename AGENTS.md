# TrainingOS backend

Use the current Canon guides and the architecture in `README.md`.
Keep documentation in English. Product terminology follows `SPECIFICATION.txt`.
Keep project documentation in the root README instead of a separate docs directory.
Use `User`/`user_id` for accounts and `TrainingSession`/`training_session` for workouts.
Statistics cover volume, adherence and personal records. Plan comparison is outside the current scope.

- Own business code by `backend/src/backend/features/<feature>/<layer>`.
- Domain is framework-free; application depends on nominal domain ports, never adapters.
- Put HTTP schemas/mappers in presentation and SQL/Google adapters in infrastructure.
- Keep SQLModel tables in the owning feature's `infrastructure/orm.py` and register them with Canon `Tables` in `feature.py`.
- Keep feature assembly in `feature.py`, and package facades free of composition side effects.
- Use Canon `Feature`, `Composition`, `fastapi_canon.APIRouter` and Problem Details contracts.
- Inject dependencies with Dishka. The function request scope owns commit/rollback.
- Every owned query includes `user_id`. Keep owner row locks for aggregate mutations.
- Never mutate recorded training-session snapshots when editing a plan or exercise catalog.
- Mirror test subjects under `backend/tests/<production path>`; see the README's test concept.
- Verify persistence from another request/session after the producing scope closes.
- Use PostgreSQL for locking/concurrency claims. SQLite does not establish these guarantees.
- Never edit `.smelt/`. Deviations belong in `smelt.yml` or `pyproject.toml`.
- After an edit, run `uv run --locked smelt check --changed`.
- Run `uv run --locked --package backend python scripts/check.py all` before finishing.
- Deployments and remote pushes require a user request. Local incremental commits are welcome.
