import { profile, social, site } from '../settings.ts'
import { icon3d, ui, faviconSvg, type Icon3D } from './icons.ts'
import {
	projectViews,
	projectLinks,
	parseWhen,
	pillText,
	achievements,
	publications,
	experiences,
	education,
	type Filter,
	type Kind,
	type ProjectView,
} from './data.ts'

// ---------- helpers ----------

const esc = (s: string | number = '') =>
	String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const ext = (href: string) => `href="${esc(href)}" target="_blank" rel="noopener noreferrer"`

const stamps = (tags?: string[]) =>
	tags?.length ? `<span class="stamps">${tags.map((t) => `<span class="stamp">${esc(t)}</span>`).join('')}</span>` : ''

const pad = (n: number) => String(n).padStart(2, '0')

function projectAttrs(p: ProjectView): string {
	const href = p.primaryUrl ? `href="${esc(p.primaryUrl)}"` : 'href="#work" role="button"'
	return `${href} data-project="${p.slug}" aria-haspopup="dialog"`
}

const socialItems = (): [string, string][] =>
	(
		[
			['GitHub', social.github],
			['X', social.x],
			['LinkedIn', social.linkedin],
			['Zenn', social.zenn],
			['Email', social.email ? `mailto:${social.email}` : ''],
		] as [string, string][]
	).filter(([, href]) => href)

// ---------- head ----------

function head(): string {
	const image = new URL(site.image, site.url).href
	return `
<title>${esc(site.title)}</title>
<meta name="description" content="${esc(site.description)}" />
<link rel="canonical" href="${esc(site.url)}" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg()}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${esc(site.url)}" />
<meta property="og:title" content="${esc(site.title)}" />
<meta property="og:description" content="${esc(site.description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(site.title)}" />
<meta name="twitter:description" content="${esc(site.description)}" />
<meta name="twitter:image" content="${esc(image)}" />`
}

// ---------- header ----------

function header(): string {
	const links = (copy: boolean) =>
		[
			['work', 'Work'],
			['index', 'Index'],
			['research', 'Research'],
		]
			.map(
				([id, label]) =>
					`<a class="nav-link" href="#${id}" data-nav="${id}"${copy ? ' tabindex="-1"' : ''}>${label}</a>`,
			)
			.join('')
	return `
<header class="site-header" data-header>
  <a class="brand" href="#top" aria-label="${esc(profile.name)} — top">
    <img class="brand-avatar" src="${esc(profile.avatar)}" alt="" width="28" height="28" />
    <span class="brand-name">${esc(profile.name)}</span>
  </a>
  <nav class="nav" aria-label="セクション" data-nav-root>
    <div class="nav-glass" data-glass aria-hidden="true"></div>
    <div class="nav-links" data-nav-links>${links(false)}
      <div class="nav-active" data-nav-active aria-hidden="true" inert>${links(true)}</div>
    </div>
    <span class="nav-sep" aria-hidden="true"></span>
    <button class="nav-theme" type="button" data-theme-toggle aria-label="ダークモードに切り替え">
      <span class="theme-light">${ui.moon}</span><span class="theme-dark">${ui.sun}</span>
    </button>
  </nav>
</header>`
}

// ---------- opening (plays once per visit) ----------

function splash(): string {
	// filled in by src/client/opening.ts
	return `\n<div class="splash" data-splash aria-hidden="true"></div>`
}

// ---------- intro ----------

function intro(): string {
	const link = (href: string, text: string) => `<a class="u-link" ${ext(href)}>${text}</a>`
	return `
<section id="top" class="intro" aria-labelledby="name">
  <div class="intro-inner">
    <h1 class="sr-only" id="name">${esc(profile.name)}</h1>
    <img class="intro-avatar" style="--i:0" src="${esc(profile.avatar)}" alt="${esc(profile.name)}" width="64" height="64" />
    <div class="intro-text">
      <p style="--i:1">I'm ${esc(profile.name)}, an application engineer at ${link('https://corp.rakuten.co.jp/', 'Rakuten Group')} in Tokyo.</p>
      <p style="--i:2">Before that, I studied network security at ${link('https://www.fun.ac.jp/', 'Future University Hakodate')}. I'm also a student at ${link('https://42tokyo.jp/', '42Tokyo')}.</p>
    </div>
    <ul class="intro-links" style="--i:4">${socialItems()
			.map(([label, href]) => `<li><a ${ext(href)}>${label}${ui.out}</a></li>`)
			.join('')}
    </ul>
  </div>
  <div class="packet-line" style="--i:5" aria-hidden="true"><span class="packet"></span><span class="ack"></span></div>
</section>`
}

