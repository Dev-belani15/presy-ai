# Contributing to PRESY AI

## Local development

Use Python 3.12 and Node.js. Follow the README for local Ollama setup and install backend and frontend dependencies.

Read the project [README](README.md) for platform-specific instructions and current limitations.

## Validate a change

`python -m compileall -q localchat/backend`; from `localchat/frontend`: `npm ci` and `npm run build`.

Use synthetic PDFs and images, check retrieval/citations and conversation isolation, and test against an explicitly selected local model when available.

Run the relevant checks before submitting a change. Do not claim an untested platform, deployment or integration is verified.

## Change guidelines

- Keep changes focused and explain the user-facing behavior.
- Preserve existing functionality, accessibility and supported platforms.
- Include relevant tests or manual verification steps.
- Update the README when setup, interfaces, or configuration changes.
- Submit small, descriptive commits. Review the diff for unrelated generated files and confidential information.

## Privacy and security

Never publish conversations, documents, image uploads, SQLite memory, vector stores, API credentials or local model data that contains personal information.

Use synthetic test fixtures and never test against a production account or data store without explicit authorization. See [SECURITY.md](SECURITY.md) for how to report security issues.

## Licensing

Review any license and asset credits included with the repository before contributing or redistributing work. If a license has not been supplied, seek the maintainer's permission instead of assuming an open-source license.
