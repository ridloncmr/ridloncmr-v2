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

The terminal and the GUI read from the same content tree, `src/assets/data/content-data.json`. `ContentService` loads it once, swaps in any long text stored in TypeScript files, and exposes the result as a signal.

| Path | What's there |
|------|--------------|
| `src/assets/data/content-data.json` | The file system: folders, files, links, images |
| `src/app/data/` | Long text, such as stories and the intro |
| `src/app/core/command-data.ts` | Terminal commands |
| `src/app/components/terminal/` | Terminal UI (`/`) |
| `src/app/components/gui/` | GUI pages (`/ridloncmr`, `/projects`, `/stories`, `/contact`) |
| `src/app/components/programs/` | Programs you can `run` |

## Commands

| Command | What it does |
|---------|--------------|
| `help` | List commands |
| `dir` | List the current folder (dates and sizes are made up) |
| `cd <folder>`, `cd ..` | Change folder |
| `open <file>` | Print a file, or open a link in a new tab |
| `run <program.exe>` | Run a program from any folder; `hacker.exe` is the only one |
| `glitch on`, `glitch off` | Turn the glitch effects on or off |
| `cls` | Clear the screen |
| `gui` | Switch to the GUI |

Tab completes folder, file and program names. Ctrl+C exits a program.

## Adding content

Short text can go straight into `content-data.json`:

```json
{
  "id": "go-dragons",
  "fileName": "Go-Dragons.txt",
  "type": "file",
  "content": "Go Dragons!"
}
```

For anything longer, such as a story:

1. Create a file in `src/app/data/stories/` (or `intro-data/`) that exports a string:

   ```ts
   export const MyStory: string = `
   It was a dark and stormy night...
   `;
   ```

2. Export it from `src/app/data/content-index.ts`:

   ```ts
   export { MyStory } from './stories/my-story';
   ```

3. Add a node to `content-data.json`. `contentKey` must match the exported name exactly:

   ```json
   {
     "id": "my-story",
     "fileName": "MyStory.txt",
     "guiName": "My Story",
     "type": "file",
     "contentKey": "MyStory"
   }
   ```

### Node fields

Defined in `src/app/core/models/file-node.model.ts`.

| Field | Required | Meaning |
|-------|----------|---------|
| `id` | yes | Used by `cd`, and in article URLs (`/article/:id`) |
| `fileName` | yes | Name shown in the terminal. No spaces in file names, or `open` can't find them |
| `type` | yes | `directory`, `file`, `executable` or `image` |
| `guiName` | no | Title shown in the GUI |
| `children` | no | Contents of a directory |
| `content` | no | Inline text, link or image path |
| `contentKey` | no | Name of an export in `content-index.ts`; replaces `content` |
| `isUrl` | no | Marks `content` as a link. Include `https://` or `mailto:` |
| `tags` | no | Skill tags shown on GUI cards |

In a folder shown as a GUI card, children with the ids `title` and `subtitle` become the card's heading.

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
3. Add its name to `validPrograms` in the `run` command.
4. Add an `executable` node to `content-data.json` so it shows up in `dir`.
