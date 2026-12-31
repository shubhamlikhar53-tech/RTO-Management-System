# GitHub Preparation Report

## Completed cleanup

- Removed the bundled `.venv/` Python environment. It contained machine-specific installed packages and executables.
- Removed the local `.env` file.
- Removed the local SQLite database from `data/`; it must not be published because it can contain account/session or applicant records.
- Removed generated `dist/` output; it can be rebuilt from source.
- Added ignore rules for dependencies, secrets, databases, backups, caches and build output.
- Updated the README with setup, run, test and educational-use instructions.
- Updated the `start` script to launch the TypeScript server through the declared `tsx` dependency.

## Checks performed in this environment

- Python source compilation (`compileall`): passed.
- Dependency installation: not completed; `npm ci` exceeded the available execution window.
- Frontend TypeScript check and production build: not run successfully in this environment.
- Backend API test suite: not run; the environment is missing `pwdlib`, a required backend dependency.

## Release status

**Clean source snapshot, not yet runtime-certified.** Before describing the project as fully working, install dependencies on the target Windows machine and run `npm run lint`, `npm run build` and `python -m pytest -v tests/test_api.py`. Then launch the app and manually verify the key workflows.
