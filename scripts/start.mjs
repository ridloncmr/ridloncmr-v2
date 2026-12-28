// `ng serve`, plus a rebuild of the content whenever a file in content/ changes
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { buildContent } from './content.mjs';

function rebuild() {
  try {
    buildContent();
  } catch (error) {
    // Keep serving the last good version while the file gets fixed
    console.error(`Content error: ${error.message}`);
  }
}

rebuild();
let timer;
watch('content', { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(rebuild, 100);
});

const args = ['node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2)];
spawn(process.execPath, args, { stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));
