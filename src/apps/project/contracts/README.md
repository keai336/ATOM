# Project Contracts

Project contract ownership lives here. Current implementation remains in built-in contract/projection/consumer modules until app-local adapters are migrated.

Current runtime contract:

- `projectConfig@2` owns object-level fields: `status`, `goal`, `budget`, `progress`, `projectTag`, `expectedEffort`, and `expectedCost`.
- Project business tags come from explicit project fields first; identity tags such as `项目` / `project` are ignored when deriving a fallback from `tags` / `标签`.
