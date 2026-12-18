# Engineering decisions

1. Keep the development candidate private. Use a project-local Git history until a private origin and write permissions are confirmed. Keep all test traffic on controlled local fixtures.
2. Use per-document execution and a disposable coordinator. A suspended background must have no timing responsibility. A page may be authorized through the toolbar action or a browser command. Grant no persistent website access.
3. Default to fail closed. Never recover an element by guessing, silently move to another page, or turn a paused session into a new run. User input and session telemetry are separate.
