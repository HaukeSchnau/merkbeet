// babel-preset-expo setzt beide Werte beim Bauen ein, deshalb stehen sie als `process.env.NAME` da.

/** Überschreibt die Adresse des Sync-Dienstes, etwa damit eine Vorschau den echten Server nutzt. */
export const SERVER_OVERRIDE = process.env.EXPO_PUBLIC_MERKBEET_SERVER;

/** Der Basispfad aus `experiments.baseUrl`. */
export const BASE_URL = process.env.EXPO_BASE_URL ?? "";
