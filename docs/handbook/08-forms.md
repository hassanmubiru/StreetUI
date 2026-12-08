---
id: forms
subsystem: forms
imports: [streetui]
public-apis: [createForm, required, email, minLength]
prerequisites: [05-reactivity.md]
example: forms.md
testing: [packages/forms, examples/streetui-dashboard]
common-mistakes: [validating only on submit, failing to expose field errors accessibly]
related: [06-data.md, 12-accessibility.md]
---

# 8. Forms

Create a typed form with `createForm`, define field validators, and present field values, validation state, and submission state in the semantic UI. Built-in validators include `required`, `email`, and `minLength`; the package also supports asynchronous validation and form submission lifecycle state.

The [Forms guide](../forms.md) covers field APIs, validation, and native controls including `textarea`, `select`, `choice`, `radio`, and `label`. Verify accessible names and error announcements as described in [Accessibility](12-accessibility.md).

The production dashboard includes tested form flows. Avoid treating client validation as a replacement for server-side validation.
