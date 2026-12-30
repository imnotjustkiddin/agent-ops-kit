---
name: vendor-register-check
description: "Compare the tools a project is connected to with its vendor register. Use after adding an integration, MCP server or API key name, or during an access review."
---

# vendor-register-check

It needs Python 3.10 or newer and PyYAML. Copy `${CLAUDE_PLUGIN_ROOT}/vendors.example.yaml` into the project and point `sources` at its real files.
The register is a CSV with a `tool` column.

```sh
python3 "${CLAUDE_PLUGIN_ROOT}/vendor_register_check.py" vendors.yaml
```

Exit 0 is clean, 1 is a gap, 2 means it could not check. It reads variable names, never prints values.
Point `env` at an example file with no real values. Do not fill in an owner or an exit path by guessing: ask.

More detail: `${CLAUDE_PLUGIN_ROOT}/README.md`.
