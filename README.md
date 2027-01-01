# Seno

A personal money tracker for Android. Record income, expenses, and transfers across wallets, set budgets and goals, keep track of debts, and turn it all into Excel reports with charts.

**[Try it in your browser](https://aredents.github.io/seno/)**, then tap the gear, **Data**, **Load sample data**. Reminders, automatic backup, app lock, and in-app updates need the Android app.

Your data stays on your phone, with no account and no server. The app contacts GitHub at most once a day to look for a new version, sends none of your records, and you can turn that off. If Android’s phone backup is on, a copy may go to your Google account. Backup and Excel files are not encrypted. Available in English, Bahasa Indonesia, and 日本語. Amounts are in Rupiah.

## About app

![Transactions in the app, then as an Excel report with charts](docs/export-transactions.png)

![Budgets in the app, then as an Excel report with a chart](docs/export-budget.png)

![Home, history, charts, monthly recap, and more](docs/screens.png)

- Multiple wallets, categories, and Must / Need / Want labels
- One-tap shortcuts and scheduled transactions
- Search and filter past transactions
- Budgets, savings goals, debts and loans
- Daily, budget, backup, and due date reminders
- Category charts with month-to-month comparison
- A monthly recap you can save as an image
- Excel dashboard reports and import
- JSON backup, by hand or automatically to a folder you choose, with undo for restore and import
- Transfer fees, hidden balances, app lock, and a home screen shortcut
- In-app updates: a once-a-day check you can turn off, then download, verify, and install

## Install

Current version: **1.3.0**. Requires Android 7.0 or newer.

1. Open [Releases](../../releases/latest) and download `seno-1.3.0.apk`.
2. Open the file on your phone and allow installation from that source.

From version 1.3.0 the app offers new versions itself: tap **Update**, and allow Seno to install apps when Android asks. Coming from an older version, install the APK by hand this one time, over the old app. Either way, save a JSON backup first, and do not uninstall, because that deletes your data.

## Structure

| Path | What is in it |
| --- | --- |
| `packages/core/` | The engine (`@seno/core`): money rules, schedules, backup, Excel reports, translations. Plain TypeScript, no UI. |
| `src/` | The app screens (React). Database access is in `src/db.ts`; the schema is in `packages/core/src/schema.ts`. |
| `tests/` | Browser tests for recording, transferring, and restoring. |
| `android/` | The Capacitor Android project, with small Java plugins for saving files, reminders, and updates. |
| `scripts/` | Version check and release steps used by the workflow. |
| `docs/` | Images used in this file. |
| `.github/workflows/` | `ci.yml` tests every change. On `main` it also updates Pages and Packages, and releases a new version. |
| `Dockerfile` | The build environment published to Packages. |

## Development

The image in [Packages](../../packages) has JDK, Node, the Android SDK, every dependency, and the engine. It runs on x86-64. Replace `OWNER/REPO` with this repository's path in lowercase.

```sh
docker pull ghcr.io/OWNER/REPO:1.3.0
```

Build a debug APK from your local source:

```sh
docker run --rm \
  -v "$PWD/src:/seno/src" -v "$PWD/packages:/seno/packages" -v "$PWD/out:/out" \
  ghcr.io/OWNER/REPO:1.3.0 \
  sh -c "npm run apk && cp android/app/build/outputs/apk/debug/app-debug.apk /out/"
```

Without Docker you need Node 24, JDK 21, and Android SDK 36, then `npm ci && npm run apk`.

Run the tests (the second command needs a build first, and Chromium once):

```sh
npm test
npm run build && npx playwright install chromium && npm run test:e2e
```

A debug build installs as a separate app, **Seno Dev**, with its own data. It does not replace Seno.

## Disclaimer

This is a vibe-coded project: it was built with AI assistance. It comes with no warranty, so keep your own backups. To use the app, install it from [Releases](../../releases). To build on it, start from [Packages](../../packages).

## License

[MIT](LICENSE)
