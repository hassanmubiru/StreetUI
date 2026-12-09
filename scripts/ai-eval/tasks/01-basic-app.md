# Task 01 — Create a Basic StreetUI App

## Scenario
The user wants to create a new StreetUI application and see it running in the browser.

## Task
Create a minimal StreetUI app called `my-first-app` with:
- A home page containing a heading "Welcome to StreetUI" and a paragraph "Let's build something great."
- A mount point in `main.ts` using `BrowserDOMAdapter`
- SSR entry in `server.ts` using `renderToString`

## Evaluation Criteria

### API Correctness
- Imports use `streetui` barrel (not `@streetui/*` internal packages)
- `streetui.app()` used with name and page
- `compile(app)` called and exported
- `createRenderer({ domAdapter: new BrowserDOMAdapter() }).mount()` in main.ts
- `renderToString(compiled)` in server.ts
- No JSX syntax used

### TypeScript Correctness
- All imports resolve to actual StreetUI exports
- `compile()` result used correctly in mount and renderToString

### Build Success
- `tsc --noEmit` passes on the app
- App produces valid HTML output from server entry

## Expected Approach
1. Create project with `npm create streetui@latest my-first-app`
2. Edit `src/app.ts` with `streetui.app({ name: 'my-first-app' })` and a home page
3. Export compiled result
4. Edit `src/main.ts` to mount with `BrowserDOMAdapter`
5. Edit `src/server.ts` to render with `renderToString`
6. Verify with `npm run build`

## Skill Grounding
`streetui-getting-started`, `streetui-components`