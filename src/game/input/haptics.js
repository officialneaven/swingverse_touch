// A short vibration under the thumb when an action button takes a press,
// where the device can do it. Off on a phone or tablet (the lighter
// default), on elsewhere, unless chosen in this browser; never with reduced
// motion asked for.
const key = 'swing-haptics'
const coarse = () => { try { return typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches } catch { return false } }
// Milliseconds for each button: a tick, and a firmer one for a jump.
export const PULSE = {grip:10, jump:16, dive:10}

export function haptics({device=()=>navigator, calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches,
  storage=()=>localStorage}={}) {
  let on = !coarse(), able = false
  try { able = typeof device().vibrate === 'function' } catch { /* No such device. */ }
  try {
    const saved = storage().getItem(key)
    if (saved === 'on') on = true
    else if (saved === 'off') on = false
  } catch { /* Storage unavailable. This page only. */ }
  return {
    get on() { return on },
    get able() { return able },
    set(value) {
      on = !!value
      try {
        if (on && !coarse()) storage().removeItem(key)
        else storage().setItem(key,on ? 'on' : 'off')
      } catch { /* This page only. */ }
    },
    // A pulse for a press of `role`. Says whether one was asked for.
    tap(role) {
      if (!able || !on || !PULSE[role]) return false
      try {
        if (calm()) return false
        device().vibrate(PULSE[role])
      } catch { return false }
      return true
    }
  }
}
