import { registerRootComponent } from "expo";
import { Platform } from "react-native";
import "react-native-gesture-handler";

import type { App } from "./App.tsx";
// oxlint-disable-next-line import/extensions -- Metro wählt `skia-loader.web.ts` nur ohne Endung.
import { loadSkia } from "./src/view/skia-loader";

/**
 * App wird bewusst lazy geladen: im Browser darf kein Skia-Modul ausgewertet
 * werden, bevor CanvasKit steht. Native registriert direkt, damit die
 * Root-Komponente sicher vor dem ersten Render bereitsteht.
 */
const mount = () =>
  registerRootComponent(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `require` gibt `any` zurück; der Typimport oben sagt, was kommt.
    (require("./App.tsx") as { App: typeof App }).App,
  );

if (Platform.OS === "web") void loadSkia().then(mount);
else mount();
