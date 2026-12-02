import { removeBackground } from '@imgly/background-removal-node';
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [src, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.jpg'))) {
  const blob = await removeBackground(pathToFileURL(path.join(src, f)).href, { model: 'medium', output: { format: 'image/png', quality: 1 } });
  fs.writeFileSync(path.join(out, f.replace('.jpg', '.png')), Buffer.from(await blob.arrayBuffer()));
  console.log('done', f);
}
