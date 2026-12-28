# Seno

A personal money tracker for Android. Record income, expenses, and transfers across wallets, set budgets and goals, keep track of debts, and turn it all into Excel reports with charts.

Your data stays on your phone. No account, no server. Available in English, Bahasa Indonesia, and 日本語. Amounts are in Rupiah.

## About app

![Transactions in the app, then as an Excel report with charts](docs/export-transactions.png)

![Budgets in the app, then as an Excel report with a chart](docs/export-budget.png)

![Home, new entry, charts, and more](docs/screens.png)

- Multiple wallets, categories, and Must / Need / Want labels
- One-tap shortcuts and scheduled transactions
- Search and filter past transactions
- Budgets, savings goals, debts and loans
- Daily, budget, and backup reminders
- Excel reports and import, plus JSON backup and restore

## Install

Current version: **1.0.0**. Requires Android 7.0 or newer.

1. Open [Releases](../../releases/latest) and download `seno-1.0.0.apk`.
2. Open the file on your phone and allow installation from that source.

## Structure

| Path | What is in it |
| --- | --- |
| `packages/core/` | The engine (`@seno/core`): money rules, schedules, backup, Excel reports, translations. Plain TypeScript, no UI. |
| `src/` | The app screens (React). Database access is in `src/db.ts`. |
| `android/` | The Capacitor Android project, with small Java plugins for saving files and reminders. |
| `docs/` | Images used in this file. |
| `.github/workflows/` | `build.yml` builds an APK on every push. `release.yml` publishes a release. |
| `Dockerfile` | The build environment published to Packages. |

## Development

The image in [Packages](../../packages) has JDK, Node, the Android SDK, every dependency, and the engine. It runs on x86-64. Replace `OWNER/REPO` with this repository's path in lowercase.

```sh
docker pull ghcr.io/OWNER/REPO:1.0.0
```

Build a debug APK from your local source:

```sh
docker run --rm \
  -v "$PWD/src:/seno/src" -v "$PWD/packages:/seno/packages" -v "$PWD/out:/out" \
  ghcr.io/OWNER/REPO:1.0.0 \
  sh -c "npm run apk && cp android/app/build/outputs/apk/debug/app-debug.apk /out/"
```

Without Docker you need Node 24, JDK 21, and Android SDK 36, then `npm ci && npm run apk`.

A debug APK cannot be installed over a release, because the signing keys differ.

### Releasing

1. Add the repository secrets `SENO_KEYSTORE_BASE64` and `SENO_KEYSTORE_PASSWORD` (key alias `seno`).
2. Set the new version in `package.json` and `packages/core/package.json`, then run `npm install`.
3. Update the version in this file.
4. Run the **Release** workflow from the Actions tab.

## Disclaimer

This is a vibe-coded project: it was built with AI assistance. It comes with no warranty, so keep your own backups. To use the app, install it from [Releases](../../releases). To build on it, start from [Packages](../../packages).

## License

[MIT](LICENSE)
