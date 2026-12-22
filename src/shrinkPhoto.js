const MAX_SIDE_PX = 2048

// A phone photo re-encoded as a JPEG small enough to upload and view quickly.
// Drawing it to a canvas also applies the camera's rotation and leaves the
// location and other metadata behind. Throws if the browser can't read the file.
export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) throw new Error('The photo could not be encoded.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}
