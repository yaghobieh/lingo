# Cursor / VS Code — crash troubleshooting & workspace

## GPU acceleration

If the window crashes (`code: 5` or similar), **hardware acceleration** can be disabled globally in Cursor:

**macOS:** `~/Library/Application Support/Cursor/User/settings.json`

```json
"disable-hardware-acceleration": true
```

Restart Cursor after changing this.

## Running without extensions

The AI cannot launch Cursor on your machine with flags. You run this locally in a terminal:

```bash
cursor --disable-extensions
```

(or `code --disable-extensions` for VS Code)

Use that to see if an extension is crashing the renderer.

## Multi-root workspace

Open **`lingo/forge-stack.code-workspace`** in Cursor (**File → Open Workspace from File…**) so `lingo`, `portal`, `bear`, `Harbor`, `compass`, and `forgestack` load together. Adjust folder paths in that JSON if your directories live elsewhere.
