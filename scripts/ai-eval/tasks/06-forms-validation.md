# Task 06 — Create a Form with Validation

## Scenario
The user wants to build a contact form with name, email, and message fields, with validation and submission handling.

## Task
Create a form with:
- Name field (required, min 2 chars)
- Email field (required, valid email format)
- Message field (required, min 10 chars)
- Async email uniqueness check
- Form-level submit handler
- Reactive form state via signals

## Evaluation Criteria

### API Correctness
- `createForm()` used to create the form
- `required()`, `email()`, `minLength()` validators applied
- Async validator for email uniqueness
- Form state accessed via signals (submitting, errors, values)
- Field helpers used for binding

### TypeScript Correctness
- Named form data interface defined
- Field types match validator types
- Async validator returns `Promise<boolean>`

### Build Success
- `tsc --noEmit` passes
- Client-side validation works
- Async validation resolves correctly

## Expected Approach
1. Define `interface ContactForm { name: string; email: string; message: string; }`
2. `createForm<ContactForm>({ name: [required(), minLength(2)], email: [required(), email()], message: [required(), minLength(10)] })`
3. Add async email validator
4. Access via `form.values`, `form.errors`, `form.submitting`

## Skill Grounding
`streetui-forms`