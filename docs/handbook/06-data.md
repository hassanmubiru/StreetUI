---
id: data
subsystem: async-state
imports: [streetui]
public-apis: [resource, mutation, createClient]
prerequisites: [05-reactivity.md]
example: data.md
testing: [examples/streetui-dashboard]
common-mistakes: [treating an aborted request as a server-side rollback, omitting loading and error states]
related: [05-reactivity.md, 07-routing.md, 08-forms.md]
---

# 6. Async data

Use `resource()` for asynchronous reads with explicit loading, error, and data state. Use `mutation()` for writes, and `createClient()` for typed HTTP integration where appropriate. Bind these states into the UI through the same signal system used elsewhere.

The [Data guide](../data.md) covers resource lifecycle, retries, and abort behavior. The [HTTP integration guide](../toolchain/http-integration.md) documents request clients, read retry behavior, server-only credentials, and multipart upload.

Important: cancelling a client operation does not guarantee that a remote server rolled back a request. The documented mutation contract is last-run-wins with a fresh abort signal for each run.
