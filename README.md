# Canton Partners Dashboard

Directory of the SIs and dev studios the Canton Foundation works with: their client category, their proof of work on Canton, and their credentials (Canton Partners Program member, Daml certified).

All the data is in one file: **`partners.json`**. The page reads it directly, so there is nothing to build.

## Change an organization

1. Open [`partners.json`](partners.json) and click the pencil icon to edit.
2. Find the organization (Ctrl+F / Cmd+F) and change what you need.
3. Click **Commit changes** and open a pull request.

For example, when a partner joins the program or gets certified, change `false` to `true`:

```json
"programMember": true,
"damlCertified": true,
```

## Add an organization

Easiest: open the dashboard, click **Add organization**, fill in the form and copy the entry it gives you. Paste it on a new line right after the `[` on line 1 of `partners.json`.

Or by hand: copy any existing entry, from its `{` to its `},`, paste it as a new entry and change the values. Every entry has the same fields in the same order. The order of entries doesn't matter; the page sorts them.

## Files

- `partners.json`: the data
- `index.html`, `styles.css`, `app.js`: the page
- `api/partner-search.js`: the AI search (Vercel function; needs the `GROQ_API_KEY` environment variable, optional `GROQ_MODEL`)
- `check.py`: validates `partners.json`