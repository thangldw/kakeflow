/** iPhones save HEIC, which the text reader does not know; the system's own decoder turns it into JPEG. */
export async function readablePhoto(file: File): Promise<File> {
  if (!/\.hei[cf]$/i.test(file.name) && !/^image\/hei[cf]$/i.test(file.type)) return file
  try {
    const url = URL.createObjectURL(new Blob([file], { type: 'image/heic' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      return blob ? new File([blob], file.name.replace(/\.hei[cf]$/i, '.jpg'), { type: 'image/jpeg', lastModified: file.lastModified }) : file
    } finally { URL.revokeObjectURL(url) }
  } catch { return file }
}
