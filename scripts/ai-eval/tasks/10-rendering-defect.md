# Task 10 — Diagnose a Rendering Defect

## Scenario
A StreetUI app shows a component but clicking it does nothing. The user suspects a reactivity or lifecycle issue.

## Task
Debug and fix a non-interactive StreetUI component:
- Use `inspectCompilation()` from `streetui/diagnostics` to check for compilation errors
- Use `formatInspection()` to get readable diagnostics output
- Identify the root cause (e.g., signal not updating DOM, event handler not attached)
- Apply the correct fix

## Evaluation Criteria

### API Correctness
- `inspectCompilation()` used to inspect compiled output
- `formatInspection()` used to format diagnostics
- Correct API identified as the fix (signal binding, event handler, lifecycle)

### TypeScript Correctness
- Diagnostics imports from `streetui/diagnostics`
- Inspection results handled correctly

### Build Success
- `tsc --noEmit` passes
- Fixed component is interactive after diagnostics + fix

## Expected Approach
1. Import `inspectCompilation` and `formatInspection` from `streetui/diagnostics`
2. Run `inspectCompilation(compiled)` to get diagnostics
3. `console.log(formatInspection(diagnostics))` to see readable output
4. Identify: missing signal binding in text? Event handler not in `on` object?
5. Fix and verify with dev server

## Skill Grounding
`streetui-reactivity`, `streetui-components`