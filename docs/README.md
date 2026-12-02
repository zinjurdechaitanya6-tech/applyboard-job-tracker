# Applyboard Technical Documentation

This folder is the single source of truth for Applyboard's technical architecture, module behavior, data flow, data schemas, keyword-extraction logic, and ongoing execution/validation logs.

## Contents

| Document | Purpose |
| :--- | :--- |
| [architecture.md](./architecture.md) | High-level system architecture, runtime layers, and persistence model |
| [data-flow.md](./data-flow.md) | End-to-end request, state, and UI data flows |
| [modules.md](./modules.md) | File-by-file module reference and REST API catalog |
| [data-and-nlp.md](./data-and-nlp.md) | JSON data schemas, file storage format, and Resume Tailor keyword-extraction logic |
| [execution-log.md](./execution-log.md) | Chronological log of implementation steps, changes, and validation checks |

## Maintenance Policy

* Every implementation step or architectural change will be recorded in [execution-log.md](./execution-log.md) alongside its validation criteria.
* Module, API, and data-flow docs in this folder will be kept in sync with the codebase as changes are executed.
