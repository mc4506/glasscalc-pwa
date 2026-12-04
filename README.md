# Glass Calculator (offline web app)

Static files only: no server needed. The solver runs in the browser (solver.js).

Test on your computer:  python3 -m http.server 8000   then open http://localhost:8000
Install on iPhone: host these files over HTTPS (GitHub Pages, Netlify, Cloudflare Pages), open the
URL in Safari, tap Share > Add to Home Screen. After the first load it works offline.
When you change a file, bump CACHE in sw.js (e.g. glasscalc-v2).
