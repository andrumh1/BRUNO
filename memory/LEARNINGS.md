# Learnings
- 2026-12-15 · Si en Preview faltan iconos SVG, carruseles salen vacíos o `<select>` sin opciones pero el build de producción está bien: es el plugin `frontend/plugins/visual-edits/babel-metadata-plugin.js` (span display:contents en expresiones dinámicas). Ya está desactivado; tras tocar el plugin: `rm -rf frontend/node_modules/.cache && sudo supervisorctl restart frontend`.
- /mall (three.js) congela Chromium headless con SwiftShader: para inspeccionar la UI, inyectar `requestAnimationFrame = cb => setTimeout(cb, 1500)` antes de navegar.
