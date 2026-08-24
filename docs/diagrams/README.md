# Rendered Diagram Exports

These are static PNG renders of a subset of the Mermaid diagrams found throughout `docs/*.md`, generated for embedding in [`../Congo_Unity_Engineering_Documentation.pdf`](../Congo_Unity_Engineering_Documentation.pdf). They contain no production data — every diagram is architecture/process only.

**The source of truth is the Mermaid code inside the corresponding `.md` file**, not these images — GitHub renders Mermaid fenced code blocks natively, so the editable, always-current version of every diagram (including the ~30 not exported here) lives in the docs themselves. Edit the Mermaid source there; regenerate an export here only if you need a static image outside GitHub's renderer (e.g. for the PDF).

| File | Source document |
|---|---|
| `system-architecture.png` | [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §2 |
| `security-architecture.png` | [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §24 |
| `deployment.png` | [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §25 |
| `uml-use-case.png` | [`../UML_DIAGRAMS.md`](../UML_DIAGRAMS.md) §3 |
| `uml-class-domain.png` | [`../UML_DIAGRAMS.md`](../UML_DIAGRAMS.md) §4 |
| `rbac-authorization.png` | [`../UML_DIAGRAMS.md`](../UML_DIAGRAMS.md) §8 |
| `erd.png` | [`../DATABASE.md`](../DATABASE.md) §6 |
| `dfd-level0.png`, `dfd-level1.png` | [`../DATA_FLOW_DIAGRAMS.md`](../DATA_FLOW_DIAGRAMS.md) |
| `state-service-application.png` | [`../STATE_MACHINES.md`](../STATE_MACHINES.md) §3 |
| `sequence-government-application.png` | [`../WORKFLOWS.md`](../WORKFLOWS.md) §10 |
| `offline-synchronization.png` | [`../DATA_FLOW_DIAGRAMS.md`](../DATA_FLOW_DIAGRAMS.md) §2.10 |
| `sdlc.png` | [`../SDLC.md`](../SDLC.md) |
