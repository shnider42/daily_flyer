// MediaPipe runs entirely on this origin. The only input is a local video frame.
const assets = new URL('./vendor/', import.meta.url)
async function createModel(maxPlayers, wide) {
  const { FilesetResolver, PoseLandmarker } = await import(new URL('vision_bundle.mjs', assets))
  const wasm = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href)
  return PoseLandmarker.createFromOptions(wasm, {
    baseOptions: { modelAssetPath: new URL('pose.task', assets).href, delegate: 'CPU' },
    runningMode: wide ? 'IMAGE' : 'VIDEO',
    numPoses: maxPlayers,
    minPoseDetectionConfidence: 0.38,
    minPosePresenceConfidence: 0.38,
    minTrackingConfidence: 0.42,
    outputSegmentationMasks: false,
  })
}

export function waitFor(video, event, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clear()
      reject(new DOMException('Stopped', 'AbortError'))
    }
    const error = () => {
      clear()
      reject(new Error('This frame could not be decoded. Try an H.264 MP4 or WebM.'))
    }
    const ok = () => {
      clear()
      resolve()
    }
    const clear = () => {
      clearTimeout(timeout)
      video.removeEventListener(event, ok)
      video.removeEventListener('error', error)
      signal?.removeEventListener('abort', cancel)
    }
    const timeout = setTimeout(error, 20000)
    video.addEventListener(event, ok)
    video.addEventListener('error', error)
    signal?.addEventListener('abort', cancel)
    if (signal?.aborted) cancel()
  })
}

// Preserve the source timebase even on slow devices. Seeking a paused decoder
// avoids dropping frames during inference or processing duplicate display frames.
export async function scan(video, { signal, fps = 10, maxPlayers = 4, wide = false, onFrame }) {
  const model = await createModel(maxPlayers, wide)
  const canvas = document.createElement('canvas')
  const w = video.videoWidth,
    h = video.videoHeight
  const span = wide ? 0.535 : 1
  const scale = Math.min(span, 960 / Math.max(w, h))
  const offsets = wide ? [0, 1 - span] : [0]
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  const ctx = canvas.getContext('2d', { alpha: false })
  const total = Math.ceil(video.duration * fps - 0.0001)
  try {
    for (let i = 0; i < total; i++) {
      signal?.throwIfAborted()
      const time = i / fps
      if (video.seeking || Math.abs(video.currentTime - time) > 0.0001) {
        const ready = waitFor(video, 'seeked', signal)
        video.currentTime = time
        await ready
      }
      const poses = []
      for (const y of offsets)
        for (const x of offsets) {
          ctx.drawImage(video, x * w, y * h, w * span, h * span, 0, 0, canvas.width, canvas.height)
          const result = wide ? model.detect(canvas) : model.detectForVideo(canvas, Math.round(time * 1000))
          for (const p of result.landmarks) {
            const pose = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map((k) => [
              ((x + p[k].x * span) * w) / h,
              y + p[k].y * span,
              p[k].visibility,
            ])
            poses.push(pose)
          }
        }
      onFrame(time, poses, (i + 1) / total)
    }
  } finally {
    model.close()
  }
}
