# Person Views

## Owned Views

- `person.profile`
- `person.collection`

## `person-profile`

```lifeos-view
type: person-profile
```

Shows the current person object:

- identity and page fields
- birthday countdown
- linked event timeline
- linked transaction list
- source-aware navigation

Only atoms explicitly linked to the person are included.

## `person-compass`

```lifeos-view
type: person-compass
```

Shows the person collection:

- interaction counts
- focus time
- emotion totals
- recent activity
- birthday fields

Collection filters use page fields and derived facets, not the identity tag `人物`.
