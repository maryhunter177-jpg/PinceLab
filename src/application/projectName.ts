export function projectStem(filename: string) {
  return filename.replace(/\.pincelab$/i, '')
}

// Windows limits each filename component to 255 UTF-16 units including the extension.
export function validProjectName(name: string) {
  return (
    name.length > 0 &&
    name.length + '.pincelab'.length <= 255 &&
    !name.startsWith('.') &&
    !/[. ]$/.test(name) &&
    !/[<>:"/\\|?*]/.test(name) &&
    !Array.from(name).some((c) => c.charCodeAt(0) < 32) &&
    !/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(name)
  )
}
