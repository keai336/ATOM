# Events resources

Events views are query-backed.

- `activity.all()`: all activity atoms for heatmap.
- `activity.events()`: event-only stream.
- `activity.diary(path)`: atoms on one diary day, including event atoms and non-transfer bill atoms.
- `livingCost.items()`: used by diary-profile to show day-level living-cost pressure.
