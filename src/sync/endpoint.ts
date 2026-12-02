import { Platform } from "react-native";

import { SERVER_OVERRIDE } from "#/env.ts";

/**
 * Wo der Sync-Dienst liegt. Im Browser liefert der Dienst den Web-Client selbst aus, also genügen
 * relative Pfade: kein CORS, und die App läuft auch unter einem anderen Namen. Native braucht eine
 * absolute Adresse. `EXPO_PUBLIC_MERKBEET_SERVER` überschreibt beides.
 */
export const SERVER_BASE =
  SERVER_OVERRIDE ?? (Platform.OS === "web" ? "" : "https://merkbeet.schnau.dev");

/** Macht aus dem synchronisierten `photoUri` eine ladbare Adresse. */
export const resolvePhotoUri = (photoUri: string): string =>
  photoUri.startsWith("/api/photos/") ? `${SERVER_BASE}${photoUri}` : photoUri;
