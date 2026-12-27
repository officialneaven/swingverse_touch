// The Missions panel: everything there is to do in this city, opened from
// the pause menu's Missions button. It is drawn from the tracker's list each
// time it opens, so progress is as fresh as the pause that opened it.
import './panel.css'

const glyph = path => '<svg aria-hidden="true" viewBox="0 0 24 24">'+path+'</svg>'
const arrow = glyph('<path d="M10.4 4.3 12.6 6 8.3 10.6l12.6-.5.1 3.4-12.8.3 4.6 4.3-2 2.1L2.7 12z"/>')
const tick = glyph('<path d="m2.6 12.6 2.3-2.2 4.6 4.5L19.4 4l2.2 2.3L9.6 19.8z"/>')
const escape = s => String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))

export function missionsPanel({goals}) {
  const node = document.createElement('div')
  node.className = 'missions'
  node.setAttribute('role','group')
  node.setAttribute('aria-labelledby','missions-title')
  let back = () => {}

  function paint() {
    const list = goals.list
    const rows = list.map(m=>`
        <li class="${m.done ? 'done' : ''}">
          <i class="mark" aria-hidden="true">${m.done ? tick : ''}</i>
          <div class="words"><b>${escape(m.title)}</b><p>${escape(m.text)}</p></div>
          <small>${escape(m.progress)}</small>
        </li>`).join('')
    const pct = list.length ? Math.round(100*goals.done/goals.total) : 0
    node.innerHTML = `
      <header>
        <h2 id="missions-title">Missions</h2>
        <button type="button" class="back">${arrow}<span>Back</span></button>
      </header>
      <p class="tally"><b>${goals.done}</b> of ${goals.total} done</p>
      <div class="bar" role="progressbar" aria-label="Missions done" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
      <ol class="list" aria-label="Missions in this city">${rows}
      </ol>`
  }

  node.addEventListener('click',e=>{
    if (e.target.closest('.back')) back()
  })

  return {
    label:'Missions',
    swatch:()=>goals.swatch(),
    open(panel, done) {
      back = done
      paint()
      panel.append(node)
      panel.querySelector('.back')?.focus({preventScroll:true})
    }
  }
}
