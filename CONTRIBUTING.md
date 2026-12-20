# Contributing to PlayGloss

Thanks for helping improve PlayGloss. Bug reports, corrections to vocabulary and questions, documentation, and code changes are all welcome. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) when participating in the project.

## Report a bug

Search [GitHub Issues](https://github.com/AlexMCxofficial/playgloss/issues) first. If someone has reported the same bug, add any new details to that issue. Otherwise, open a new issue with a short title and include what you know.

- The PlayGloss version, operating system, and whether you used the website or an installed app. For the website, include the browser and its version.
- The steps to reproduce the bug, what you expected, and what happened instead.
- The game mode and any relevant settings. For multiplayer, mention whether you were hosting or joining and whether the room used LAN, the shared Internet relay, or custom Internet hosting.
- For a question or vocabulary error, include the subject, difficulty, prompt, and answer choices if you have them. Explain which answer is wrong or ambiguous.
- If a screenshot or log helps, remove invite links, QR codes, passwords, and personal information before posting it.

For a suspected security vulnerability, use the private reporting route in the [Security Policy](SECURITY.md).

## Run PlayGloss locally

If you plan to submit a pull request, fork [PlayGloss on GitHub](https://github.com/AlexMCxofficial/playgloss) and clone your fork. To try the game locally, you can also download the source and extract it.

### Web app

Install Python 3. From the repository root, start a local server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
```

On Windows, use `py -3` in place of `python3` if you use the Python launcher. Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in your browser. The web app can run directly from source. Press **Ctrl+C** in the terminal to stop the server.

### Desktop app

Install Node.js 24, Rust, and the system dependencies for your platform. From the repository root, run the commands below. See the [native app build guide](native/README.md) for platform setup.

```sh
cd native
npm ci
npm run dev
```

For local multiplayer setup, see [the online play guide](online/README.md#test-locally-or-run-your-own-node-server). To check native LAN hosting, use the installed app or the desktop development build as the host.

## Submit a pull request

1. For a larger feature or change to game rules, open an issue first so contributors can discuss the approach. Small fixes and documentation corrections can go straight to a PR.
2. Create a branch from `main` in your fork. Keep the PR focused on one change and add a regression test if it would help catch the same bug again.
3. Run `npm test` from the repository root with Node.js 24. If your change affects release versions or packaging, also run `npm run check-version`. Try the affected workflow in the browser or native app as appropriate. For a multiplayer fix, check both the host and guest views.
4. Push your branch to your fork and open a pull request against PlayGloss `main`. Explain what changed and why, link the relevant issue, and list the checks you ran and any platforms you could not test. Include screenshots for visible changes when helpful. If you used an AI tool, say so in the PR description.
