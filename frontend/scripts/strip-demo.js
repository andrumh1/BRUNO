// Después de `yarn build`: quita los archivos que solo usa el enlace de demostración (mapa sin conexión),
// para que no entren en la web publicada ni en la app de Google Play. En builds de demo (REACT_APP_DEMO=1) se dejan.
const fs = require("fs");
const path = require("path");
if (process.env.REACT_APP_DEMO === "1") process.exit(0);
const out = process.env.BUILD_PATH || "build";
const dir = path.join(__dirname, "..", out, "demo");
if (fs.existsSync(dir)) { fs.rmSync(dir, { recursive: true, force: true }); console.log(`strip-demo: removed ${path.relative(process.cwd(), dir)}`); }
