# Changelog

## 0.2.0

- Load Web Scraper choices and ordering from the backend SDK catalog.
- Support newly configured text operations and schema-defined fields without a fixed ID list.
- Refresh availability before execution; protect concurrent metadata updates and control-field names.
- Preserve the existing production catalog only for the documented pre-rollout SDK 404 case.

## 0.1.0

- Add Run Search, Start Data Task, Get Task Status, and Get Task Results.
- Add independent production endpoint configuration and schema provenance.
- Preserve Unicode collected data with English application messages.
- Add bounded preview and deferred JSON file retrieval.
- Keep task submission separate from long-running execution.
- Identify upstream plan expiration and API-key quota exhaustion with dedicated English errors.