// ---------- work ----------

function sectionHead(id: string, title: string, ja: string, count?: number): string {
	return `
  <header class="sec-head">
    <h2 id="${id}-title">${esc(title)}${count != null ? `<sup class="sec-count mono">${pad(count)}</sup>` : ''}</h2>
    <p class="sec-ja">${esc(ja)}</p>
  </header>`
}

function work(): string {
	const featured = projectViews.filter((p) => p.image)
	const cards = featured
		.map(
			(p, i) => `
    <a class="work${i === 0 ? ' is-feature' : ''}" ${projectAttrs(p)} data-reveal>
      <span class="work-media"><img src="${esc(p.image!)}" alt="${esc(p.name)} のスクリーンショット" width="1200" height="675" loading="lazy" decoding="async" /></span>
      <span class="work-info">
        <span class="work-no mono">${pad(i + 1)}</span>
        <span class="work-text">
          <span class="work-title">${esc(p.name)}${stamps(p.tags)}</span>
          <span class="work-desc">${esc(p.tagline)}</span>
        </span>
        <span class="work-year mono">${p.when.y}</span>
      </span>
    </a>`,
		)
		.join('')
	return `
<section id="work" class="section" aria-labelledby="work-title">
  <div class="wrap">${sectionHead('work', 'Selected work', 'つくったもの', featured.length)}
    <div class="works">${cards}
    </div>
  </div>
</section>`
}

// ---------- index (everything, as a table) ----------

interface Row {
	kind: Kind
	filter: Filter
	key: number
	order: number
	year: number
	date: string
	icon: Icon3D
	label: string
	title: string
	sub: string
	tags: string[]
	href?: string
	project?: ProjectView
}

const kindPriority: Record<Kind, number> = { app: 0, tool: 0, award: 1, paper: 2, career: 3 }

function indexRows(): Row[] {
	const rows: Row[] = []
	let order = 0
	const push = (r: Omit<Row, 'order'>) => rows.push({ ...r, order: order++ })

	const projectKinds: Record<string, [string, Icon3D]> = {
		'mobile-app': ['App', 'app'],
		'web-app': ['Web app', 'web'],
		'cli-tool': ['CLI tool', 'tool'],
		extension: ['Extension', 'extension'],
		other: ['Project', 'other'],
	}
	for (const p of projectViews) {
		const [label, icon] = projectKinds[p.category ?? 'other']
		push({
			kind: p.kind,
			filter: p.kind === 'tool' ? 'tools' : 'apps',
			key: p.when.y * 100 + p.when.m,
			year: p.when.y,
			date: pillText(p.when),
			icon,
			label,
			title: p.name,
			sub: p.tagline,
			tags: p.tags ?? [],
			project: p,
		})
	}

	const paperLinks = new Set(publications.map((p) => p.link).filter(Boolean))
	for (const a of achievements) {
		if (a.link && paperLinks.has(a.link)) continue // shown with the paper
		const w = parseWhen(a.time)
		const [prize, event] = a.title.includes(' | ') ? a.title.split(' | ') : ['', a.title]
		push({
			kind: 'award',
			filter: 'awards',
			key: w.y * 100 + w.m,
			year: w.y,
			date: pillText(w),
			icon: 'award',
			label: 'Award',
			title: event,
			sub: '',
			tags: a.tags?.length ? a.tags : prize ? [prize] : [],
			href: a.link,
		})
	}

	for (const p of publications) {
		const w = parseWhen(p.time)
		push({
			kind: 'paper',
			filter: 'research',
			key: w.y * 100 + w.m,
			year: w.y,
			date: pillText(w),
			icon: 'paper',
			label: 'Paper',
			title: p.title,
			sub: p.journal,
			tags: p.tags ?? [],
			href: p.link,
		})
	}

	for (const e of experiences) {
		const w = parseWhen(e.time)
		push({
			kind: 'career',
			filter: 'career',
			key: w.y * 100 + w.m,
			year: w.y,
			date: pillText(w),
			icon: 'work',
			label: /intern|インターン/i.test(e.title) ? 'Internship' : 'Job',
			title: e.company,
			sub: e.title,
			tags: [],
		})
	}

	for (const e of education) {
		const w = parseWhen(e.time)
		push({
			kind: 'career',
			filter: 'career',
			key: w.y * 100 + w.m,
			year: w.y,
			date: pillText(w),
			icon: 'study',
			label: 'Study',
			title: e.school,
			sub: e.degree,
			tags: [],
		})
	}

	return rows.sort((a, b) => b.key - a.key || kindPriority[a.kind] - kindPriority[b.kind] || a.order - b.order)
}

