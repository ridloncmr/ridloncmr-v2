# ridloncmr

My personal site, built as a fake operating system. It boots into a glitchy terminal where you can `cd` around my work history, projects and horror stories. If you'd rather not type, run `gui` for a normal website.

Built with Angular 22 and hosted on Firebase.

## Running it

```sh
npm install
npm start        # dev server at http://localhost:4200
npm test         # unit tests (Vitest)
npm run build    # outputs to dist/ridloncmr
```

To deploy, build first, then run `firebase deploy` (needs the [Firebase CLI](https://firebase.google.com/docs/cli)).

## How it works

Everything you can read on the site is a text file in `content/`. `npm start`, `npm test` and `npm run build` turn that folder into one JSON file, which `ContentService` loads once.

The GUI uses that data as is. The terminal's folders and files are generated from it in `src/app/core/file-system.ts`, so one edit updates both.

| Path | What's there |
|------|--------------|
| `content/` | All the text: intro, jobs, projects, stories and contact links |
| `scripts/content.mjs` | Checks `content/` and builds `src/assets/data/content.json` (not committed) |
| `src/app/core/file-system.ts` | Lays the content out as terminal folders and files |
| `src/app/core/command-data.ts` | Terminal commands |
| `src/app/components/terminal/` | Terminal UI (`/`) |
| `src/app/components/gui/` | GUI pages (`/ridloncmr`, `/projects`, `/stories`, `/contact`, `/design-system`) |
| `src/app/components/programs/` | Programs you can `run` |
| `src/app/design-system/` | Reusable components: button, card, tabs, tags, theme toggle |
| `artwork/` | The designer's original backdrops. The `pattern-*.webp` files are seamless tiles cut from them |
| `src/styles/` | Design tokens, mixins and global styles |

## Commands

| Command | What it does |
|---------|--------------|
| `help` | List commands |
| `dir [folder]`, `ls` | List the current folder (dates are made up, and so are sizes other than text) |
| `cd <folder>`, `cd ..`, `cd \` | Change folder |
| `open <file>`, `cat`, `type` | Print a file, show an image, or open a link in a new tab |
| `run <program.exe>` | Run a program from any folder. `holdem.exe`, `3card.exe`, `blackjack.exe`, `slots.exe`, `jacks.exe`, `deuces.exe` and `keno.exe` need administrator privileges. `casino.exe` needs a little more than that. Any program also runs by its name alone, like `holdem` |
| `glitch on`, `glitch off` | Turn the glitch effects on or off |
| `theme light`, `theme dark`, `theme system` | Change the color theme |
| `cls`, `clear` | Clear the screen |
| `history` | List earlier commands |
| `echo <text>`, `date`, `whoami` | What you'd expect |
| `sudo <command>` | Run a command as an administrator, once you find the password |
| `gui`, `exit` | Switch to the GUI |

Tab and Shift+Tab cycle through matching commands, folders, files and programs. The up and down arrows recall earlier commands. Names in a listing can be clicked. Folders and files can be paths, like `../stories` or `projects\ideas`. Ctrl+C abandons a line or exits a program, and Ctrl+L clears the screen.

## Styling and themes

The live reference is the **Design** page (`/design-system`).

Components use the tokens in `src/styles/_tokens.scss`, never raw colors. Two attributes pick the values, and they work on any element:

- `data-theme="light"` or `"dark"`. `ThemeService` sets it on `<html>`. It's dark until the visitor chooses. `theme system` follows their device.
- `data-surface="terminal"` for the terminal look. Everything else is the GUI.

Text is Roboto, with Roboto Mono for page headings and code. Both are bundled from npm. The terminal uses Lucida Console, or Monaco on a Mac, from the visitor's device. Body text is inherited from `body`; for anything else use a role mixin from `src/styles/_mixins.scss` rather than setting a size and weight yourself: `type-heading`, `type-subheading`, `type-title` or `type-small`.

GUI pages are stacks of `.page-section` bands (`src/styles/_layout.scss`). Add `backdrop-page`, `backdrop-sloth` or `backdrop-photo` to make a band a parallax window onto that artwork. Browsers without scroll-driven animations still get the fixed backdrop, and reduced motion turns the movement off.

To use the mixins in a component's SCSS, add `@use 'mixins' as *;`. To list a new token on the Design page, add it to `design-tokens.ts`.

## Adding content

Add or edit a file in `content/`. With `npm start` running, the page reloads when you save. If a file has a mistake, the build stops and tells you which file and what's wrong.

The file's name is its id: `content/stories/my-story.md` is at `/article/my-story`. Labels go at the top between `---` lines, and the text goes below. Put quotes around a label that contains `: ` or starts with a symbol.

### A job

```
---
name: CallRevu
title: Application Architect
dates: Nov 2022 ~ Present
url: https://www.callrevu.com/
logo: CallRevu_Logo.svg
tags: [Angular, .NET, Azure]
---
- What you did
- Something else you did
```

`name`, `title` and `dates` are required. `title` can be a list. Logos go in `src/assets/images/`, and square ones look best. If a logo is too pale for a white card, add `logoLight` with a darker version. Dates can be `Nov 2022 ~ Present`, `2019 ~ 2022` or a single `Nov 2026`. Jobs sort themselves by start date, and cards fold long text, so put the strongest bullets first.

In the terminal the bullets are in `CallRevu.txt`. To split them into several files, put a `## Some-Name.txt` line above each group. The GUI ignores those lines.

Give each position at a company its own file with the same `name`. Each one gets a card, and in the terminal they share one folder, so their `## Some-Name.txt` names can't repeat. Add `folder: Short-Name` if the company's name is too long to type.

Files in `content/community/` use the same format and show under Community.

### A project

```
---
name: PlayBall
subtitle: Recreational league software
order: 1
url: https://playball.gg
logo: playball.svg
---
A sentence or two about it.
```

Only `name` is required. `section` puts it under its own header band, apart from the other projects. `wide: true` makes its card fill a whole row, with a column for each paragraph that starts with a `<b>` name. Contact links in `content/contact/` work the same way, but need a `url` and no text.

### A story

```
---
title: My Story
folder: GlitchVerse
order: 8
---
It was a dark and stormy night...

Blank lines separate paragraphs. <i>Simple HTML</i> works too.
```

Only `title` is required. `folder` gives it a tab on the Stories page and a folder in the terminal. `featured: true` lets the main page pick it for "Have you read?". Long pieces can use `<h2>` to `<h5>` for headings. For a screenplay, wrap it in `<div class="script">` and give each `<p>` a class of `scene`, `cue`, `paren`, `line` or `transition`; action needs none. See `content/stories/yeast-of-eden-pilot-scene.md`.

Files to download go in `src/assets/docs/`. Link to them as `/assets/docs/file.pdf`.

Entries without an `order` go last. To rename the terminal files, add `files:` with `logo`, `url` or `text` under it, as in `content/projects/terminal-app.md`.

## Adding a command

Add an object to `COMMANDS` in `src/app/core/command-data.ts`. It shows up in `help` automatically.

```ts
{
  name: 'hello',
  description: 'Says hello',
  usage: 'hello',
  execute: (args, service) => {
    service.print('Hello!');
  },
},
```

`service.print` sanitizes any HTML you give it. An optional `autoComplete` function supplies the Tab suggestions.

## Adding a program

1. Create a component in `src/app/components/programs/` that extends `BaseProgramComponent`.
2. Add it to `PROGRAMS` in `program-loader.component.ts`.
3. Add its name to `PROGRAMS` in `src/app/core/command-data.ts`.
4. Add an `executable` node to `buildFileSystem` in `src/app/core/file-system.ts` so it shows up in `dir`.

### Casino games

A casino game gives its rules to a `CasinoSession` and puts its table in an `app-casino-shell`. On its own it keeps its own chips and scores.

`casino.exe` (`src/app/components/programs/casino-program/`) runs the same components on one shared bankroll. It provides a `CasinoSeat`, and any session that finds one uses it for its chips, power-ups and way out. To add a game to the floor, add it to `TABLES` in `tables.ts` and `GAMES` in `casino-program.component.ts`, and give it a spot on all three maps in `floor-map.ts`. Power-ups are in `perks.ts`. Titles are in `titles.ts`, each with how to earn it and how it changes a night, and `casino-run.ts` applies those rules. Everything anyone says is in `flavor.ts`.

Trinkets last all night and break a rule each. They're listed in `trinkets.ts`, and `finishRound` in `casino-run.ts` applies them, in an order that matters. Ask `copies(run, id)` whether one is in effect: it returns 2 next to a Photocopy, so nothing else has to know about that one. `encounters.ts` decides who has something for you on the floor, or in the bathroom (the unmarked door in the left wall), `drawing.ts` holds the drawings at 10 PM, midnight and 2 AM, and `trades.ts` has everything you can do between rounds. Popups all go in an `app-casino-dialog`, which takes over the keyboard while it's open.

Skills last all night too, and cost chips. The three trees are in `skills.ts`, with the prices, what opens each row, and how to buy a point. `finishRound` applies them: ask `rankOf(run, id)` how many points someone has in one. Each tree adds up to one bonus on a win, and the big skills at the bottom get their own. Ask `isHotTable(run, table)` rather than looking at `run.hot`, since ON FIRE makes every table hot.

They're sold in the gift shop (`gift-shop.component.ts`), behind the unmarked door in the bottom wall. Nothing in the game says what that door or the bathroom's is, and the help shouldn't either. The light, the gap and the swinging do that. The shop is a `RoomMap` like the floor, and they share `_room.scss` and `room-walk.ts`.

With `npm start`, you can play as any title. The backtick key shows the news for a title, and Shift with it (`~`) holds a drawing, with the next combination of prize and winner every time.

## Credits

Tux, on the Home Media card, is by Larry Ewing (lewing@isc.tamu.edu) and [The GIMP](https://www.gimp.org/). The [vector version](https://commons.wikimedia.org/wiki/File:Tux.svg) is by Simon Budig and Garrett LeSage.
