/**
 * Requests fresh high-accuracy browser location using watchPosition sampling
 * (picks the tightest GPS accuracy reading without stale cached coords) and falls back
 * to standard Wi-Fi/network positioning if hardware GPS times out or is unavailable.
 */
export function requestDeviceLocation(
  onSuccess: (pos: GeolocationPosition) => void,
  onError: (err: GeolocationPositionError) => void
): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return
  }

  let finished = false
  let bestPos: GeolocationPosition | null = null
  let watchId: number | null = null
  let sampleTimer: ReturnType<typeof setTimeout> | null = null

  const cleanup = () => {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId)
      watchId = null
    }
    if (sampleTimer !== null) {
      clearTimeout(sampleTimer)
      sampleTimer = null
    }
  }

  const settleSuccess = (pos: GeolocationPosition) => {
    if (finished) return
    finished = true
    cleanup()
    onSuccess(pos)
  }

  const fallbackLowAccuracy = () => {
    navigator.geolocation.getCurrentPosition(
      (pos) => settleSuccess(pos),
      (err) => {
        if (finished) return
        finished = true
        cleanup()
        onError(err)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 }
    )
  }

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (!bestPos || (pos.coords.accuracy || 9999) < (bestPos.coords.accuracy || 9999)) {
        bestPos = pos
      }
      // Accept immediately once precision is <= 40m
      if ((pos.coords.accuracy || 9999) <= 40) {
        settleSuccess(pos)
      }
    },
    (err) => {
      if (finished) return
      if (err.code === 1) {
        finished = true
        cleanup()
        onError(err)
        return
      }
      if (bestPos) {
        settleSuccess(bestPos)
        return
      }
      cleanup()
      fallbackLowAccuracy()
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
  )

  // Return best high-accuracy reading collected within 3.5s or fall back cleanly
  sampleTimer = setTimeout(() => {
    if (finished) return
    if (bestPos) {
      settleSuccess(bestPos)
    } else {
      cleanup()
      fallbackLowAccuracy()
    }
  }, 3500)
}
