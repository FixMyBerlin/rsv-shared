# One-pager MCP

An MCP server for the one-pager sites. Editors use it from any MCP client (Cursor, Claude Code, VS Code and others) with any model to change a site's content, switch sections on and off, and set the logo and the brand colours. Every save is checked like Keystatic and the site build would check it, then committed to the site's staging branch under the editor's GitHub name.

It runs at `https://<cms-site>/mcp` on the server-mode CMS deployment (Netlify), next to Keystatic. Static production builds have no `/mcp`.

## For editors

### 1. Create a GitHub token

On GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.

- Resource owner: FixMyBerlin
- Expiration: set one (for example 90 days)
- Repository access: Only select repositories → the site's repository
- Permissions → Repository permissions → Contents: Read and write

Copy the token. It's personal: don't share it, and revoke it on GitHub when you no longer need it. You need write access to the repository, the same as for Keystatic.

### 2. Add the server to your client

Replace `<cms-site>` with the site's CMS address (for example `cms-rs8.netlify.app`) and `<token>` with your token.

Cursor (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "rsv-onepager": {
      "url": "https://<cms-site>/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Claude Code:

```bash
claude mcp add --transport http rsv-onepager https://<cms-site>/mcp --header "Authorization: Bearer <token>"
```

VS Code (`mcp.json`):

```json
{
  "servers": {
    "rsv-onepager": {
      "type": "http",
      "url": "https://<cms-site>/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

### 3. Work with it

Ask the model for what you want, for example "Add a FAQ about the width of the route" or "Switch off the news section". Each save is one commit; the staging site shows it after the next build (about 2–3 minutes). Undo a change in Keystatic or by asking the model to change it back.

Limits:

- Texts are plain Markdown (headings, paragraphs, lists, links, bold, italic, quotes). Texts with components (image blocks, download buttons, videos) can only be changed in Keystatic.
- New images and files come from an `https://` link (direct link to the file, max 5 MB).
- The MCP can't change the site's code, settings or production; only content, sections, logo and colours.

## Tools

| Tool             | Does                                                                        |
| ---------------- | --------------------------------------------------------------------------- |
| `list_blocks`    | Sections in page order with their switch and content entries; other entries |
| `describe_entry` | Fields of one entry                                                         |
| `read_content`   | Content of an entry, or the items of a collection                           |
| `write_content`  | Create or update entries; several in one commit                             |
| `delete_content` | Delete a collection item with its files                                     |
| `set_section`    | Switch a section on or off                                                  |
| `set_logo`       | Logo image, alt text, logo instead of the name in the hero                  |
| `set_colors`     | Brand colour tokens in `config/theme.css`                                   |
| `check_site`     | Check all content like Keystatic and the build                              |

## For developers

### Site setup

- `astro.config.mjs`: `import onepagerMcp from './shared/mcp/astro'` and `ASTRO_OUTPUT_MODE === 'static' ? undefined : onepagerMcp()` next to `keystatic()`.
- Netlify env `MCP_BRANCH`: the branch the MCP commits to. Without it `/mcp` answers 503. Never set it to a branch that deploys production.
- The repository comes from the Keystatic config (`storage.repo`).

### Local

In `astro dev`, `http://127.0.0.1:4321/mcp` edits the working tree and needs no token; `{ "file": "<path>" }` works for images there. Requests need `Content-Type: application/json` (Astro's origin check rejects form posts).

### How it works

- Generic: the tools read the site's Keystatic config at runtime, so new fields need no MCP change. New sections need a line in `onepager/blocks.ts` (`BLOCKS`).
- Saves go through each Keystatic field's own `parse`, `validate` and `serialize`, lay out files like Keystatic's local mode, and are checked in a temp folder with Keystatic's reader and the Astro schema before anything is written or committed.
- GitHub saves use `createCommitOnBranch` with the branch head read at the start; if the branch moved, the save fails instead of overwriting.
- No extra packages: every site type-checks `shared/**`, so the MCP only uses what the sites already have and speaks JSON-RPC itself.

### Tests

From a site root: `bun test shared/mcp`.
