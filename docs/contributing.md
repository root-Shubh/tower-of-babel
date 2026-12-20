# Contributing

The Tower of Babel uses a fixed branch flow, one Jira ticket per unit of work, and
pull requests into `develop`. Follow these steps for every change.

## Branches

| Branch              | Purpose                                            | Rules               |
| ------------------- | -------------------------------------------------- | ------------------- |
| `master`            | Golden source. Released code only.                 | Protected           |
| `release`           | Release candidate                                  | Protected           |
| `staging`           | User acceptance testing                            | Protected           |
| `qa`                | QA                                                 | Protected           |
| `develop`           | Integration. Features are merged here first.       | Protected           |
| `feature-SVTOB-<n>` | One branch per Jira ticket, created from `develop` | Deleted after merge |

Protected means: changes arrive only through a pull request, CI must pass on
`ci (ubuntu-latest)`, `ci (windows-latest)` and `ci (macos-latest)`, no
force-push and no deletion. The repository admin can merge their own pull
requests through the ruleset bypass, because GitHub does not let an author
approve their own pull request.

Promotion order: `feature → develop → qa → staging → release → master`, one pull
request per step, each merged with a merge commit after CI passes on the source
branch.

## Step by step

1. **Pick or create a Jira ticket** in project `SVTOB`, under the right phase
   epic (SVTOB-1 to SVTOB-8). Story for features, Bug for defects, Task for other
   work.
2. **Branch from `develop`:**
   ```bash
   git checkout develop
   git pull
   git checkout -b feature-SVTOB-<n>
   ```
3. **Make the change.** Keep it to one ticket. Tests and docs go in the same
   branch.
4. **Check it locally:**
   ```bash
   npm run typecheck
   npm test
   npm run lint
   npm run format:check      # fix with: npm run format
   npm run check:changelog
   npm run validate:content
   npm run build
   ```
   For Android changes also run `npx cap sync android` and
   `node scripts/android-gradle.mjs assembleDebug` (or `npm run android:debug`, which does
   both; the script runs `gradlew.bat` on Windows).
5. **Commit** with the Jira key, `#comment` and a short summary:
   ```
   SVTOB-<n> #comment <short change summary>
   ```
6. **Push and open a pull request into `develop`.** Title:
   `SVTOB-<n>: <summary>`. Fill in the template: what changed, how it was tested,
   the Jira link.
7. **Wait for CI** on all three operating systems.
8. **Merge with a merge commit** (not squash), then delete the feature branch.
9. **Update Jira:** comment with the summary and the PR link, then move the
   ticket to Done.

## Building for iOS

You need a Mac with Xcode 26.0 or later (including the Command Line Tools) and Node 22 or
later. The app targets iOS 15.0 or later and uses Swift Package Manager, so CocoaPods is
not needed.

```bash
npm ci
npm run build
npx cap sync ios
npx cap open ios
```

In Xcode, choose a simulator and press **Run**. To run on an iPhone, first select your
team under **Signing & Capabilities** for the `App` target. Do not commit your team or
certificate settings.

Run `npm run build` and `npx cap sync ios` again after changing the web code.

CI builds for the iOS simulator without signing. The app has not yet been verified on a
physical iPhone (SVTOB-76).

## Rules that never bend

- **Offline only.** No network calls at runtime, no remote fonts, images, map
  tiles, analytics or APIs. A unit test fails the build if the app source
  references a remote URL.
- **One doorway to the device.** Screens and logic never import Capacitor plugins
  directly. They use `src/platform` (back button, exit, platform name). Network
  access stays in `src/online`. Android and iOS must behave the same, so add a
  test in `src/platform` for every new device feature.
- **Floor dependencies.** A topic may only depend on topics on its own floor or
  lower floors. `npm run validate:content` enforces this and runs in CI.
- **Content is data.** Knowledge content lives in `content/`, never in
  application code. Every object has a stable id that is never reused.
- **User data is separate.** Notes, bookmarks and other personal data never
  change library content, and an update never silently deletes them.
- **Design tokens only.** Colours, font sizes, spacing, radii, tap sizes and motion come from
  `src/styles/tokens.css`. Component styles live in `src/styles/components/*.css` and use
  `var(--...)`: no hex colour, no off-scale font size and no raw radius outside the tokens.
  `tests/tokens.test.ts` fails the build when one slips in, when a colour token has no dark
  value, or when a text or control colour drops below 4.5:1 (text) or 3:1 (shapes) in either
  mode. A new colour token needs both a light and a dark value, or a `--fixed-` name if it
  is meant to stay the same in both modes. Chart colours must pass the dataviz
  `validate_palette.js` check; the values and results are recorded beside them in
  `tokens.css`.
- **Licensing.** Every book, illustration and map records its source and licence.
  Use original, public-domain or openly licensed material only.

## Documentation

- A user-visible change updates `docs/user-guide.md` and adds an entry under
  _Unreleased_ in `CHANGELOG.md`.
- An architecture change updates `ARCHITECTURE.md`.
- Every milestone updates `DEVELOPMENT.md` (decisions, features, known issues,
  coverage, test results, next milestone).
- A process change updates this file.

## Security

Do not commit tokens, passwords, keystores or personal data. If one is committed
by mistake, revoke it first, then remove it from the history.
