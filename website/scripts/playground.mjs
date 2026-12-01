// Builds the example for web into public/playground: the live demos of the site.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const website = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { status } = spawnSync('npx expo export -p web --output-dir ../website/public/playground', {
  cwd: path.resolve(website, '..', 'example'),
  env: { ...process.env, EXPO_BASE_URL: '/expo-stt/playground' },
  shell: true,
  stdio: 'inherit',
});
process.exit(status ?? 1);
