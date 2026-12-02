# Contributing

Development needs Node 24.3 or newer (`.nvmrc`). Apps that use the module only need what Expo needs.

```sh
npm install                # also installs the pre-commit hook
(cd example && npm install)
npm run check              # types, ESLint, Prettier, tests
cd example && npx expo run:android
```

## Commits

The pre-commit hook runs ESLint and Prettier on the staged files, then the type checker and the tests
on everything. A failing step blocks the commit, and CI runs the same checks again.

## Session rules

The rules of a session are implemented in `SpeechSession.ts`, `.kt` and `.swift`. Change all three,
together with their tests, which are the same cases in three languages.

## Architecture and diagrams

Start with [docs/en/ARCHITECTURE.md](docs/en/ARCHITECTURE.md). The diagrams are described once, in
both languages, in `docs/diagrams/build.mjs`:

```sh
node docs/diagrams/build.mjs   # .drawio files, and the SVG files if draw.io desktop is installed
```

## Demos and documentation

A demo is one file in `example/scenes`. The site runs that file and prints it, so there is nothing to
keep in sync. Its texts are in `website/scripts/scenes.mjs`, in English and Vietnamese.

```sh
cd website
npm install
npm run playground         # web build of the example, for the live demos
npm run dev
```

After changing how a demo looks, take new screenshots (needs Chrome):

```sh
(cd example && npx expo export -p web)
node website/scripts/screenshots.mjs
```

## Releasing (maintainers)

1. Add a `## X.Y.Z` section to `CHANGELOG.md` and merge it.
2. On `main`, `npm version <patch|minor|major>`: updates `package.json` and creates the `X.Y.Z` tag.
3. `git push --follow-tags`. The `Release` workflow checks, builds and publishes to npm with provenance,
   then creates the GitHub release. A version with a suffix, like `1.1.0-rc.0`, goes to the `next` tag.
