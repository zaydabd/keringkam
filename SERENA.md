# Search with Serena

Every agent (Claude, its helper agents and Codex) searches this project with Serena in place of plain search (`grep`, `rg`, `git grep`, `Select-String` or a built-in search tool).

First load Serena's tools and call `initial_instructions`. It gives the session id. Then run these in `serena_repl`:

| To find | Use |
|---|---|
| A function, constant or component | `s.lsp.find_symbol("createScene")` |
| Every use of it | `s.lsp.find_referencing_symbols("createScene", "src/lib/three/scene/index.js")` |
| Any other text | `s.fs.search_for_pattern("DEFAULT_PRESET", relative_path="src")` |
| A file by name | `s.fs.find_file("quality*", "src", skip_ignored_files=True)` |
| Text in `research/` or `.claude/` | `s.fs.search_for_pattern("text", relative_path="research", skip_ignored_files=False)` |

To rename across files, use `s.lsp.rename_symbol`.

- Serena counts lines from 0, so add 1. In `.svelte` files, symbol lines can be a few more off.
- The first symbol lookup in a chat takes about 25 seconds.
- `npm run context -- <file or name>` is still the way to see which files import which.

Use plain search only when:

- Serena is not available or returns an error. Say so once, then carry on.
- The files are outside the folder Serena opened, such as another worktree. `initial_instructions` names that folder.
- You are searching command output, git history or `node_modules/`.
