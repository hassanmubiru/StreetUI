# Task 09 — Test a StreetUI Component

## Scenario
The user wants to write tests for a StreetUI component using the testing utilities.

## Task
Write tests for a counter component:
- Render the component with `render()`
- Assert the initial count is 0
- Click the increment button
- Assert the count is now 1
- Test async data loading with `waitFor()`
- Use `renderServerThenHydrate()` for SSR+hydration tests

## Evaluation Criteria

### API Correctness
- `render()` used from `streetui/testing`
- `findByRole()` used to query elements
- `waitFor()` used for async assertions
- `flushUpdates()` used to flush reactive updates in tests
- `renderServerThenHydrate()` used for SSR-aware tests

### TypeScript Correctness
- Test file typed with testing imports
- `findByRole` typed correctly (returns `HTMLElement`)
- Async test callbacks typed

### Build Success
- `tsc --noEmit` passes
- Tests run with `vitest` and pass

## Expected Approach
1. `const { getByRole, getByText } = render(counterComponent)`
2. `expect(getByText('0')).toBeTruthy()`
3. `userEvent.click(getByRole('button', { name: /increment/i }))`
4. `await waitFor(() => expect(getByText('1')).toBeTruthy())`
5. `flushUpdates()` to flush pending reactive updates

## Skill Grounding
`streetui-testing`