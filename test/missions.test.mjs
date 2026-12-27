// Free-roam missions (game/missions): each city's list, how a step moves the
// counters, the goals that complete on the way, and progress kept in this
// browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { missions, catalogue } from '../src/game/missions/index.js'

const store = () => {
  const mem = new Map()
  return {getItem:k=>mem.has(k) ? mem.get(k) : null, setItem:(k,v)=>mem.set(k,String(v)), mem}
}
const run = (m, view = {}, dt = 1/60) => m.step({x:0, z:0, speed:0, mode:'ground', ...view}, dt)
const done = m => m.list.filter(x=>x.done).map(x=>x.id)

test('each city lists its own missions, with every place on its map',()=>{
  for (const city of ['sunset','manhattan']) {
    const list = catalogue(city)
    assert.equal(new Set(list.map(m=>m.id)).size,list.length,'mission ids repeat')
    assert(list.length >= 15, city+' has only '+list.length)
    for (const m of list) {
      assert(m.title && m.text, m.id)
      assert(!/\{time\}/.test(m.text), m.id+' keeps the time placeholder')
      assert.equal(m.kind === 'place', m.id.startsWith('visit-'), m.id)
    }
  }
  assert.equal(catalogue('sunset').length,16)
  assert.equal(catalogue('manhattan').length,16)
  // The swift run asks each city's own time.
  const swift = city => catalogue(city).find(m=>m.id === 'swift-run')
  assert.match(swift('sunset').text,/under 1:30\.00/)
  assert.match(swift('manhattan').text,/under 4:00\.00/)
  assert.equal(swift('sunset').limit,90)
  assert.equal(swift('manhattan').limit,240)
})