function rowHtml(r: Row, yearStart: boolean, i: number): string {
	const inner = `
        <span class="row-when mono"><span class="row-year">${r.year}</span><span class="row-date">${esc(r.date)}</span></span>
        <span class="row-main">
          ${icon3d(r.icon, 28, 'icon-3d row-icon')}
          <span class="row-text"><span class="row-title">${esc(r.title)}</span>${r.sub ? `<span class="row-sub">${esc(r.sub)}</span>` : ''}</span>
        </span>
        <span class="row-kind">${esc(r.label)}</span>
        <span class="row-tags">${stamps(r.tags)}</span>
        <span class="row-go" aria-hidden="true">${r.project ? ui.arrowRight : r.href ? ui.out : ''}</span>`
	const preview = r.project?.image ? ` data-preview="${esc(r.project.image)}"` : ''
	const link = r.project
		? `<a class="row-link" ${projectAttrs(r.project)}${preview}>${inner}</a>`
		: r.href
			? `<a class="row-link" ${ext(r.href)}>${inner}</a>`
			: `<div class="row-link is-static">${inner}</div>`
	return `
      <li class="row${yearStart ? ' is-year-start' : ''}" data-filter="${r.filter}" data-year="${r.year}" style="--i:${Math.min(i, 14)}">${link}</li>`
}

function index(): string {
	const rows = indexRows()
	const filters: [Filter | 'all', string][] = [
		['all', 'All'],
		['apps', 'Apps'],
		['tools', 'Tools'],
		['awards', 'Awards'],
		['research', 'Research'],
		['career', 'Career'],
	]
	const count = (f: Filter | 'all') => (f === 'all' ? rows.length : rows.filter((r) => r.filter === f).length)
	let lastYear = 0
	const list = rows
		.map((r, i) => {
			const start = r.year !== lastYear
			lastYear = r.year
			return rowHtml(r, start, i)
		})
		.join('')

	return `
<section id="index" class="section" aria-labelledby="index-title">
  <div class="wrap">${sectionHead('index', 'Index', 'これまでのこと', rows.length)}
    <div class="tabs" role="group" aria-label="絞り込み" data-tabs>
      ${filters
				.map(
					([f, label]) =>
						`<button type="button" class="tab" data-filter-btn="${f}" aria-pressed="${f === 'all'}">${label}<sup class="mono">${count(f)}</sup></button>`,
				)
				.join('')}
      <span class="tab-bar" data-tab-bar aria-hidden="true"></span>
    </div>
    <div class="table-head mono" aria-hidden="true"><span>Year</span><span>Title</span><span>Kind</span><span></span></div>
    <ol class="rows" data-rows data-reveal>${list}
    </ol>
  </div>
  <div class="preview" data-preview-box aria-hidden="true"><img alt="" /></div>
</section>`
}

// ---------- research ----------

