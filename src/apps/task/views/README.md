# Task Views

## Owned Views

- `task.profile`
- `task.collection`

## `task-profile`

```lifeos-view
type: task-profile
```

Shows a single task object:

- object fields
- linked event timeline
- linked transactions
- status/due-date context
- source-aware navigation

Only atoms linked to the task object are included.

## `task-compass`

```lifeos-view
type: task-compass
```

Shows the task collection:

- status distribution
- priority/due-date context
- recent activity
- linked work and bill totals

Collection display is driven by task object fields such as `状态`, `优先级`, `截止`, and `进度`.
