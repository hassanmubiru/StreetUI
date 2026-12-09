# Task 05 — Set Up Routing

## Scenario
The user wants to add routing to a StreetUI app with a home page, an about page, and navigation between them.

## Task
Create a router with:
- Route `/` → home page component
- Route `/about` → about page component
- Navigation links that call `navigate()` on click
- Active route highlighted using `isActive()`

## Evaluation Criteria

### API Correctness
- `createRouter()` used with route definitions
- `mountRouter()` called with router and outlet element
- `navigate()` used for programmatic navigation
- `isActive()` used for active state
- `routerOutlet()` used in the mount target
- History source configured (hash or browser)

### TypeScript Correctness
- Route params typed if used
- Navigate options typed

### Build Success
- `tsc --noEmit` passes
- Navigation works without full page reload
- Active route correctly detected

## Expected Approach
1. `const router = createRouter([{ path: '/', component: homePage }, { path: '/about', component: aboutPage }])`
2. `mountRouter(router, document.getElementById('router-outlet')!)`
3. `button('About', { on: { click: () => navigate('/about') } })`
4. `const active = isActive('/about')`

## Skill Grounding
`streetui-routing`