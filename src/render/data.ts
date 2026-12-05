import { projects, achievements, publications, experiences, education } from '../data/cv.ts'
import type { Project } from '../types/cv.ts'

export type Kind = 'app' | 'tool' | 'award' | 'paper' | 'career'
export type Filter = 'apps' | 'tools' | 'awards' | 'research' | 'career'

export interface When {
	y: number
	m: number // 0 when only the year is known
	endY?: number
	endM?: number
	present: boolean
}

const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parsePoint(s: string): { y: number; m: number } | null {
	const match = s.match(/(\d{4})\s*年?\s*(?:(\d{1,2})\s*月)?/)
	return match ? { y: Number(match[1]), m: match[2] ? Number(match[2]) : 0 } : null
}

export function parseWhen(s: string): When {
	const [startText, endText] = s.split(/\s+-\s+/)
	const start = parsePoint(startText) ?? { y: 0, m: 0 }
	const end = endText ? parsePoint(endText) : null
	return {
		y: start.y,
		m: start.m,
		endY: end?.y,
		endM: end?.m,
		present: endText ? /現在|present|now/i.test(endText) : false,
	}
}

/** Short date for the log pill. The year is already shown by the group heading. */
export function pillText(w: When): string {
	const start = w.m ? MONTHS[w.m] : ''
	if (w.present) return `${start || w.y} – now`
	if (w.endY) {
		const end = w.endM ? (w.endY === w.y ? MONTHS[w.endM] : `${MONTHS[w.endM]} ${w.endY}`) : String(w.endY)
		return `${start || w.y} – ${end}`
	}
	return start
}

export function slugify(text: string, fallback: string): string {
	const slug = text
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
	return slug || fallback
}

export interface ProjectView extends Project {
	slug: string
	name: string
	tagline: string
	when: When
	kind: Kind
	categoryLabel: string
	primaryUrl?: string
}

const categoryLabels: Record<NonNullable<Project['category']>, string> = {
	'mobile-app': 'Mobile',
	'web-app': 'Web',
	'cli-tool': 'CLI',
	extension: 'Extension',
	other: 'Other',
}

export const projectViews: ProjectView[] = (projects as Project[]).map((p, i) => {
	const [name, ...rest] = p.title.split(' — ')
	const tagline = rest.join(' — ') || p.shortDescription || ''
	const slug = slugify(name, `project-${i + 1}`)
	const links = p.links ?? {}
	return {
		...p,
		slug,
		name: name.trim(),
		tagline,
		when: parseWhen(p.time),
		kind: p.category === 'cli-tool' ? 'tool' : 'app',
		categoryLabel: categoryLabels[p.category ?? 'other'],
		primaryUrl: links.website ?? links.github ?? links.demo ?? links.article ?? links.video,
	}
})

export interface LinkView {
	label: string
	href: string
}

export function projectLinks(p: Project): LinkView[] {
	const l = p.links ?? {}
	const out: LinkView[] = []
	if (l.website) out.push({ label: 'Website', href: l.website })
	if (l.video) out.push({ label: 'Video', href: l.video })
	if (l.demo) out.push({ label: demoLabel(l.demo), href: l.demo })
	if (l.github) out.push({ label: 'GitHub', href: l.github })
	if (l.article) out.push({ label: l.article.includes('zenn.dev') ? 'Zenn' : 'Article', href: l.article })
	return out
}

function demoLabel(url: string): string {
	if (url.includes('spajam')) return 'SPAJAM'
	if (url.includes('marketplace.visualstudio')) return 'Marketplace'
	if (url.includes('apps.apple.com')) return 'App Store'
	if (url.includes('crates.io')) return 'crates.io'
	if (url.includes('youtube.com') || url.includes('youtu.be')) return 'YouTube'
	return 'Demo'
}

export { achievements, publications, experiences, education }
