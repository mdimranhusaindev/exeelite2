// Runs after "vite build": copies the images + privacy page into dist/
// and creates the Netlify function folder from netlify-function.js.
const fs = require('fs');
const path = require('path');
const root = __dirname;
const dist = path.join(root, 'dist');
for (const f of fs.readdirSync(root)) {
  if (f.endsWith('.webp') || f === 'privacy.html') fs.copyFileSync(path.join(root, f), path.join(dist, f));
}
const fnDir = path.join(root, 'netlify', 'functions');
fs.mkdirSync(fnDir, { recursive: true });
fs.copyFileSync(path.join(root, 'netlify-function.js'), path.join(fnDir, 'server.js'));
console.log('postbuild: images, privacy page and function ready');
