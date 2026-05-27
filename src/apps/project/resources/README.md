# Project Resources

## Owned Resources

- `projectSummary@12`
- `projectTimeline`

## `projectSummary@12`

Per-project object summary:

- status
- progress
- linked event count
- linked bill count
- total focus time
- total amount
- recent activity
- project business tag
- expected effort
- expected cost

The persisted payload uses `projection-payload@2`: shared activity fields are under `common`, project-owned fields are under `app.project`, and a migration-period `legacy` mirror keeps existing readers compatible.

## `projectTimeline`

Ordered list of atoms linked to the project object. Bills must include the project link in addition to any wallet link.
