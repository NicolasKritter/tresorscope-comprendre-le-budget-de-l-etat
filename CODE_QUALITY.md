# CODE_QUALITY.md

Rules for every implement, modify, or refactor task. Goal: production code that is **correct, fast, simple, readable, and reliable**.

## Priorities (in order)
1. Correctness and security
2. Performance
3. Simplicity and readability
4. Maintainability and consistency

Never trade a higher priority for a lower one.

## Before coding
- Read the relevant code, callers, data flow, and conventions first.
- State the success criteria before you edit.
- Don't assume silently. If a wrong guess would change the design, ask.
- When there are several options, pick the simplest one that meets every requirement.

## Write less code
- Smaller code has fewer bugs. Deleting code counts as progress.
- Write the minimum the task needs. No speculative features, options, or layers.
- Add an abstraction only if it removes real duplication or creates a real boundary. Prefer plain functions over interfaces, factories, managers, or wrappers.
- Use language features and existing dependencies before writing custom code. Add a new dependency only with a strong reason.
- Ask: can this be done with fewer lines, concepts, or dependencies at no cost to speed or clarity? If so, do that.

## State, control flow, and data
- Prefer pure functions. Keep I/O and side effects at the edges, not deep in core logic.
- No hidden global or mutable state. Make ownership, mutation, and error propagation explicit.
- Keep control flow linear and obvious. Avoid deep nesting, clever indirection, and scattered flags.
- Treat shared mutable state and concurrency as high-risk. Minimize both.
- Design around the data and how it's actually used, not around class hierarchies. Prefer composition over inheritance.

## Performance
- Think about cost up front: complexity, allocations, copies, cache behavior, and I/O.
- No N+1 queries, redundant calls, or repeated work. Batch where it fits.
- Don't add async, caching, pooling, or parallelism without a measured need.
- Keep hot paths simple and predictable. Profile before optimizing, and fix the real bottleneck.
- Clean-looking code is not automatically fast code. Don't trade real speed for looks.

## Safety and low-level traps
- Validate untrusted input at system boundaries. Don't add defensive code for impossible cases inside them.
- Remove null and lifetime hazards: prefer values and non-null references, and check reuse and aliasing.
- Assert invariants; an assert is never bloat. Check bounds, off-by-one errors, overflow, and format-string mismatches.
- Handle realistic errors explicitly. Never swallow them.
- Follow security best practices. Never trade security for convenience.

## Tooling is part of the loop
- Find the project's lint, type-check, and build commands (README, package scripts, Makefile, CI config) and use them.
- Treat static analysis, the type checker, and the linter as mandatory and keep them strict. Never silence a warning to get the build green; fix the cause or justify the suppression inline.
- Use the strictest settings on new code. Never weaken existing checks.
- Treat generated code, including your own, as a draft. Review it, simplify it, and cut it before you're done.

## Changes are surgical
- Touch only what the task needs. Keep behavior and public APIs unless told otherwise.
- Follow the project's existing conventions. Don't introduce competing patterns.
- Don't reformat, rename, or reorganize unrelated code. Report unrelated debt instead of fixing it.
- Never change code you don't understand. Remove anything your change makes unused.
- Keep diffs small and easy to review and revert.

## Naming and comments
- Use precise names so the code explains itself.
- Comment only on *why*: a constraint, a trick, a non-obvious choice. Never restate *what* the code does.

## Verification
- Don't run tests or test suites unless asked; the developer runs them. Say which checks should be run.
- Separate what you verified from what you assumed. Never claim something works without verifying it.
- Report limitations, unverified behavior, and risks.

## Final check
- [ ] Solves the actual problem, correctly and securely?
- [ ] Simplest reasonable version? Could any code be deleted?
- [ ] No avoidable allocations, queries, I/O, or repeated work?
- [ ] State, side effects, and errors explicit?
- [ ] Edge cases, boundaries, and concurrency handled?
- [ ] Static analysis clean, with nothing suppressed?
- [ ] Diff limited to scope?
- [ ] Verified and assumed clearly separated?

> **Golden rule:** The best code is the simplest code that works correctly and runs fast, and that the next engineer can understand right away.