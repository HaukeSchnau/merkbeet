import { file } from "bun";

/** Einstellungen kommen aus der Umgebung, damit das Nix-Modul sie setzen kann. */
export interface ServerConfig {
  /** Adresse, auf der gelauscht wird; hinter Caddy ist das localhost. */
  hostname: string;
  port: number;
  /** Verzeichnis für Datenbank und Fotos. */
  stateDir: string;
  /** Der exportierte Web-Client; wird unter / ausgeliefert. */
  webDir: string;
  /** Gemeinsamer Zugangscode für die Familie. */
  passcode: string;
}

/** Ein Wert oder der Grund, warum der Dienst ohne ihn nicht starten kann. */
type Loaded<T> = { ok: true; value: T } | { ok: false; problem: string };

/**
 * Der Code wird bevorzugt aus einer Datei gelesen, damit er als sops-Secret
 * nie in der Prozessumgebung oder im Nix-Store landet.
 */
const readPasscode = async (): Promise<Loaded<string>> => {
  const path = process.env.MERKBEET_PASSCODE_FILE;

  if (path) {
    const contents = (await file(path).text()).trim();

    return contents ? { ok: true, value: contents } : { ok: false, problem: `${path} ist leer` };
  }

  const passcode = process.env.MERKBEET_PASSCODE;

  return passcode
    ? { ok: true, value: passcode }
    : { ok: false, problem: "MERKBEET_PASSCODE oder MERKBEET_PASSCODE_FILE fehlt" };
};

export const loadConfig = async (): Promise<Loaded<ServerConfig>> => {
  const passcode = await readPasscode();

  if (!passcode.ok) return passcode;

  return {
    ok: true,
    value: {
      hostname: process.env.MERKBEET_HOST ?? "127.0.0.1",
      port: Number(process.env.MERKBEET_PORT ?? 8787),
      // Eine ausdrücklich gesetzte Variable gewinnt gegen systemds STATE_DIRECTORY. Sonst schreibt
      // ein Testlauf in das Zustandsverzeichnis des Dienstes, unter dem er gerade zufällig läuft.
      stateDir: process.env.MERKBEET_STATE_DIR ?? process.env.STATE_DIRECTORY ?? ".state",
      webDir: process.env.MERKBEET_WEB_DIR ?? "dist",
      passcode: passcode.value,
    },
  };
};
