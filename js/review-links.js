/* A link to the review project of a text, in the reader (js/reader.js) and on the page of a work of the Bookshelf (js/shelf-page.js).
   ReviewLinks.add(items, into, 'crumb' | 'button'): items = the slug of the text and its copies in the catalogue; asks review_links() of the database, which
   gives only the reviews the visitor may see (the own ones of the owner need the sign-in), and appends one link for each; nothing when there is none. */
(() => {
	'use strict';
	const SB = 'https://kfgqhhmdzboszpwsqkxt.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi';
	const ROOT = new URL('../', document.currentScript && document.currentScript.src || 'https://chunom.org/chunom/js/review-links.js').href;
	const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
	// a script that another part of the page is loading already is waited for (have: its global is there)
	const script = async (src, have) => {
		if (have()) return;
		if (![...document.scripts].some(s => s.src === src)) document.head.append(el('script', { src }));
		for (let i = 0; i < 200 && !have(); i++) await new Promise(ok => setTimeout(ok, 50));
	};
	const isOwner = () => { try { return JSON.parse(localStorage.getItem('sb-kfgqhhmdzboszpwsqkxt-auth-token'))?.user?.app_metadata?.is_owner === true; } catch { return false; } };
	async function ask(items) {
		if (isOwner()) {
			await script(ROOT + 'vendor/supabase/supabase.min.js', () => typeof supabase !== 'undefined');
			await script(ROOT + 'js/supabase.js', () => typeof SupabaseService !== 'undefined');
			const sp = new SupabaseService(); await sp.initQuiet();
			const { data, error } = await sp.client.rpc('review_links', { p_items: items });
			if (error) throw error;
			return data;
		}
		const r = await fetch(SB + 'review_links', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_items: items }) });
		if (!r.ok) throw new Error(r.status);
		return r.json();
	}
	async function add(items, into, kind) {
		if (!into) return;
		let list = [];
		try { list = await ask([...new Set(items)]) || []; } catch { return; }   // the page works without it
		for (const g of list) {
			const label = list.length > 1 ? el('span', { textContent: g.title_en }) : el('span', { textContent: 'Review' });
			label.dataset.vi = list.length > 1 ? g.title_vi : 'Kiểm tra';
			const a = el('a', { href: `${ROOT}review/#${encodeURIComponent(g.id)}`, className: `rv-link${kind === 'button' ? ' btn btn-sm btn-pill btn-quiet' : ''}` }, el('i', { className: 'bi bi-check2-square', ariaHidden: 'true' }), ' ', label);
			if (kind === 'crumb') into.append(el('span', { className: 'mx-2 opacity-50', textContent: '·' }));
			else into.append(' ');
			into.append(a); into.hidden = false;
		}
	}
	window.ReviewLinks = { add };
})();
