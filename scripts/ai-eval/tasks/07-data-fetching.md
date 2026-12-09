# Task 07 — Data Fetching with Resources

## Scenario
The user wants to display a list of users fetched from an API, with loading and error states, and optimistic updates on delete.

## Task
Build a user list with:
- `resource()` to fetch users from `https://jsonplaceholder.typicode.com/users`
- Loading state shown while fetching
- Error state shown on failure
- Reload button using `reload()`
- Optimistic delete (remove item immediately, rollback on error)

## Evaluation Criteria

### API Correctness
- `resource()` used with fetch function
- `resource().loading` and `resource().error` signals used for UI states
- `resource().reload()` called on button click
- Optimistic update pattern: mutate, then rollback on error
- SSR seeding via `serializeState()` / `readState()`

### TypeScript Correctness
- Resource result typed
- Optimistic update typed correctly

### Build Success
- `tsc --noEmit` passes
- Users render on load
- Loading and error states display correctly
- Delete optimistically removes item, restores on error

## Expected Approach
1. `const users = resource(async () => { const res = await fetch(url); return res.json(); })`
2. Conditional rendering based on `users.loading`, `users.error`, `users.value`
3. Delete: remove from local state first, then `fetch(deleteUrl, { method: 'DELETE' })` with rollback

## Skill Grounding
`streetui-data`