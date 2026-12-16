---
name: angular-feature-design
description: Structure and refactor Angular 21+ applications using feature-driven vertical slices, deep modules, clean seams, and zero barrel files. Use when scaffolding features, organizing folders, or refactoring Angular codebases.
---

# Angular 21+ Feature & Codebase Design

Organize Angular 21+ applications around cohesive **features** (vertical slices) rather than technical file types. Build **deep modules** with clean **seams** so both humans and AI agents can navigate, modify, and test code without cross-file ripple effects.

## 1. Folder Architecture

```text
src/app/
├── core/                  # Pure technical infrastructure & app shell (NO domain logic)
│   ├── layout/            # Global shell components (top-bar, nav)
│   └── storage/           # Persistence adapters (IndexedDB, localStorage), HTTP interceptors
├── shared/                # Code used by 2+ features (STRICTLY split into domain vs. UI)
│   ├── domain/            # Canonical models (ubiquitous language), shared Signal stores, cross-feature math
│   └── ui/                # Dumb UI primitives & visual math (charts, formatters, shared panels)
└── features/              # Isolated vertical slices (one folder per user-facing capability)
    └── <feature-name>/
        ├── <feature>.page.ts       # Smart routed container (public entry seam)
        ├── <feature>.page.spec.ts  # Vitest test testing behavior through the page seam
        ├── <feature>.store.ts      # Feature-specific Signal / httpResource() state
        ├── ui/                     # Dumb child components used ONLY by this feature
        └── logic/                  # Pure TypeScript domain rules & parsers (zero @angular/* imports)
```

*Keep simple features flat:* Only create `ui/` and `logic/` subfolders inside a feature once it has multiple sub-components or distinct business rules.

## 2. Architectural Rules

### Seams & Imports (No Barrel Files)
* **Never create `index.ts` barrel files.** They break tree-shaking, slow incremental builds, and cause circular dependencies.
* **Direct Lazy-Loaded Seams:** In `app.routes.ts`, lazy-load `*.page.ts` directly via `loadComponent`.
* **Strict One-Way Dependency Flow:**
  * `features/*` → may import from `shared/*` and `core/*`.
  * `features/<A>` → **NEVER** imports from `features/<B>`. Promote shared concepts to `shared/domain/` or `shared/ui/`.
  * `shared/*` and `core/*` → **NEVER** import from `features/*`.
  * `core/*` → **NEVER** contains business rules or domain terminology.

### Deep Modules & Angular 21+ Standards
* **Zoneless & Signal-First:** Do not rely on `zone.js`. Manage all state with `signal()`, `computed()`, `linkedSignal()`, `resource()`, or `httpResource()`.
* **Standalone by Default:** Omit `standalone: true` on components, directives, and pipes. Use `inject()` instead of constructor injection.
* **Smart Pages vs. Dumb `ui/`:**
  * Only `*.page.ts` (and top-level feature containers) may inject stores or services.
  * Components in `ui/` must rely strictly on `input()` and `output()` signals with zero injected domain services.
* **Framework-Free `logic/`:** Keep files inside `logic/` and `shared/domain/` as pure TypeScript functions with zero `@angular/*` imports so Vitest can execute them instantaneously without `TestBed`.

### Ubiquitous Language & Anti-Corruption Layers
* Maintain a single canonical vocabulary in `shared/domain/models/` (and `GLOSSARY.md` if present).
* Isolate external schemas (e.g., raw CSV headers, third-party API payloads, legacy terms) inside a feature's `logic/` parser as an **Anti-Corruption Layer**, mapping them immediately into canonical domain models at the boundary.

## 3. Refactoring & Creation Workflow

1. **Identify the Feature:** Name the folder after the user-facing capability (e.g., `explorer`, `challenges`, `cockpit`, `sources-import`), not the UI layout.
2. **Co-locate Single-Use Code:** If a service, modal, or parser is only used by one feature, move it inside that feature—never leave it in `core/` or `shared/`.
3. **Extract Pure Logic:** Move calculations, transformations, and validations out of components into pure TypeScript functions under `logic/`.
4. **Verify at the Seam:** Write Vitest tests against pure `logic/` functions directly, and test `*.page.ts` components by swapping only external adapters (HTTP/storage), never mocking internal child `ui/` components.

