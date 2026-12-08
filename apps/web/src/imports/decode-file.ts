/**
 * A bank file's text. It is read as UTF-8, and a byte order mark is dropped. A file that is not
 * valid UTF-8 is read as Windows-1252 instead, which older bank exports use for accents.
 */
export function decodeFile(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
