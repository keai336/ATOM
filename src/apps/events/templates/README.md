# Events Templates

## Owned View Templates

These templates are used to insert event-related visualization panels:

*   **`activity.diary-profile.view`**: inserts the diary profile visualization panel.
    ```atom-view
    type: diary-profile
    ```
*   **`activity.event-stream.view`**: inserts the global event stream view.
    ```atom-view
    type: event-stream
    ```
*   **`calendar-heatmap.calendar-heatmap.view`**: inserts an activity heatmap with kind, measure, and tag filters.
    ```atom-view
    type: calendar-heatmap
    ```
*   **`emotion-chart.emotion-chart.view`**: inserts an emotion trend chart with a specified day window.
    ```atom-view
    type: emotion-chart
    ```

## Event Writing Convention

Always aggregate focus time and mood into a **single numerical sub-item** under the event description:
*   Both focus and mood: `  - 30, 5` (e.g. 30 minutes, mood 5).
*   Only focus: `  - 30`.
*   Only mood: `  - 0, 5` (use 0 as a placeholder for focus).

Writing focus and mood into two separate lines will cause the second line to be discarded by the parser. Single-line event entries without a proper indentation prefix are also invalid.
