# pstack in Antigravity

pstack skills use Cursor names. In Antigravity, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means `~/.gemini/config/plugins/pstack`. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent` (`TypeName`, `Role`, `Prompt`, optional `Model`, optional `Workspace`). Communicate follow-ups to a running subagent with `send_message`. |
| `AskQuestion` | `ask_question` for multiple-choice questions; ask trivial yes/no questions in plain text. |
| Open a todolist | Keep a checklist in an artifact (`task.md` in `<appDataDir>/brain/<conversation-id>/`) or inline in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` on `~/.gemini/config/plugins/pstack/skills/<name>/SKILL.md` (or `~/.gemini/config/plugins/<plugin>/skills/<name>/SKILL.md` for `cursor-team-kit`, `dyl-stack`, `thermos`, etc.) and follow it. |
| `Read`, `Write`, `Edit`, `Bash` | `read_file`, `write_file`, `edit_file`, `run_command`. |

## Subagent fields (`invoke_subagent`)

| Cursor | Antigravity |
| --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"` |
| `poteto-agent`, `comment-sicko` | `TypeName: "poteto-agent"`, `TypeName: "comment-sicko"` |
| `readonly: true` | `TypeName: "research"` (read-only sandbox with no network). When shell commands or network are required for read-only verification, use `TypeName: "self"` and instruct "do not edit files" in `Prompt`, then check `git status` afterward. |
| `readonly: false` | `TypeName: "self"` (or `"poteto-agent"` inside `poteto-mode` playbooks; keeps MCP tools). |
| `environment: "cloud"` | `Workspace: "share"` (isolated workspace sharing repository storage, like a git worktree) or `Workspace: "branch"`. Name the branch or commit to check out in `Prompt`. |
| `environment: "local"` | `Workspace: "inherit"` (default). |
| `cloud_base_branch: <b>` | Instruct the subagent in `Prompt` to check out `<b>` first (with `Workspace: "share"`). |
| `run_in_background: true` | Omit. `invoke_subagent` always runs asynchronously in the background and wakes you automatically when done — never poll. |
| `resume` | `send_message` with `Recipient: <conversationId>` when state lives in that subagent; otherwise launch a fresh `invoke_subagent` with consolidated scope. |
| `file_attachments` | List the absolute file paths in `Prompt` for the subagent to read with `read_file`. |

## Models

Antigravity's `invoke_subagent` `Model` field accepts `"inherit"`, `"pro"`, `"flash"`, or `"flash_lite"`.

| Cursor | Antigravity |
| --- | --- |
| `claude-fable-*-max`, `claude-opus-*-max`, `claude-opus-*-xhigh`, `claude-fable-*-high`, `gemini-4-carbon-high` | `Model: "pro"` (or `"inherit"` when the parent session is already on a frontier pro/carbon/opus model). |
| `*-high-fast`, `*-medium-fast`, `swarm workers`, `reflect tooling` | `Model: "pro"` under `large`/`unlimited` budgets for code/judgment, or `Model: "flash"` for high-volume mechanical/exploration workers. |
| `*-low`, `*-low-fast` | `Model: "flash_lite"` (trivial or high-volume tasks). |
| `auto` or `inherit-parent` | `Model: "inherit"` (or omit `Model`). |
| `~/.cursor/rules/pstack-models.mdc` | `~/.gemini/config/plugins/pstack/rules/AGENTS.md` (loaded automatically into every Antigravity session). |

## setup-pstack

Antigravity loads `~/.gemini/config/plugins/pstack/rules/AGENTS.md` automatically when the `pstack` plugin is enabled. To change budgets or role mappings in Antigravity:

- Map roles to Antigravity `Model` tiers (`pro`, `inherit`, `flash`, `flash_lite`). For panel roles (`arena runners`, `architect runners`, `interrogate reviewers`), list one entry per parallel subagent to spawn (e.g. `pro, inherit, pro` spawns 3 independent subagents).
- Update the `# pstack model configuration` block in `~/.gemini/config/plugins/pstack/rules/AGENTS.md` (and optionally sync `~/.cursor/rules/pstack-models.mdc` and `~/.claude/rules/pstack-models.md` if those harnesses are also installed).

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/`, `~/.gemini/config/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/`, `plugin.json` |
| `.cursor/rules/*.mdc`, always-applied rules | `GEMINI.md` / `AGENTS.md` in workspace, or `~/.gemini/config/plugins/<plugin>/rules/AGENTS.md` |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `~/.gemini/config/plugins/pstack/<path>` when that file exists locally. Read the local copy with `read_file` rather than fetching over the network. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `<appDataDir>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (and `transcript_full.jsonl`). |

## Cursor-only features

Antigravity has no Cursor Automations (`api2.cursor.sh/automations`), Cursor Bugbot trigger API, or Cursor cloud agent dashboard. When a step requires one, write `Skipped in Antigravity: <step>. <reason>.` and continue to the next step:

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations (`update_state` routines, `api2.cursor.sh/automations` webhooks, routine wakes) | Skip with the `Skipped in Antigravity` line (or recommend `/schedule` / `schedule` tool when the user wants local scheduled runs). |
| Bugbot | Existing Bugbot/CodeRabbit review threads on a GitHub PR are normal PR threads — triage them via `gh` or the `autofix` / `code-reviewer` subagents. Skip steps that trigger Cursor's proprietary Bugbot runner if absent. |
| Cursor cloud agents | Map `environment: "cloud"` to `Workspace: "share"` on `invoke_subagent`. Skip cloud-dashboard-only status steps. |
| Built-in PR tool | Use `gh pr create` / `gh` CLI commands given in the skill. |
