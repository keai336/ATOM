# Project Views

## Owned Views

- `project.profile`
- `project.collection`

## `project-profile`

```lifeos-view
type: project-profile
```

Shows a single project object:

- object fields
- linked event timeline
- linked transactions
- progress/status context
- source-aware navigation

Only atoms linked to the project are included.

## `project-compass`

```lifeos-view
type: project-compass
```

Shows the project collection:

- status distribution
- progress distribution
- recent activity
- linked bill and event totals

Collection display is driven by project object fields such as `状态`, `进度`, and `预算`.
