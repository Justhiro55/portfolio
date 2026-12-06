import { initGlass } from './glass'
import { initSheet } from './sheet'
import { playOpening } from './opening'

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)]

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---------- intro text: words come into focus one after another ----------

function splitWords(root: HTMLElement | null) {
	if (!root || reducedMotion.matches) return
	let n = 0
	const walk = (node: Node) => {
		for (const child of [...node.childNodes]) {
			if (child.nodeType === Node.TEXT_NODE) {
				const parts = (child.textContent ?? '').split(/(\s+)/)
				const frag = document.createDocumentFragment()
				for (const part of parts) {
					if (!part) continue
					if (/^\s+$/.test(part)) frag.append(part)
					else {
						const w = document.createElement('span')
						w.className = 'w'
						w.style.setProperty('--w', String(n++))
						w.textContent = part
						frag.append(w)
					}
				}
				child.replaceWith(frag)
			} else if (child.nodeType === Node.ELEMENT_NODE) walk(child)
		}
	}
	walk(root)
	root.classList.add('is-split')
}

// ---------- entrance ----------

async function initEntrance() {
	const html = document.documentElement
	// wait for the web fonts so text doesn't jump mid-animation, but never longer than 600ms
	await Promise.race([document.fonts?.ready, sleep(600)])
	await playOpening()
	requestAnimationFrame(() => html.classList.add('is-loaded'))
}

// ---------- theme ----------

function initTheme() {
	const btn = $<HTMLButtonElement>('[data-theme-toggle]')
	const media = matchMedia('(prefers-color-scheme: dark)')
	const isDark = () => {
		const t = document.documentElement.dataset.theme
		return t ? t === 'dark' : media.matches
	}
	const label = () => btn?.setAttribute('aria-label', isDark() ? 'ライトモードに切り替え' : 'ダークモードに切り替え')
	btn?.addEventListener('click', () => {
		const next = isDark() ? 'light' : 'dark'
		document.documentElement.dataset.theme = next
		try {
			localStorage.setItem('theme', next)
		} catch {}
		label()
	})
	media.addEventListener('change', label)
	label()
}

// ---------- header: background after scrolling, marker under the current section ----------

function initHeader() {
	const header = $('[data-header]')
	const links = $('[data-nav-links]')
	const active = $('[data-nav-active]')
	if (!header || !links || !active) return

	const glass = $('[data-glass]', header)
	if (glass) initGlass(glass)

	const hero = document.getElementById('top')
	const ids = ['work', 'index', 'research']
	const sections = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[]
	const navLinks = new Map($$<HTMLAnchorElement>(':scope > .nav-link', links).map((a) => [a.dataset.nav!, a]))
	let current: string | null = null

	const place = (id: string, animate: boolean) => {
		const link = navLinks.get(id)
		const width = links.offsetWidth
		const inset = link
			? `inset(0 ${width - link.offsetLeft - link.offsetWidth}px 0 ${link.offsetLeft}px round 999px)`
			: `inset(0 ${width / 2}px 0 ${width / 2}px round 999px)`
		if (!animate) active.style.transition = 'none'
		active.style.clipPath = inset
		if (!animate) {
			active.getBoundingClientRect()
			active.style.transition = ''
		}
		navLinks.forEach((a, key) => (key === id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')))
	}

	const update = (animate = true) => {
		header.classList.toggle('is-scrolled', scrollY > 8)
		header.classList.toggle('is-past-hero', (hero?.getBoundingClientRect().bottom ?? 0) < header.offsetHeight + 40)
		const line = innerHeight * 0.45
		let id = ''
		for (const s of sections) if (s.getBoundingClientRect().top <= line) id = s.id
		if (id && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) id = 'research'
		if (id !== current || !animate) {
			current = id
			place(id, animate)
		}
	}

	let ticking = false
	addEventListener(
		'scroll',
		() => {
			if (ticking) return
			ticking = true
			requestAnimationFrame(() => {
				ticking = false
				update()
			})
		},
		{ passive: true },
	)
	addEventListener('resize', () => update(false))
	document.fonts?.ready.then(() => update(false))
	update(false)
}

// ---------- reveal on scroll (each element once) ----------

function initReveal() {
	const items = $$('[data-reveal]')
	if (reducedMotion.matches || !('IntersectionObserver' in window)) {
		items.forEach((el) => el.classList.add('is-in'))
		return
	}
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue
				e.target.classList.add('is-in')
				io.unobserve(e.target)
			}
		},
		{ rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
	)
	items.forEach((el) => io.observe(el))
}