function research(): string {
	const papers = publications
		.map((p) => {
			const authors = esc(p.authors).replace(
				new RegExp(`(${esc(profile.name)}|${esc(profile.nameJa)})`),
				'<span class="me">$1</span>',
			)
			const title = p.link ? `<a class="u-link" ${ext(p.link)}>${esc(p.title)}</a>` : esc(p.title)
			return `
        <li class="paper">
          <span class="paper-year mono">${parseWhen(p.time).y}</span>
          <span class="paper-body">
            <span class="paper-title">${title}</span>
            <span class="paper-meta">${authors}</span>
            <span class="paper-meta">${esc(p.journal)}</span>
            ${stamps(p.tags)}
          </span>
        </li>`
		})
		.join('')
	return `
<section id="research" class="section" aria-labelledby="research-title">
  <div class="wrap split">
    <div class="split-side">${sectionHead('research', 'Research', '研究')}</div>
    <div class="split-main">
      <p class="lead">Low-rate DoS attacks on TCP and MPTCP.</p>
      <div class="prose">
        <p>My master's research looked at low-rate DoS (LDoS) attacks, which exploit the predictable retransmission timers of TCP. Most LDoS attacks use UDP traffic. I studied TCP-based attacks instead, because they can slip past protocol-based detection.</p>
        <p>I optimized the ACK rate of these attacks with Optimistic ACKing, then extended them to Multipath TCP, where an attacker can spread the load over several subflows by manipulating the Data Sequence Signal. I evaluated the attacks in mininet, looking at how the number of subflows and path delays change their effect.</p>
      </div>
      <ol class="papers">${papers}
      </ol>
    </div>
  </div>
</section>`
}

// ---------- footer ----------

function footer(): string {
	return `
<footer class="site-footer">
  <div class="wrap">
    <p class="foot-label mono">Elsewhere</p>
    <ul class="foot-links">${socialItems()
			.map(([label, href]) => `<li><a class="big-link" ${ext(href)}><span>${label}</span>${ui.out}</a></li>`)
			.join('')}
    </ul>
    <div class="foot-bottom">
      <p>© ${new Date().getFullYear()} ${esc(profile.name)}</p>
    </div>
  </div>
</footer>`
}

// ---------- project dialog ----------

function projectTemplates(): string {
	return projectViews
		.map((p) => {
			const links = projectLinks(p)
				.map((l) => `<a class="btn" ${ext(l.href)}>${esc(l.label)}${ui.out}</a>`)
				.join('')
			const tech = p.technologies?.length
				? `<ul class="tech">${p.technologies.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
				: ''
			return `
<template data-project-tpl="${p.slug}">
  ${p.image ? `<div class="sheet-media"><img src="${esc(p.image)}" alt="${esc(p.name)} のスクリーンショット" width="1200" height="675" /></div>` : ''}
  <div class="sheet-body">
    <p class="sheet-kicker mono"><span>${esc(p.time)}</span><span>${esc(p.categoryLabel)}</span></p>
    <h2 class="sheet-title" id="sheet-title">${esc(p.name)}${stamps(p.tags)}</h2>
    <p class="sheet-tagline">${esc(p.tagline)}</p>
    <p class="sheet-desc">${esc(p.description)}</p>
    ${tech}
    ${links ? `<div class="sheet-links">${links}</div>` : ''}
  </div>
</template>`
		})
		.join('')
}

function sheet(): string {
	return `
<dialog class="sheet" data-sheet aria-labelledby="sheet-title">
  <div class="sheet-bar" data-sheet-bar>
    <div class="sheet-glass" data-glass aria-hidden="true"></div>
    <span class="sheet-pos mono" data-sheet-pos></span>
    <div class="sheet-nav">
      <button type="button" class="icon-btn" data-sheet-prev aria-label="前のプロジェクト">${ui.chevronLeft}</button>
      <button type="button" class="icon-btn" data-sheet-next aria-label="次のプロジェクト">${ui.chevronRight}</button>
      <button type="button" class="icon-btn" data-sheet-close aria-label="閉じる">${ui.close}</button>
    </div>
  </div>
  <div class="sheet-content" data-sheet-content tabindex="-1" autofocus></div>
</dialog>
${projectTemplates()}`
}

// ---------- page ----------

export function renderPage(html: string): string {
	return html
		.replace('<!--@head-->', head())
		.replace('<!--@splash-->', splash())
		.replace('<!--@header-->', header())
		.replace('<!--@hero-->', intro())
		.replace('<!--@work-->', work())
		.replace('<!--@index-->', index())
		.replace('<!--@research-->', research())
		.replace('<!--@footer-->', footer())
		.replace('<!--@sheet-->', sheet())
		.replace('<!--@favicon-->', `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg()}" />`)
}
