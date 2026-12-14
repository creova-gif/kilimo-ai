import os
import re

SOURCE_ROOT = "/Users/justinmafie/.gemini/antigravity/scratch/gstack"
TARGET_ROOT = "/Users/justinmafie/kilimo-ai-v1/.agents/skills"
AGENTS_ROOT = "/Users/justinmafie/kilimo-ai-v1/.agents"
GITHUB_AGENTS_ROOT = "/Users/justinmafie/kilimo-ai-v1/.github/agents"

os.makedirs(TARGET_ROOT, exist_ok=True)
os.makedirs(AGENTS_ROOT, exist_ok=True)
os.makedirs(GITHUB_AGENTS_ROOT, exist_ok=True)

# Replacements map for tools and environments
REPLACEMENTS = [
    (r"\bAskUserQuestion\b", "ask_question"),
    (r"\bBash\b", "run_command"),
    (r"\bRead\b", "read_file"),
    (r"\bWrite\b", "write_file"),
    (r"\bEdit\b", "edit_file"),
    (r"\bWebSearch\b", "search_web"),
    (r"\bAgent\b", "invoke_subagent"),
    (r"~/\.claude/skills/gstack/bin", "/Users/justinmafie/.gemini/antigravity/scratch/gstack/bin"),
    (r"\.claude/skills/gstack/bin", "./vendor/gstack/bin"),
    (r"CLAUDE\.md", "AGENTS.md / GEMINI.md / CLAUDE.md"),
    (r"MODEL_OVERLAY:\s*claude", "MODEL_OVERLAY: gemini"),
]

def adapt_content(content, skill_name):
    # Split frontmatter and body
    parts = content.split("---", 2)
    if len(parts) < 3:
        frontmatter = f"name: {skill_name}\ndescription: Antigravity ported skill for {skill_name}."
        body = content
    else:
        frontmatter = parts[1]
        body = parts[2]

    # Extract name
    name_m = re.search(r"^name:\s*(.+)$", frontmatter, re.MULTILINE)
    name = name_m.group(1).strip() if name_m else skill_name

    # Extract description
    desc_m = re.search(r"^description:\s*(?:\||>|-)?\s*\n(.*?)(?=\n[a-z0-9_-]+:|\n---|\Z)", frontmatter, re.DOTALL | re.MULTILINE)
    if desc_m:
        raw_desc = desc_m.group(1).strip()
        # Clean multiline indentation and replace tool names in description
        lines = [l.strip() for l in raw_desc.splitlines() if l.strip()]
        desc = " ".join(lines)
    else:
        desc = f"Antigravity adapted workflow skill for {name}."

    # Perform text replacements in body
    adapted_body = body
    for pat, rep in REPLACEMENTS:
        adapted_body = re.sub(pat, rep, adapted_body)

    # For QA/browser skills, add note about chrome-devtools-mcp
    browser_note = ""
    if skill_name in ["qa", "qa-only", "browse", "scrape", "open-gstack-browser"]:
        browser_note = """
> [!TIP]
> **Antigravity Browser Engine Support**:
> In Antigravity / Gemini, you can perform headless browser testing and automation using **either**:
> 1. Native MCP tools via `chrome-devtools-mcp` (`navigate_page`, `click`, `fill_form`, `take_screenshot`, `evaluate_script`, `list_console_messages`, `wait_for`).
> 2. The local gstack browser daemon: `/Users/justinmafie/.gemini/antigravity/scratch/gstack/browse/dist/browse` or `./vendor/gstack/browse/dist/browse`.
"""

    new_frontmatter = f"""---
name: {name}
description: >-
  {desc}
---
"""
    return new_frontmatter + "\n" + browser_note + adapted_body

count = 0
ported_skills = []

for item in sorted(os.listdir(SOURCE_ROOT)):
    src_dir = os.path.join(SOURCE_ROOT, item)
    if not os.path.isdir(src_dir) or item.startswith(".") or item in ["node_modules", "test", "benchmark", "benchmark-models", "bin", "lib", "scripts", "docs", "model-overlays"]:
        continue

    src_file = os.path.join(src_dir, "SKILL.md")
    if not os.path.exists(src_file):
        src_file = os.path.join(src_dir, "SKILL.md.tmpl")

    if not os.path.exists(src_file):
        continue

    with open(src_file, "r", errors="ignore") as f:
        src_content = f.read()

    adapted = adapt_content(src_content, item)
    dest_dir = os.path.join(TARGET_ROOT, item)
    os.makedirs(dest_dir, exist_ok=True)
    dest_file = os.path.join(dest_dir, "SKILL.md")
    with open(dest_file, "w", encoding="utf-8") as f:
        f.write(adapted)

    count += 1
    ported_skills.append(item)

print(f"Successfully ported {count} skills to {TARGET_ROOT}")
