# Themes

A theme gives SnipMD other colours, fonts and text sizes. It is a folder with two small text files.

## Use one
1. Open the command menu (`Ctrl+Shift+P`, `⇧⌘P` on macOS), choose *Theme…*, then *Open Themes Folder*.
2. Copy the folder of a theme into it, for example [`snip`](themes/snip), [`paper`](themes/paper) or [`terminal`](themes/terminal).
3. Open *Theme…* again and pick it. *Default* brings SnipMD's own look back.

## Make one
Copy one of the examples, rename the folder and change the values. Pick the theme again in *Theme…* to see a change.

`manifest.json` says what it is:
```json
{
  "apiVersion": 0,
  "id": "my-theme",
  "name": "My theme",
  "version": "1.0",
  "theme": "theme.json"
}
```
`id` is the name of the folder: up to 40 characters from `a-z`, `0-9` and `-`. `apiVersion` 0 means that the format can still change.

`theme.json` holds the values, for when the system is light and for when it is dark. What you leave out keeps SnipMD's own value:
```json
{
  "light": { "--bg": "#faf5e9", "--text": "#3b3226" },
  "dark": { "--bg": "#2a251d", "--fs-body": "16px" }
}
```

| Colour | Where |
|---|---|
| `--bg` | The page and the active tab |
| `--chrome` | The top bar and the find bar. On Windows 11 it covers the Mica |
| `--control` | Fields and buttons |
| `--hover`, `--pressed` | Over a tab or button under the pointer |
| `--line`, `--line-strong` | Thin lines; borders, the bar beside a quote |
| `--text`, `--text-strong`, `--text-muted` | Text; headings and bold; quotes and tabs in the background |
| `--syntax` | The Markdown marks while you write |
| `--accent`, `--focus` | The cursor and the field you type in; the outline of what has the keyboard |
| `--link` | Links |
| `--code`, `--code-bg` | Code in a line; the background of code |
| `--selection` | Selected text |
| `--match`, `--match-current` | What find found; the one it is at |
| `--tok-keyword`, `--tok-string`, `--tok-comment`, `--tok-number`, `--tok-type` | The words in a code block |

| Font or size | Where |
|---|---|
| `--font-ui` | The note and the top bar |
| `--font-display` | Headings |
| `--font-mono` | Code |
| `--fs-body`, `--fs-code` | The size of the text and of the code |

- A **colour** is a hex colour: `#1f2933`, or `#1f293380` with transparency.
- A **font** is a list of names with commas between them, such as `'Cascadia Mono', Consolas, monospace`. SnipMD uses the first one the system has; a theme cannot bring a font along.
- A **size** is between `10px` and `40px`.

Anything else is refused, and the info bar says what is wrong and where. That is on purpose: a theme from someone else can only change how SnipMD looks. It cannot load anything, run code, or change the info bar and Snip.

Keep text readable: at least 4.5:1 between a text colour and its background. SnipMD's own values are at the top of [`main.css`](../src/styles/main.css).
