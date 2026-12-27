// Free-roam missions: things to do in each city, kept in this browser.
// The tracker sees the game once per physics step (main.js) and tells when a
// mission is done. Nothing leaves the page: progress lives in localStorage
// under one key, a city at a time.
import { places as sunset } from '../routes/places/sunset.js'
import { places as manhattan } from '../routes/places/manhattan.js'

const STORE = 'swing-missions'

// The two cities' own courses, and the time (in seconds) that counts as a
// swift run on each: about the pace the course's own windows call practised.
const FAST = { sunset:90, manhattan:240 }

// The counters kept, by name. `speed` is the fastest reached, the rest add up.
const COUNTERS = ['swings','corners','zips','wall','swim','air','distance','speed']

// Seconds to hundredths as the race's clock writes them: m:ss.cc.
const clock = n => Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')

// Missions every city has. `race` ones finish with the city's own course:
// 'any' once it is finished, 'fast' under the city's time.
const COMMON = [
  {id:'first-line', counter:'swings', goal:1, unit:'line', title:'First Line', text:'Hold Swing and catch a line.'},
  {id:'line-weaver', counter:'swings', goal:20, unit:'lines', title:'Line Weaver', text:'Catch 20 lines.'},
  {id:'corner-artist', counter:'corners', goal:5, unit:'corners', title:'Corner Artist', text:'Whip round a building corner 5 times.'},
  {id:'zip-code', counter:'zips', goal:3, unit:'zips', title:'Zip Code', text:'Jump in mid-air to rope zip 3 times.'},
  {id:'wall-rider', counter:'wall', goal:10, unit:'s', title:'Wall Rider', text:'Run or climb on walls for 10 seconds.'},
  {id:'river-dip', counter:'swim', goal:5, unit:'s', title:'River Dip', text:'Swim for 5 seconds.'},
  {id:'hang-time', counter:'air', goal:20, unit:'s', title:'Hang Time', text:'Spend 20 seconds in free flight.'},
  {id:'blur', counter:'speed', goal:45, unit:'m/s', title:'Blur', text:'Reach a speed of 45 m/s.'},
  {id:'city-miles', counter:'distance', goal:2000, unit:'m', title:'City Miles', text:'Travel 2 kilometres.'},
  {id:'run-it', race:'any', title:'Run It', text:'Finish the city\'s course.'},
  {id:'swift-run', race:'fast', title:'Swift Run', text:'Finish the city\'s course under {time}.'}
]

// The places to visit, on the same points the big map names (routes/places):
// [id, place name, reach in metres, what to do]. A visit counts anywhere
// within the reach, in the air or on foot.
const SIGHTS = {
  sunset: [
    ['clock', 'Clock Tower', 90, 'Find the clock tower over the printing office.'],
    ['bridge', 'The Bridge', 120, 'Reach the bridge over the river.'],
    ['tram', 'Air Tram', 120, 'Swing out to the air tram\'s cable over the river.'],
    ['raised-park', 'Raised Park', 150, 'Find the raised park among the inland towers.'],
    ['far-bank', 'The Far Bank', 170, 'Cross the bridge to the far bank.']
  ],
  manhattan: [
    ['empire', 'Empire State Building', 100, 'Reach the Empire State Building.'],
    ['times', 'Times Square', 100, 'Reach Times Square.'],
    ['central', 'Central Park', 380, 'Get out over Central Park.'],
    ['brooklyn', 'Brooklyn Bridge', 170, 'Reach the Brooklyn Bridge.'],
    ['wtc', 'One World Trade Center', 120, 'Reach One World Trade Center.']
  ]
}

const placesOf = city => city === 'manhattan' ? manhattan : sunset

// Every mission of the city, in the order the panel lists them.
export function catalogue(city) {
  const places = placesOf(city)
  const list = COMMON.map(m=>m.race
    ? {...m, kind:'race', limit:m.race === 'fast' ? FAST[city] : 0,
      text:m.text.replace('{time}',clock(FAST[city]*100))}
    : {...m, kind:'count'})
  for (const [id,name,reach,text] of SIGHTS[city] || []) {
    const at = places.find(p=>p[0] === name)
    if (!at) continue
    list.push({id:'visit-'+id, kind:'place', title:name, text, x:at[1], z:at[2], r:reach})
  }
  return list
}

const blank = () => ({counters:Object.fromEntries(COUNTERS.map(k=>[k,0])), done:{}})
const valid = (n,max) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max

function read(storage, city) {
  let all = {}
  try { all = JSON.parse(storage?.getItem(STORE) || '{}') || {} } catch { /* First play. */ }
  if (typeof all !== 'object') all = {}
  const data = blank()
  const mine = all[city]
  if (mine && typeof mine === 'object') {
    for (const k of COUNTERS) if (valid(mine.counters?.[k], 1e9)) data.counters[k] = mine.counters[k]
    if (mine.done && typeof mine.done === 'object')
      for (const id of Object.keys(mine.done)) if (mine.done[id]) data.done[id] = 1
  }
  return {data, all}
}

