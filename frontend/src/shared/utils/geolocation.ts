/**
 * Requests browser geolocation with automatic fallback from high-accuracy hardware GPS
 * to standard Wi-Fi/network positioning when laptops or indoor devices time out.
 */
export function requestDeviceLocation(
  onSuccess: (pos: GeolocationPosition) => void,
  onError: (err: GeolocationPositionError) => void
): void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return
  }

  navigator.geolocation.getCurrentPosition(
    onSuccess,
    (err) => {
      // Do not retry if the user explicitly denied permission (code 1)
      if (err.code === 1) {
        onError(err)
        return
      }
      navigator.geolocation.getCurrentPosition(onSuccess, onError, {
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 60000,
      })
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
  )
}
