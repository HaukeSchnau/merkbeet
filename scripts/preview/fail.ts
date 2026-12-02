/** Beendet das Skript mit einer Meldung, wenn Skia etwas nicht liefert. */
export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
