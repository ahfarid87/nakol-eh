# Nakol Eh? | ناكل إيه؟

An Arabic-first, bilingual family meal decision assistant. The objective is to decide what to eat, not to generate recipes. Version 0.1 is a single-browser MVP with a stateless ASP.NET Core API and a hand-curated catalog of 97 meal combinations and 54 key ingredients. No paid API or NuGet package is required.

## Run locally

Install the [.NET 10 SDK](https://dotnet.microsoft.com/en-us/download/dotnet/10.0). From the repository root:

```sh
dotnet run --project NakolEh.csproj --urls http://localhost:5080
```

Open http://localhost:5080 in a browser. For first use, fill the family profile, optionally add previous meals, and update the kitchen. Choose breakfast, lunch or dinner on Today. Choose a meal, request another suggestion, or view the next seven days. Search links open Google/YouTube; they are not curated recipe recommendations.

## Features

- Arabic RTL and English LTR; responsive layout.
- Family preferences, cuisines, meal and primary-group frequency targets, time and relative budget, excluded meals and ingredients.
- Four ingredient states: home, available to buy, unavailable, unknown. Unknown is never represented as confirmed available.
- Ranked recommendations, reasons, alternatives, skip for the current session, favorite, record/undo a choice, past meal log.
- Seven-day plan per meal type, no repeated proposed dish in the plan, shopping list and unknown-availability list.
- Browser localStorage for profile and history. The API receives profile information to compute recommendations but has no database or account system. No cross-device sync.

## Architecture

- `Program.cs`: ASP.NET Core minimal API and static UI hosting.
- `Engine/Recommender.cs`: domain models and deterministic recommendation / planning logic.
- `wwwroot/catalog.json`: original, manually curated meal catalog; ingredient lists are intentionally approximate, not recipes.
- `wwwroot/app.js`, `style.css`, `index.html`: web interface.
- `wwwroot/engine.js`: equivalent JavaScript engine for the separately supplied standalone preview. Hosted mode uses C# only.
- `tests/`: C# console checks and JavaScript checks.
- `.github/workflows/ci.yml`: build, checks and publish on push/PR.
- `Dockerfile`: optional container deployment.

## Scoring

Filter first: meal slot, excluded meals, excluded listed ingredients, time, budget, zero frequency, unavailable ingredients and (if shopping is disabled) any missing/unknown ingredient. Rank eligible meals by ingredient availability (up to 30), favorite (+20), cuisine (+8), recency (up to 16, extra -32 for yesterday/today), group and meal frequency (each ±22), time (up to 5) and cost tier (up to 2). Targets are occasions per week across all meal slots, with longer rolling windows for rare meals. The catalog uses one primary group per meal; salmon is separate from other fish. Targets are soft preferences, not guaranteed quotas. No machine learning or nutrition optimization yet. The weekly planner greedily selects each day with earlier proposed choices included in simulated history and excludes previously proposed dishes; it does not mutate actual history.

## API

- `GET /api/health` — health and catalog count
- `GET /api/catalog` — meals and ingredients
- `POST /api/recommend` — ordered recommendations
- `POST /api/plan` — seven dates and recommendations

Example request (profile properties not provided take defaults):

```json
{"date":"2026-12-20","slot":"lunch","profile":{"favorites":["bechamel"],"targets":{"meat":2,"salmon":0.25},"pantry":{"pasta":"home","mince":"home","milk":"shop"}},"excluded":[]}
```

## Tests

Run from repository root:

```sh
node tests/engine.test.cjs
dotnet build NakolEh.csproj
dotnet run --project tests/EngineChecks.csproj
```

JavaScript engine tests and browser interaction smoke tests (using an in-memory storage mock) passed during creation. The .NET SDK was not available in the authoring environment, so C# compilation and API execution remain unverified; CI is included to run them after upload. Do not treat this as production-ready until CI and live API checks pass.

## GitHub and deployment

Create an empty repository at https://github.com/new, then from this directory:

```sh
git init
git add .
git commit -m "Initial Nakol Eh MVP"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/nakol-eh.git
git push -u origin main
```

Check the Actions tab for build results. GitHub Pages cannot run the ASP.NET backend. Deploy the Dockerfile to an ASP.NET-compatible container host or publish to Azure App Service; configure HTTPS and appropriate security before public deployment.

```sh
docker build -t nakol-eh .
docker run --rm -p 5080:8080 nakol-eh
```

## Scope and next steps

- Family size is saved but not used to calculate quantities or costs. Cost tiers and cooking times are estimates, not prices. Pantry is qualitative, not a quantity tracker; no automatic deduction. The shopping list is a deduplicated list of known missing ingredients, not quantities.
- Choosing a meal records the day's selection as history immediately; users can undo it. A separate planned vs. eaten confirmation is a future enhancement.
- Ingredient avoidance filters only the listed key ingredients; it is not an allergy safety guarantee. No real-time supermarket data, notifications, user accounts, custom dishes, or multi-device sync yet.
- Next: authenticated household accounts and PostgreSQL, confirmed eaten status, custom dishes, catalog expansion and review, scheduled opt-in push notifications, then a mobile client using the API. Before public launch, add HTTPS, request validation/limits, rate limiting, privacy controls and secure authentication.

## Technical references

- [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy)
- [ASP.NET Core minimal APIs](https://learn.microsoft.com/aspnet/core/fundamentals/minimal-apis?view=aspnetcore-10.0)
- [GitHub Actions: building and testing .NET](https://docs.github.com/en/actions/tutorials/build-and-test-code/net)
- [GitHub Pages limitations](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
