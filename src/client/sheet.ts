import { initGlass } from './glass'

// Project details in a dialog. Prev / next with buttons, arrow keys, or a horizontal swipe.
// On wide screens the whole dialog grows out of the card or row you clicked, as one piece,
// and shrinks back into it when closed. On phones it slides up from the bottom (CSS).

export function initSheet() {
	const dialog = document.querySelector<HTMLDialogElement>('[data-sheet]')
	const content = dialog?.querySelector<HTMLElement>('[data-sheet-content]')
	const pos = dialog?.querySelector<HTMLElement>('[data-sheet-pos]')
	const prev = dialog?.querySelector<HTMLButtonElement>('[data-sheet-prev]')
	const next = dialog?.querySelector<HTMLButtonElement>('[data-sheet-next]')
	if (!dialog || !content || !pos || !prev || !next) return

	const html = document.documentElement
	const reduced = matchMedia('(prefers-reduced-motion: reduce)')
	const wide = matchMedia('(min-width: 641px)')
	const templates = [...document.querySelectorAll<HTMLTemplateElement>('template[data-project-tpl]')]
	const order = templates.map((t) => t.dataset.projectTpl!)
	let index = 0
	const pad = (n: number) => String(n).padStart(2, '0')

	const glass = dialog.querySelector<HTMLElement>('[data-sheet-bar] [data-glass]')
	let glassReady = false

	// where the dialog grew from, so it can shrink back there
	let origin: { el: HTMLElement; slug: string } | null = null

	const show = (i: number) => {
		index = Math.max(0, Math.min(order.length - 1, i))
		content.replaceChildren(templates[index].content.cloneNode(true))
		content.scrollTop = 0
		pos.textContent = `${pad(index + 1)} / ${pad(order.length)}`
		prev.disabled = index === 0
		next.disabled = index === order.length - 1
	}

	const zoomFrom = (el: HTMLElement) => {
		const box = el.getBoundingClientRect()
		const d = dialog.getBoundingClientRect()
		return {
			origin: `${box.left + box.width / 2 - d.left}px ${box.top + box.height / 2 - d.top}px`,
			scale: Math.min(0.9, Math.max(0.35, box.width / d.width)),
		}
	}
	const canZoom = (el?: HTMLElement | null) => !!el && wide.matches && !reduced.matches && el.isConnected

	// A work card turns into the dialog itself: card and dialog share one view-transition name, so the
	// browser grows the card's box into the dialog's box (picture on top in both, so it lines up) and
	// cross-fades the rest. Closing runs the same thing backwards, landing exactly on the card.
	const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } }
	const canMorph = (el?: HTMLElement | null) =>
		!!el && !!doc.startViewTransition && !reduced.matches && el.isConnected && el.classList.contains('work')
	const morph = (update: () => void, from: HTMLElement, to: () => HTMLElement) => {
		from.style.viewTransitionName = 'project'
		html.classList.add('is-morphing')
		const vt = doc.startViewTransition!(() => {
			from.style.viewTransitionName = ''
			update()
			to().style.viewTransitionName = 'project'
		})
		vt.finished.finally(() => {
			to().style.viewTransitionName = ''
			html.classList.remove('is-morphing')
		})
	}
	const ensureGlass = () => {
		if (glass && !glassReady) {
			initGlass(glass)
			glassReady = true
		}
	}

	const open = (slug: string, trigger?: HTMLElement) => {
		const i = order.indexOf(slug)
		if (i < 0) return false
		if (!dialog.open && canMorph(trigger)) {
			origin = { el: trigger!, slug }
			morph(
				() => {
					show(i)
					dialog.showModal()
					ensureGlass()
				},
				trigger!,
				() => dialog,
			)
			return true
		}
		const zoom = canZoom(trigger) && !dialog.open
		show(i)
		if (zoom) html.classList.add('sheet-zoom')
		if (!dialog.open) dialog.showModal()
		ensureGlass()
		origin = zoom ? { el: trigger!, slug } : null
		if (zoom) {
			const z = zoomFrom(trigger!)
			dialog
				.animate(
					[
						{ transformOrigin: z.origin, transform: `scale(${z.scale})`, opacity: 0 },
						{ transformOrigin: z.origin, opacity: 1, offset: 0.35 },
						{ transformOrigin: z.origin, transform: 'none', opacity: 1 },
					],
					{ duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
				)
				.finished.finally(() => html.classList.remove('sheet-zoom'))
		}
		return true
	}

	const close = () => {
		if (!dialog.open) return
		// shrink back into the card only if we are still on the project it came from
		const same = origin && origin.slug === order[index] ? origin.el : null
		origin = null
		if (same && canMorph(same)) {
			const box = same.getBoundingClientRect()
			if (box.bottom > 0 && box.top < innerHeight) {
				morph(() => dialog.close(), dialog, () => same)
				return
			}
		}
		const back = same && canZoom(same) ? same : null
		if (!back) {
			dialog.close()
			return
		}
		html.classList.add('sheet-zoom')
		const z = zoomFrom(back)
		const anim = dialog.animate(
			[
				{ transformOrigin: z.origin, transform: 'none', opacity: 1 },
				{ transformOrigin: z.origin, opacity: 1, offset: 0.6 },
				{ transformOrigin: z.origin, transform: `scale(${z.scale})`, opacity: 0 },
			],
			{ duration: 260, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' },
		)
		anim.finished.finally(() => {
			dialog.close()
			anim.cancel()
			html.classList.remove('sheet-zoom')
		})
	}

	document.addEventListener('click', (e) => {
		if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
		const trigger = (e.target as Element).closest<HTMLElement>('[data-project]')
		if (!trigger || dialog.contains(trigger)) return
		if (open(trigger.dataset.project!, trigger)) e.preventDefault()
	})

	prev.addEventListener('click', () => show(index - 1))
	next.addEventListener('click', () => show(index + 1))
	dialog.querySelector('[data-sheet-close]')?.addEventListener('click', close)

	// click on the backdrop closes
	dialog.addEventListener('click', (e) => {
		if (e.target === dialog) close()
	})

	dialog.addEventListener('keydown', (e) => {
		if (e.key === 'ArrowLeft') show(index - 1)
		else if (e.key === 'ArrowRight') show(index + 1)
		else if (e.key === 'Escape') {
			e.preventDefault()
			close()
		}
	})

	let sx = 0
	let sy = 0
	content.addEventListener(
		'touchstart',
		(e) => {
			sx = e.touches[0].clientX
			sy = e.touches[0].clientY
		},
		{ passive: true },
	)
	content.addEventListener(
		'touchend',
		(e) => {
			const dx = e.changedTouches[0].clientX - sx
			const dy = e.changedTouches[0].clientY - sy
			if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1))
		},
		{ passive: true },
	)
}
