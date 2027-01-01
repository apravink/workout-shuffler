# Workspace Directives

<!-- Workaround: temporary rule until Google rolls out a fix for Antigravity (agy) model routing issues. -->
## `CreateConversation` Model Selection

- Never pass `"model": "pro"` in `CreateConversation`.
- Always pass an explicit standalone model ID as the `model` field value instead.
