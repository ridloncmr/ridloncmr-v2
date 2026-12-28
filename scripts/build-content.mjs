import { buildContent, OUTPUT } from './content.mjs';

try {
  buildContent();
  console.log(`Wrote ${OUTPUT}`);
} catch (error) {
  console.error(`Content error: ${error.message}`);
  process.exit(1);
}