// `city`: 'sunset' or 'manhattan'. `storage`: localStorage, or a stand-in for
// tests. `onDone(mission)` runs as each mission completes.
export function missions({city = 'sunset', storage = typeof localStorage === 'undefined' ? null : localStorage, onDone = null} = {}) {
  const list = catalogue(city)
  const {data, all} = read(storage, city)
  const news = []
  const last = {x:0, z:0, known:false}
  let prevAnchor = null, wasCorner = false, wasZip = false, finish = null, best = null
  let dirty = false, saved = 0

  function save() {
    if (!storage) return
    all[city] = data
    try { storage.setItem(STORE, JSON.stringify(all)) } catch { /* Private browsing: this page only. */ }
    dirty = false
    saved = Date.now()
  }

  // What the panel says under a mission's words: how far along it is, how
  // far off a place is, or the best run's time against the goal.
  function progress(m) {
    if (data.done[m.id]) return 'Done'
    if (m.kind === 'place') {
      if (!last.known) return 'Not visited yet'
      const d = Math.hypot(last.x-m.x, last.z-m.z)
      return d <= m.r ? 'Here' : Math.round(d/10)*10+' m away'
    }
    if (m.kind === 'race') {
      const goal = m.limit ? clock(m.limit*100) : ''
      if (best === null) return m.limit ? 'Under '+goal : 'Not yet'
      return 'Best '+clock(best)+(m.limit ? ' · goal '+goal : '')
    }
    const n = m.unit === 'm' ? Math.round(data.counters[m.counter]) : Math.floor(data.counters[m.counter])
    return Math.min(m.goal,n)+' / '+m.goal+' '+m.unit
  }

  function complete(m) {
    if (data.done[m.id]) return
    data.done[m.id] = 1
    news.push({id:m.id, title:m.title})
    onDone?.(m)
    save()
  }

  function check() {
    for (const m of list) {
      if (data.done[m.id]) continue
      if (m.kind === 'count') {
        if (data.counters[m.counter] >= m.goal) complete(m)
      } else if (m.kind === 'race') {
        if (finish !== null && (!m.limit || finish <= m.limit*100)) complete(m)
      } else if (m.kind === 'place') {
        if (last.known && Math.hypot(last.x-m.x, last.z-m.z) <= m.r) complete(m)
      }
    }
  }

  // One physics step as the game sees it: where the player is, how fast,
  // what they are doing (motor.action's mode, move, anchor, corner edge,
  // climb), the city's race, and its best stored time in hundredths.
  function step(view, dt) {
    if (!(dt > 0)) return
    const c = data.counters
    last.x = view.x; last.z = view.z; last.known = true
    if (view.mode === 'swing' && view.anchor && view.anchor !== prevAnchor) c.swings++
    prevAnchor = view.anchor || null
    const corner = !!view.corner
    if (corner && !wasCorner) c.corners++
    wasCorner = corner
    const zipping = view.move === 'zip' || view.move === 'point'
    if (zipping && !wasZip) c.zips++
    wasZip = zipping
    if (view.climb) c.wall += dt
    if (view.mode === 'swim') c.swim += dt
    if ((view.mode === 'air' || view.mode === 'jump') && !view.anchor && !view.climb) c.air += dt
    if (view.speed > c.speed) c.speed = Math.min(view.speed, 150)
    c.distance += Math.max(0, view.speed || 0) * dt
    if (view.race?.state === 'done' && view.race.result) finish = view.race.result.time
    if (valid(view.best, 1e9)) best = view.best
    dirty = true
    check()
    // The slow counters go out a few seconds at a time, not every step.
    if (dirty && Date.now()-saved > 4000) save()
  }

  const doneCount = () => list.reduce((n,m)=>n+(data.done[m.id] ? 1 : 0),0)

  return {
    city, step, flush:save,
    // Every mission with its progress, for the panel.
    get list() {
      return list.map(m=>({id:m.id, title:m.title, text:m.text, done:!!data.done[m.id], progress:progress(m)}))
    },
    // The first mission not yet done, or null when all are.
    get next() { return list.find(m=>!data.done[m.id]) || null },
    get done() { return doneCount() },
    get total() { return list.length },
    // The pause menu's round swatch: a pie of sunlight filled by how many are done.
    swatch() {
      const deg = list.length ? Math.round(360*doneCount()/list.length) : 0
      return deg >= 360 ? '#ffbd75' : `conic-gradient(#ffbd75 ${deg}deg,#fff8e6 ${deg}deg)`
    },
    // Missions completed since the last call, as {id, title}.
    poll() { return news.shift() || null }
  }
}
