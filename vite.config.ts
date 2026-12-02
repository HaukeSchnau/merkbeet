import { Preset } from "@schnau/oxlint";
import { defineConfig } from "vite-plus";

/** Der Code, der auf den Geräten und im Browser läuft. */
const app = ["App.tsx", "index.ts", "src/**"];

export default defineConfig({
  fmt: {
    sortPackageJson: {},
  },
  lint: {
    extends: [Preset.base(), Preset.react({ files: app }), Preset.expo({ files: app })],
    ignorePatterns: [
      ...Preset.ignorePatterns,
      // Der Alchemy-Stack ist ein eigenes Paket, mit Abhängigkeiten, die hier nicht installiert sind.
      "deploy",
    ],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      // Gesture Handler richtet sich beim Import im Einstiegspunkt ein.
      "import/no-unassigned-import": ["error", { allow: ["react-native-gesture-handler"] }],

      // Gesture Handler und Skia bauen mit großgeschriebenen Fabriken (`Gesture.Pan()`,
      // `Skia.XYWHRect()`), die sie für als Funktion aufgerufene Komponenten hält. 8 Funde.
      // https://oxc.rs/docs/guide/usage/linter/rules/react/capitalized-calls.html
      "react/capitalized-calls": "off",
    },
    overrides: [
      {
        // Metro löst `#/`-Importe nur über den genauen Pfad auf (metro-resolver
        // PackageImportsResolve.js), also tragen sie ihre Endung wie im übrigen Repo. Ohne Endung
        // bleiben nur die Importe von Modulen mit `.web.ts`-Zwilling.
        files: app,
        rules: {
          "import/extensions": [
            "error",
            "always",
            { ignorePackages: true, checkTypeImports: true },
          ],
        },
      },
      {
        // Die Regel setzt Effect Atom und den React Compiler voraus, Merkbeet hat keins von beiden:
        // Zustand und Sync liegen in `useState`, `useEffect` und `useRef` (useGarden.ts), und ohne
        // Compiler halten `useMemo` und `useCallback` die Skia-Bilder und Gesten stabil. 65 Funde.
        files: app,
        rules: { "schnau/no-ad-hoc-state-or-effects": "off" },
      },
      {
        // Der gespeicherte Garten (persistence.ts), die SQLite-Zeilen (store.ts) und die
        // Sync-Antworten (client.ts, server.test.ts) werden nach Prüfungen von Hand gecastet, und
        // die Diagnose tastet Browser-Globals ab. Sie mit Effect Schema zu dekodieren, schreibt diese
        // Grenzen neu und ersetzt zod in server/schema.ts gleich mit. 12 Casts und 5 `typeof`.
        files: [
          "server/server.test.ts",
          "server/store.ts",
          "src/state/persistence.ts",
          "src/sync/client.ts",
          "src/ui/DiagnosticsScreen.tsx",
        ],
        rules: {
          "anti-slop/no-runtime-typeof": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
      {
        // Das Skia-Paket bringt seine Deklarationen doppelt mit, und die CanvasKit-API der Vorschau
        // ist die commonjs-Kopie; der Cast über `unknown` verbindet beide. 2 Funde.
        files: ["scripts/preview/skia-node.ts"],
        rules: {
          "anti-slop/no-chained-type-assertions": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
      {
        // Zwei Effekte setzen Zustand zurück, wenn sich ihre Eingabe ändert: die abgelegte Pflanze,
        // sobald sie angekommen ist, und die Felder der Pflanzenkarte, wenn sie eine andere Pflanze
        // zeigt. Das ins Rendern oder in ein Remount per key zu verlegen, ändert die Gesten und das
        // Sheet. 2 Funde.
        files: ["src/ui/PlantSheet.tsx", "src/view/GardenCanvas.tsx"],
        rules: { "react/set-state-in-effect": "off" },
      },
      {
        // Die zusätzlichen Abhängigkeiten sind Auslöser: jede neue eigene Änderung startet die
        // Wartezeit vor dem Senden neu (useGarden.ts), und die Pflanzenkarte zieht ihre Felder nach,
        // sobald sich die Pflanze ändert (PlantSheet.tsx). 2 Funde.
        files: ["src/state/useGarden.ts", "src/ui/PlantSheet.tsx"],
        rules: { "react/exhaustive-effect-dependencies": "off" },
      },
      {
        // Die Felder der Pflanzenkarte sind Native State von @expo/ui. Dessen Web-Polyfill kennt nur
        // `.value`, nicht das `set()`, das die Regel will, und Merkbeet läuft auch im Browser. 5 Funde.
        files: ["src/ui/PlantSheet.tsx"],
        rules: { "react/immutability": "off" },
      },
      {
        // Die Skia-Probe fängt Fehler um ihre Leinwand absichtlich mit try/catch, damit ein Absturz
        // als Befund erscheint. Die Regel hat recht, dass Fehler beim Rendern daran vorbeigehen; eine
        // eigene Error Boundary ist ein Folgeschritt. 2 Funde.
        files: ["src/ui/SkiaProbe.tsx"],
        rules: { "react/error-boundaries": "off" },
      },
    ],
  },
});
