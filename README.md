# Canton Partner Directory

Public directory of the system integrators and dev studios building on Canton. Anyone can search it, including with AI, to find the right partner to build on Canton.

**Everything in `partners.json` is public.** Only add information that is already public, with a source link. No internal notes, relationship tiers, client names that haven't been announced, or deals in talks.

All the data is in one file: **`partners.json`**. The page reads it directly, so there is nothing to build.

## Change an organization

1. Open [`partners.json`](partners.json) and click the pencil icon to edit.
2. Find the organization (Ctrl+F / Cmd+F) and change what you need.
3. Click **Commit changes** and open a pull request.

For example, when a team gets Daml certified, change `false` to `true`:

```json
"damlCertified": true,
```

## Files
- `partners.json`: the data
- `index.html`, `styles.css`, `app.js`: the page
- `api/partner-search.js`: the AI search (Vercel function; needs the `GROQ_API_KEY` environment variable, optional `GROQ_MODEL`)
- `check.py`: validates `partners.json`