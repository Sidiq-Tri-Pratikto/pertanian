# Implementation plan · 073 WhatsApp extensible capabilities (skills, scripts, MCP & KB seam)

**Scope**: [spec.md](spec.md) · [Milestone ADRs](../069-whatsapp-gateway-foundation/research.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Summary

Add the three pluggable capability adapters (`SkillLoaderPort`, `ScriptRunnerPort`, `McpClientPort`) on top of Slice `070`'s `ToolRegistry`, add **1 justified Python dependency** (`mcp` — official Python Model Context Protocol SDK) in `pyproject.toml`, ship three built-in progressive-disclosure Markdown playbooks (`investor-onboarding`, `tkt-readiness-guide`, `pitch-scheduling-guide`), and extend `GET /api/v1/whatsapp/status` with `capabilities` counts and `mcp_servers` health. **Zero database migration** is required (`whatsapp_tool_executions` and `whatsapp_pending_confirmations` from `0036` already support `SKILL`, `SCRIPT`, and `MCP` sources).

## Ports, Error Codes & Startup Validation

### Capability ports

1. **`SkillLoaderPort` (`app/whatsapp/service/skill_service.py`)**:
   - `list_skill_summaries() -> tuple[SkillSummary, ...]` — parses YAML frontmatter (`name`, `description`) from `app/whatsapp/skills/*/SKILL.md` at startup.
   - `read_skill(name: str) -> str` — validates `^[a-z0-9][a-z0-9-]{0,63}$`, resolves strictly inside skills root (no symlinks/traversal), caps at `16 KiB`; exposed as `PUBLIC` `READ_ONLY` tool `read_skill`.
2. **`ScriptRunnerPort` (`app/whatsapp/service/script_service.py`)**:
   - `list_approved_scripts() -> tuple[ScriptSpec, ...]` — declarative allowlist in `app/whatsapp/scripts/registry.py`.
   - `run_script(script_id, arguments) -> ScriptResult` — validates allowlist + Pydantic schema, executes `asyncio.create_subprocess_exec(sys.executable, str(script_path), "--json-input", payload, shell=False, env=SCRUBBED_ENV)` (zero secrets passed), `10 s` timeout, `8 KiB` output cap; exposed as `run_approved_script`.
   - Single resolver: `resolve_script_error(raw_error)`.
3. **`McpClientPort` (`app/whatsapp/service/mcp_service.py`)**:
   - Uses official Python `mcp` SDK (`ClientSession`, `streamablehttp_client`, opt-in `stdio_client`).
   - `list_allowed_tools()` filters strictly against `server.allowed_tools`, namespaces `mcp__{server_id}__{tool_name}`, defaults `side_effect="MUTATING"` unless explicitly listed in `server.read_only_tools`.
   - `call_tool(server_id, tool_name, arguments, timeout_seconds)` enforces timeout and `8 KiB` truncation.
   - Single resolver: `resolve_mcp_error(raw_error)`.

### New internal error codes (`app/core/errors/codes.py` → `public.py`)

| Internal Code | Public Code | HTTP | Retryable | Trigger |
|---|---|---|---|---|
| `APP-MCP-UNAVAILABLE` | `TOOL_PROVIDER_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=5, max_attempts=1`) | External MCP server timeout or transport error |
| `APP-SCRIPT-DENIED` | `FORBIDDEN` | 403 | No | Unregistered script ID or invalid parameter schema |
| `APP-SCRIPT-FAILED` | `TOOL_EXECUTION_FAILED` | 502 | No | Approved script non-zero exit or timeout |

### Startup validation (`app/capabilities/service/configuration.py`)

- `MCP_SERVERS_JSON` (read strictly from env, never published in capability manifest) is validated at startup: every server must declare an explicit `allowed_tools` list, finite timeout, and transport (`streamable_http` or `stdio`, with `stdio` refused outside explicitly permitted environments unless pinned to an allowlisted executable).

## Target file additions

```text
applications/generic/temuriset/applications/temuriset-api/
├── pyproject.toml & uv.lock                 # Add justified `mcp` dependency
├── app/core/errors/{codes.py,public.py}     # Add APP-MCP-UNAVAILABLE, APP-SCRIPT-DENIED, APP-SCRIPT-FAILED
├── app/capabilities/service/configuration.py
├── app/whatsapp/
│   ├── service/
│   │   ├── skill_service.py                 # SkillLoaderPort + safe SKILL.md reader
│   │   ├── script_service.py                # ScriptRunnerPort + scrubbed subprocess + resolver
│   │   ├── mcp_service.py                   # McpClientPort (official mcp SDK) + resolver
│   │   └── operator_service.py              # Add capabilities counts & mcp_servers health to GET /status
│   ├── scripts/registry.py                  # Declarative allowlist of approved utility scripts
│   └── skills/
│       ├── investor-onboarding/SKILL.md
│       ├── tkt-readiness-guide/SKILL.md
│       └── pitch-scheduling-guide/SKILL.md
└── tests/
    ├── unit/whatsapp/test_scripts_skills_mcp.py
    └── integration/whatsapp/test_mcp_and_scripts_loopback.py
```

## Delivery sequence

1. Add `mcp` to `pyproject.toml` (`uv lock`), add 3 error codes, and add `MCP_SERVERS_JSON` startup validation.
2. Implement `SkillLoaderPort` and the 3 built-in `SKILL.md` playbooks; wire `read_skill` into `ToolRegistry`.
3. Implement `ScriptRunnerPort`, `scripts/registry.py`, and `resolve_script_error()`; wire `run_approved_script`.
4. Implement `McpClientPort` and `resolve_mcp_error()`; register allowlisted `mcp__*` tools into `ToolRegistry`.
5. Extend `GET /api/v1/whatsapp/status` with `capabilities` and `mcp_servers`, regenerate `contracts/openapi.json`, and run tests + Trivy check.

## Verification & evidence

- Unit tests: skill traversal rejection & `16 KiB` cap; script allowlist refusal, env secret scrubbing (verify `DATABASE_URL` / `LLM_API_KEY` absent in subprocess), timeout & `8 KiB` cap; MCP allowlist filtering, `MUTATING` default confirmation gate, timeout, and sanitized failure diagnostics.
- Integration test: local synthetic MCP server exercising discovery, `READ_ONLY` execution, `MUTATING` confirmation gate, and sanitized operator `/status` reporting.
- Standard gates: `make check`, `make openapi && git diff --exit-code ../../contracts/openapi.json`, `check_traceability.py`, Trivy HIGH/CRITICAL scan on updated Python image.
