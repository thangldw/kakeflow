/** The bytes in a base64 data URL. Not with fetch(): the app's security policy does not let it read data URLs. */
export function dataUrlBytes(dataUrl: string): Uint8Array {
  const separator = dataUrl.indexOf(',')
  if (separator < 0 || !dataUrl.slice(0, separator).endsWith(';base64')) throw new Error('capture source data URL')
  const decoded = globalThis.atob(dataUrl.slice(separator + 1))
  const bytes = new Uint8Array(decoded.length)
  for (let index = 0; index < decoded.length; index += 1) bytes[index] = decoded.charCodeAt(index)
  return bytes
}
