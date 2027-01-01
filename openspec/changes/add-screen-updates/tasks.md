## 1. Prove it
- [x] 1.1 Swap one screen file underneath the page on a test build on Windows; settings, My List and theme are kept
## 2. Site
- [x] 2.1 `GET /api/app-screens` with the off / owner / staff / everyone levels, and tests
## 3. App
- [x] 3.1 `native/screens.js`: fetch, check, keep, serve, go back; tests for forged, old, wrong-version and broken packages
- [x] 3.2 Ready signal, fallback, the number in Settings and in problem reports
## 4. Tool
- [x] 4.1 `tools/screens.js`: refuses anything outside the screens, runs all tests, signs, sends to the owner level; one more command per wider level
## 5. Go live
- [ ] 5.1 Site part live, then one normal App release
- [ ] 5.2 A first small text change, and a deliberately broken one at owner level to see the fallback work
- [x] 5.3 docs/SCREENS.md