// ---------- index: filter tabs ----------

function initTabs() {
	const bar = $('[data-tabs]')
	const list = $('[data-rows]')
	const indicator = $('[data-tab-bar]')
	if (!bar || !list || !indicator) return
	const buttons = $$<HTMLButtonElement>('[data-filter-btn]', bar)
	const rows = $$('.row', list)

	const moveBar = (btn: HTMLElement, animate: boolean) => {
		if (!animate) indicator.style.transition = 'none'
		const y = btn.offsetTop + btn.offsetHeight - 2
		indicator.style.transform = `translate(${btn.offsetLeft}px, ${y}px) scaleX(${btn.offsetWidth})`
		if (!animate) {
			indicator.getBoundingClientRect()
			indicator.style.transition = ''
		}
	}

	// show the year only on the first visible row of each year
	const markYears = () => {
		let last = ''
		for (const r of rows) {
			if (r.hidden) continue
			r.classList.toggle('is-year-start', r.dataset.year !== last)
			last = r.dataset.year ?? ''
		}
	}

	bar.addEventListener('click', (e) => {
		const btn = (e.target as Element).closest<HTMLButtonElement>('[data-filter-btn]')
		if (!btn) return
		const f = btn.dataset.filterBtn
		buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
		rows.forEach((r) => (r.hidden = f !== 'all' && r.dataset.filter !== f))
		markYears()
		moveBar(btn, true)
	})

	const pressed = () => buttons.find((b) => b.getAttribute('aria-pressed') === 'true') ?? buttons[0]
	addEventListener('resize', () => moveBar(pressed(), false))
	document.fonts?.ready.then(() => moveBar(pressed(), false))
	moveBar(pressed(), false)
}

// ---------- index: preview image that follows the cursor ----------

function initPreview() {
	const box = $('[data-preview-box]')
	const img = box?.querySelector('img')
	if (!box || !img) return
	const fine = matchMedia('(hover: hover) and (pointer: fine)')

	const target = { x: 0, y: 0 }
	const pos = { x: 0, y: 0 }
	let scale = 0.9
	let on = false
	let raf = 0

	const tick = () => {
		const k = reducedMotion.matches ? 1 : 0.16
		pos.x += (target.x - pos.x) * k
		pos.y += (target.y - pos.y) * k
		scale += ((on ? 1 : 0.9) - scale) * (reducedMotion.matches ? 1 : 0.14)
		box.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`
		const settled = Math.abs(target.x - pos.x) < 0.3 && Math.abs(target.y - pos.y) < 0.3 && Math.abs((on ? 1 : 0.9) - scale) < 0.002
		raf = settled && !on ? 0 : requestAnimationFrame(tick)
	}
	const run = () => {
		if (!raf) raf = requestAnimationFrame(tick)
	}

	const place = (e: PointerEvent, jump: boolean) => {
		const w = box.offsetWidth
		const h = box.offsetHeight
		// sit to the right of the cursor, flip left near the edge
		const x = e.clientX + 28 + w > innerWidth ? e.clientX - w - 28 : e.clientX + 28
		target.x = x
		target.y = Math.min(Math.max(e.clientY - h / 2, 12), innerHeight - h - 12)
		if (jump) {
			pos.x = target.x
			pos.y = target.y
		}
	}

	for (const link of $$<HTMLElement>('[data-preview]')) {
		link.addEventListener('pointerenter', (e) => {
			if (!fine.matches) return
			if (img.getAttribute('src') !== link.dataset.preview) img.src = link.dataset.preview!
			place(e, !on)
			on = true
			box.classList.add('is-on')
			run()
		})
		link.addEventListener('pointermove', (e) => {
			if (!on) return
			place(e, false)
			run()
		})
		link.addEventListener('pointerleave', () => {
			on = false
			box.classList.remove('is-on')
			run()
		})
	}
	addEventListener(
		'scroll',
		() => {
			if (!on) return
			on = false
			box.classList.remove('is-on')
		},
		{ passive: true },
	)
}

splitWords($('.intro-text'))
initEntrance()
initTheme()
initHeader()
initReveal()
initTabs()
initPreview()
initSheet()

// the footer walker (WebGL, a few drawings) loads only when the footer comes near
const walkerLine = $('[data-walker]')?.parentElement
if (walkerLine) {
	const io = new IntersectionObserver(
		(entries) => {
			if (!entries.some((e) => e.isIntersecting)) return
			io.disconnect()
			import('./walker').then((m) => m.initWalker())
		},
		{ rootMargin: '600px 0px' },
	)
	io.observe(walkerLine)
}
