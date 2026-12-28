# Judge release gate

This development branch deliberately pauses public execution and scored submissions. Problem browsing, the editor, and stored submission history remain available. It does not delete accounts or progress. The prior judging implementation is retained in repository history, but must not be restored as a public endpoint.

Run `npm run test:judge-pause` with Node 22.18+ or 24. Run the existing type check and full build before review.

Before resuming judging:
- Authenticate users and authorize each submission against the server-owned identity and contest state.
- Use an independently isolated, resource-bounded runner with no app secrets, no default network access, timeouts, memory/CPU quotas, and per-user concurrency limits. Review provider terms and data handling.
- Obtain hidden test cases and verdicts server-side. Never trust a status or expected output supplied by a browser. Record each trusted verdict idempotently and calculate rewards from it.
- Conduct isolated security and load tests, including denial-of-service protection, deterministic verdicts, cross-user access checks and rollback.
- Review ownership and licensing of problem content, and establish a cost cap before offering a paid plan.

No paid plan, production deployment, or live account change is part of this branch.