test('fresh progress is empty, and the swatch shows none done',()=>{
  const m = missions({city:'sunset', storage:store()})
  assert.equal(m.done,0)
  assert.equal(m.total,16)
  assert.deepEqual(done(m),[])
  assert.equal(m.next.title,'First Line')
  assert.match(m.swatch(),/^conic-gradient\(#ffbd75 0deg,#fff8e6 0deg\)$/)
  assert.equal(m.poll(),null)
})

test('lines: the first catch, then twenty, each new anchor counted once',()=>{
  const m = missions({city:'sunset', storage:store()})
  // Holding the same line across steps is one catch.
  const line = {id:1}
  for (let i = 0; i < 10; i++) run(m,{mode:'swing', anchor:line})
  assert.deepEqual(done(m),['first-line'])
  assert.deepEqual(m.poll(),{id:'first-line', title:'First Line'})
  assert.equal(m.poll(),null)
  // Nineteen catches in all: the weaver still waits.
  for (let i = 2; i <= 19; i++) run(m,{mode:'swing', anchor:{id:i}})
  assert.equal(m.done,1)
  run(m,{mode:'swing', anchor:{id:20}})
  assert.deepEqual(done(m).sort(),['first-line','line-weaver'])
  assert.deepEqual(m.poll(),{id:'line-weaver', title:'Line Weaver'})
  // The panel's line for the next tier up.
  const first = missions({city:'sunset', storage:store()})
  for (let i = 1; i <= 4; i++) run(first,{mode:'swing', anchor:{id:i}})
  const weaver = first.list.find(x=>x.id === 'line-weaver')
  assert.equal(weaver.progress,'4 / 20 lines')
  // A zip carries a line too, but it is no swing.
  const zip = missions({city:'sunset', storage:store()})
  run(zip,{mode:'air', move:'zip', anchor:{id:1}})
  assert.equal(zip.done,0)
})

test('corners and rope zips count one each spell, not each step',()=>{
  const m = missions({city:'manhattan', storage:store()})
  for (let i = 0; i < 30; i++) run(m,{mode:'swing', corner:true})
  let list = m.list
  assert.equal(list.find(x=>x.id === 'corner-artist').progress,'1 / 5 corners')
  for (let i = 0; i < 4; i++) {
    run(m,{mode:'swing', corner:false})
    run(m,{mode:'swing', corner:true})
  }
  assert(done(m).includes('corner-artist'))
  // A zip is the move 'zip' or 'point', counted as it starts.
  for (let i = 0; i < 3; i++) {
    run(m,{mode:'air', move:'zip', anchor:{id:i}})
    run(m,{mode:'air', move:'zip', anchor:{id:i}})
    run(m,{mode:'air', anchor:null})
  }
  assert(done(m).includes('zip-code'))
})

test('time in the water, on walls and in free flight adds up',()=>{
  const swim = missions({city:'sunset', storage:store()})
  for (let t = 0; t < 301; t++) run(swim,{mode:'swim'},1/60) // 5 s, a tick's grace
  assert(done(swim).includes('river-dip'))
  const wall = missions({city:'sunset', storage:store()})
  for (let t = 0; t < 601; t++) run(wall,{mode:'ground', climb:true},1/60) // 10 s
  assert(done(wall).includes('wall-rider'))
  const air = missions({city:'sunset', storage:store()})
  // Hanging from a line or riding a wall is not free flight.
  for (let t = 0; t < 600; t++) run(air,{mode:'air', anchor:{id:1}},1/60)
  for (let t = 0; t < 60; t++) run(air,{mode:'air', climb:true},1/60)
  assert.equal(done(air).length,0)
  assert.equal(air.list.find(x=>x.id === 'hang-time').progress,'0 / 20 s')
  for (let t = 0; t < 1201; t++) run(air,{mode:'air'},1/60) // 20 s
  assert(done(air).includes('hang-time'))
})

test('speed is a best, distance a sum',()=>{
  const m = missions({city:'sunset', storage:store()})
  run(m,{speed:30})
  run(m,{speed:44.6})
  let blur = m.list.find(x=>x.id === 'blur')
  assert.equal(blur.progress,'44 / 45 m/s','speed is a best, not a sum, and under the goal reads down')
  run(m,{speed:20})
  blur = m.list.find(x=>x.id === 'blur')
  assert.equal(blur.progress,'44 / 45 m/s')
  run(m,{speed:45})
  assert(done(m).includes('blur'))
  // 40 s at 50 m/s covers the 2,000 m of the City Miles mission.
  const far = missions({city:'sunset', storage:store()})
  for (let t = 0; t < 2500; t++) run(far,{mode:'ground', speed:50},1/60)
  assert(done(far).includes('city-miles'))
})

test('the city course: finishing counts, and a swift finish its own time',()=>{
  const m = missions({city:'sunset', storage:store()})
  for (let t = 0; t < 10; t++) run(m,{race:{state:'done', result:{time:9500}}, best:9500}) // 95 s
  assert.deepEqual(done(m),['run-it'])
  const swift = m.list.find(x=>x.id === 'swift-run')
  assert.equal(swift.done,false)
  assert.equal(swift.progress,'Best 1:35.00 · goal 1:30.00')
  // A later run under 1:30 takes the Swift Run too.
  for (let t = 0; t < 10; t++) run(m,{race:{state:'done', result:{time:8900}}, best:8900})
  assert.deepEqual(done(m).sort(),['run-it','swift-run'])
  // Idle or roaming without a result finishes nothing.
  const idle = missions({city:'sunset', storage:store()})
  for (let t = 0; t < 10; t++) run(idle,{race:{state:'idle', result:null}})
  assert.equal(idle.done,0)
})

test('visiting a place counts within its reach, and the panel says how far',()=>{
  const m = missions({city:'sunset', storage:store()})
  run(m,{x:0, z:0})
  let clock = m.list.find(x=>x.id === 'visit-clock')
  assert.equal(clock.done,false)
  assert.equal(clock.progress,'100 m away')
  run(m,{x:-67, z:70}) // the Clock Tower
  assert(done(m).includes('visit-clock'))
  assert.equal(m.list.find(x=>x.id === 'visit-clock').progress,'Done')
  // Time in the air over a place still visits it.
  const park = missions({city:'manhattan', storage:store()})
  run(park,{x:4134, z:-341, mode:'air'})
  assert(done(park).includes('visit-central'))
  // Just outside the reach waits.
  const bridge = missions({city:'sunset', storage:store()})
  run(bridge,{x:101+121, z:-354})
  assert(!done(bridge).includes('visit-bridge'))
  run(bridge,{x:101+119, z:-354})
  assert(done(bridge).includes('visit-bridge'))
})

test('progress stays in this browser, and a new session picks it up',()=>{
  const s = store()
  const first = missions({city:'sunset', storage:s})
  for (let i = 1; i <= 4; i++) run(first,{mode:'swing', anchor:{id:i}, speed:10})
  first.flush()
  const saved = JSON.parse(s.getItem('swing-missions'))
  assert.equal(saved.sunset.counters.swings,4)
  assert.equal(saved.sunset.done['first-line'],1)
  const again = missions({city:'sunset', storage:s})
  assert.equal(again.done,1)
  assert.deepEqual(done(again),['first-line'])
  assert.equal(again.list.find(x=>x.id === 'line-weaver').progress,'4 / 20 lines')
  assert.equal(again.next.title,'Line Weaver')
  // The other city keeps its own progress apart.
  const other = missions({city:'manhattan', storage:s})
  assert.equal(other.done,0)
  run(other,{mode:'swim'},1)
  other.flush()
  assert.equal(JSON.parse(s.getItem('swing-missions')).sunset.counters.swings,4)
  assert.equal(JSON.parse(s.getItem('swing-missions')).manhattan.counters.swim,1)
  // Corrupt storage starts afresh instead of throwing.
  const bad = store()
  bad.setItem('swing-missions','not json')
  assert.equal(missions({city:'sunset', storage:bad}).done,0)
  // No storage at all still tracks the session.
  const bare = missions({city:'sunset', storage:null})
  run(bare,{mode:'swing', anchor:{id:1}})
  assert.equal(bare.done,1)
})

test('each completion tells the page once, and the swatch fills up',()=>{
  const told = []
  const m = missions({city:'sunset', storage:store(), onDone:x=>told.push(x.id)})
  run(m,{mode:'swing', anchor:{id:1}})
  run(m,{mode:'swing', anchor:{id:2}})
  assert.deepEqual(told,['first-line'])
  assert.equal(m.poll().id,'first-line')
  assert.equal(m.poll(),null)
  // One of sixteen done: a sixteenth of the pie.
  assert.equal(m.swatch(),'conic-gradient(#ffbd75 23deg,#fff8e6 23deg)')
})
