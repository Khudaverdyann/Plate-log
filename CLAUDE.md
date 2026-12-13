# CLD — personal projects

This folder is a Git repo synced through a public GitHub repository, so nothing personal or secret goes in committed files. The user works on it from two computers.
- **Private notes** (links, folder paths, personal details) live in `CLAUDE.local.md`, which is git-ignored and exists only on the computer where it was made. Read it if it's there; if a link or path below says "see CLAUDE.local.md" and the file is missing, ask the user.
- **Starting work:** run `git pull` first.
- **Finishing work:** commit and push when the user says so ("commit and push", "save it", "sync").
- Don't work on both computers at the same time without pushing/pulling in between.

## About the user
Casual and direct; wants things done with minimal effort on their side, short answers, no long explanations. Metric units (kg, cm).

## Plate Log (`plate-log/`)
The user's personal calorie and macro tracker, published as a Claude artifact (link: see CLAUDE.local.md).

- Source: `plate-log/plate-log.html` (one self-contained page). Publish changes to the **same URL**: in a session that hasn't published it yet, read it with the Artifact tool first (`action: "read"`, that URL), then publish with `url` set to it. Never create a second artifact for it. Keep the file in this repo in step with what's published.
- Capabilities declared: `sample` (with images), `db` (rules: root read/write `owner` only), `dictation`, `mcp` → `Hevy` / `get_user_workouts` and `Steps` / `get_steps`. Passing `capabilities` replaces the whole set, so restate all of them if you change any.
- Style: workout-app look like Hevy. Flat cards, hairline rows, one blue accent, big bold titles, Inter, follows system light/dark. No bottom-fixed UI (it got cut off on the iPhone); sheets drop from the top.
- Features: photo / label / spoken meal logging with AI macros and a health score, portion stepper, "change something" by talking, eat-again list, water, morning weight with an adaptive target check, Hevy workouts (+kcal on training days, more on leg days), calendar colored by calorie adherence, Progress charts, weekly AI coach (Progress tab), swipe on meal and recipe cards (right = Edit, long swipe right opens it at once; left = Delete button), Recipes tab (paste-a-link waiting list, "Your own recipe" from a spoken/typed description + optional photos, "Save as recipe" on any logged meal, categories, sort by newest / calories / protein / protein per calorie / rating / time, edit / delete, protein-powder badge on the card and a "without it" box), "What to eat?" ideas that use saved recipes, "What can I cook?" from what's in the fridge (saved recipes with easy swaps first, then new ideas that can be saved as recipes).
- Also: fibre (target 14 g per 1,000 kcal) and sugar on Today, meals and recipes; "Eating out" (menu photos or the restaurant name → 3 best picks for what's left today, how to order them, dishes to skip); Meal history (Today → History, or Log food → All history) with search and a + button that adds a past meal to the day being viewed.
- Steps (added 2026-11-21): Steps card on Today, steps goal and "Extra kcal for extra steps" in Goals (`prefs.steps`, `prefs.stepKcal`), average steps in Progress, steps in the weekly coach. Extra kcal = steps above a baseline set by the activity level (4,000 to 10,000) × kg × 0.5 / 1,300, capped at 800, also added to carbs.
- Accuracy notes the user cares about: Mifflin-St Jeor for maintenance; protein 2.2 g/kg when cutting, 1.8 g/kg otherwise, based on goal weight when it is lower than current weight; fat ~27% of kcal; carbs fill the rest. Be honest that photo estimates are approximate.

### Data (artifact database, use the `ArtifactData` tool with the URL above)
- `days/<YYYY-MM-DD>`: `{date, meals:[...], water}`. Each meal: `{id, name, at, items:[...], kcal, protein, carbs, fat, thumb, source, review}`.
- Item shape: `{name, portion, grams, kcal, protein, carbs, fat, fiber, sugar}`. `fiber` and `sugar` (g) were added 2026-11-18; older items don't have them, and the app treats a missing `fiber` as "not counted". Meals and recipes also carry `fiber` and `sugar` totals when their items have them.
- `review`: `{score 1-10, verdict, good:[...], improve:[...]}`.
- `settings/profile`: `{targets:{kcal,protein,carbs,fat}, body:{units,sex,age,cm,kg,goalKg,act,goal}, prefs:{water (ml), bonus (kcal)}}`.
- `settings/weights`: `{entries: {"YYYY-MM-DD": kg}}`. `settings/coach`: latest weekly review.
- `recipes/<id>`: see below.
- `recipeLinks/<id>`: `{id, link, addedAt}`, links the user pasted in the app (Recipes → + Add) that are waiting to be turned into recipes. Shown as "Waiting to be added".

### Adding recipes from video links
The user wants adding a recipe to take **just a link**: no screenshots, no captions (feedback 2026-11-18). They decided against Instagram collection sync (no Instagram login).
- **"add my recipes" / "sync recipes":** read collection `recipeLinks`, process each link as below, write the recipe, then delete its `recipeLinks` doc. If a link can't be read (private, deleted, needs login), leave it in the queue and tell the user which one.
- **No duplicates (user rule):** before adding, compare with every saved recipe and the rest of the batch: same link, or the same dish even if from another creator ("remotely the same thing"). Skip it and tell the user which saved recipe it matched. Close-but-different dishes are added, and the user is told about the near pair.
- **Every recipe gets a `category`:** `breakfast`, `meal`, `snack`, `dessert` or `drink`. The Recipes tab groups and filters by it, and the user can change it in a recipe's details.
- Thumbnails: crop a frame of the finished dish (not a face) to 160×160 JPEG.
- **Never trust the creator's numbers (user rule).** Check the ingredients and amounts yourself, count kcal and macros per ingredient with standard database values, and use your own totals. If they differ from the creator's claim, say so in `note`.
- **Protein powder (user rule):** if a recipe uses protein powder, keep it as its own item named "... protein powder" (the app spots `protein powder|whey|casein|protein isolate` in item names), add the tag "protein powder", and store `powder: {name, amount, without:{kcal,protein,carbs,fat}}` with the per-serving numbers without it. The app shows a "Contains protein powder / Without it" box and recomputes it after edits.
- **Names and tags (user rule):** name dishes plainly by what they are. Never put "high protein" or "healthy" in names or tags. Tags are 2-3 words that tell recipes apart (cooking method, main protein, prep style).
- Video tools (yt-dlp, whisper): location in CLAUDE.local.md. Download into a scratch folder, not this repo, and delete the videos afterwards.

When the user pastes recipe video links (Instagram, TikTok, YouTube), or when processing `recipeLinks`, open each one with the tools on this machine (download, transcribe the audio, look at frames, read the caption). Work out the ingredients with amounts, servings, short steps, time, and nutrition **per serving**. Then write one doc per recipe into collection `recipes` with `ArtifactData` (use `batch` for several; don't overwrite existing docs):

```json
{
  "id": "r<base36 timestamp + 4 random chars>",
  "name": "Chicken burrito bowl",
  "category": "meal",
  "link": "https://www.instagram.com/reel/...",
  "servings": 2, "time": 25,
  "tags": ["meal prep", "chicken"],
  "ingredients": ["400 g chicken breast", "1 cup dry rice"],
  "steps": ["Short step"],
  "items": [{"name": "Chicken breast", "portion": "200 g cooked", "grams": 200, "kcal": 330, "protein": 62, "carbs": 0, "fat": 7, "fiber": 0, "sugar": 0}],
  "kcal": 610, "protein": 52, "carbs": 70, "fat": 12, "fiber": 6, "sugar": 4,
  "review": {"score": 8, "verdict": "One sentence.", "good": ["..."], "improve": ["..."]},
  "note": "What had to be guessed, or empty",
  "thumb": null,
  "createdAt": "2026-11-18T12:00:00.000Z"
}
```
`items` = one serving; the four totals = the sum of `items`. `thumb` is optional: a ~160×160 JPEG `data:` URL under ~15 KB (e.g. a frame of the finished dish), else `null`. `link` must start with `https://`. Afterwards, tell the user what was added, with calories and protein per serving.

## Steps connector (`steps-connector/`)
Free, self-built bridge from Apple Health to Plate Log (no paid services).
- iPhone Shortcut "Send steps": Find Health Samples (Steps, today, Group By Day) → Calculate Statistics Sum → Current Date → Format Date `yyyy-MM-dd` → Get Contents of URL, POST JSON `{date, steps}` to `/ingest/<INGEST_SECRET>`. Personal automations run it (23:55 daily, and when Safari opens). Known gap, accepted by the user 2026-11-21: Shortcuts puts a walk that crosses midnight entirely on the day it started (Health splits it), so the count can differ from Health by the after-midnight steps of such a walk. Tried and rejected: "End Date is today" (counts the whole walk today) and Group By Day + sort/limit or Get Last Item (sends yesterday's total when today has no steps yet).
- Cloudflare Worker `plate-log-steps` on the user's free Cloudflare account (address: see CLAUDE.local.md), steps kept in KV namespace `STEPS`. Also serves MCP at `/mcp/<MCP_SECRET>`, added on claude.ai as the custom connector named exactly **Steps** (tool `get_steps`).
- The two secrets live only in `steps-connector/.secrets.txt` (git-ignored, on the PC) and as Worker secrets. Never commit or print them in shared places.
- Deploy changes: `cd steps-connector; npx wrangler@4 deploy` (logged in as the user's Cloudflare account). `npx wrangler@4 tail` shows incoming requests.
