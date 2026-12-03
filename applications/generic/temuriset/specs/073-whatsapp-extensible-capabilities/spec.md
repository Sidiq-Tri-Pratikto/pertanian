# 073 · WhatsApp extensible capabilities (skills, scripts, MCP & KB seam)

**Status**: Draft
**Depends on**: 070
**Covers**: None (post-PRD WhatsApp AI assistant milestone, slice 5 of 5: `069`–`073`, parallelizable with `071`–`072`)
**Size**: S
**Flips**: none (extends `ToolRegistry` and operator `/status` capability/MCP health reporting)

## Overview

Extend the WhatsApp agent's unified capability registry ([070](../070-whatsapp-agent-guardrails/spec.md)) with three pluggable capability sources—progressive-disclosure instructional skills, explicitly allowlisted automation scripts, and external Model Context Protocol (MCP) servers—while preserving a clean extension seam for a future Knowledge Base / RAG capability (intentionally deferred to a subsequent spec).

## User scenarios & acceptance

### 1. On-demand instructional skills (progressive disclosure)

1. **Given** approved instructional playbooks exist in the skill catalog (e.g., onboarding guidance, TKT rubric explanation, pitching scheduling rules), **When** a turn runs, **Then** only compact skill names and one-line descriptions are included in the model prompt, and the full playbook is loaded on demand when relevant—keeping prompt token usage low.
2. **Given** a request attempts path traversal or asks for an unknown skill name, **When** evaluated, **Then** it is rejected cleanly without touching files outside the skill catalog.

### 2. Explicitly allowlisted automation scripts

1. **Given** an approved automation script is registered with typed input validation, timeout, and output cap, **When** invoked with valid inputs by an authorized tier, **Then** it runs in an isolated non-blocking subprocess with zero database/API secrets in its environment and returns bounded output (`≤ 8 KiB`).
2. **Given** a call references an unregistered script identifier or invalid arguments, **When** evaluated, **Then** it is refused (`403`/`422`) and audited; arbitrary shell commands are never executed.

### 3. External capability providers (MCP servers) and future KB seam

1. **Given** an external MCP server is configured with an explicit tool allowlist and timeout, **When** tools are discovered and invoked, **Then** only allowlisted tools are exposed under a server namespace (`mcp__<server>__<tool>`), unknown external tools default to requiring explicit user confirmation (`MUTATING`) unless explicitly allowlisted `READ_ONLY`, and outputs are truncated safely (`≤ 8 KiB`).
2. **Given** an external MCP server times out or becomes unreachable, **When** called, **Then** the failure is normalized into a sanitized diagnostic record and calm two-clause reply without leaking bearer tokens or crashing the turn.
3. **Given** an authorized operator checks `GET /api/v1/whatsapp/status`, **When** queried, **Then** it reports registered `capabilities` counts (`domain_tools`, `approved_scripts`, `skills`, `mcp_tools`) and per-server `mcp_servers` health (`id`, `transport`, `healthy`, `allowed_tool_count`) with zero exposed credentials.
4. **Given** a future Knowledge Base specification is later implemented, **When** a Knowledge Base search tool or external KB MCP server is registered, **Then** it plugs into `ToolRegistry` with zero changes to the gateway boundary (`069`), guardrails (`070`), or onboarding/concierge flows (`071`–`072`).

## Functional requirements

- **EC-01 (Progressive-disclosure skills)**: Parse YAML frontmatter (`name`, `description`) at startup, inject only the compact index into system prompts, and expose `read_skill(name)` with strict slug validation (`^[a-z0-9][a-z0-9-]{0,63}$`), symlink/traversal rejection, and `16 KiB` cap.
- **EC-02 (Safe allowlisted scripts)**: Execute only declaratively allowlisted Python scripts via `shell=False` async subprocesses with Pydantic argument validation, scrubbed environment (zero secrets), `10 s` default timeout, `8 KiB` stdout cap, and single-point error normalization.
- **EC-03 (External MCP client)**: Connect to configured MCP servers (`Streamable HTTP` default; `stdio` opt-in only for pinned allowlisted executables), enforce per-server `allowed_tools` and `read_only_tools` (defaulting all other tools to `MUTATING`), enforce timeouts and `8 KiB` result caps, and normalize failures via one resolver.
- **EC-04 (Future Knowledge Base seam)**: Keep `ToolRegistry` source-agnostic so Knowledge Base retrieval attaches later as a domain tool or MCP server without redesigning earlier slices.

## Out of scope

- Knowledge Base document ingestion, chunking, embeddings, and hybrid KB retrieval (explicitly deferred to a follow-up spec `074+`).

## Success criteria

- 100% of unregistered scripts, path-traversal skill names, and non-allowlisted MCP tools are denied and recorded in `whatsapp_tool_executions`.
- 100% of external MCP tools not explicitly marked `READ_ONLY` pause behind Slice `070`'s explicit confirmation gate.
- 0 leaked environment secrets (database URL, LLM keys, webhook/Fernet keys, MCP bearer tokens) in child script processes or MCP failure diagnostics.
- Full test coverage passes offline using a local synthetic MCP server double.

[Implementation plan](plan.md)
