const dark='#193850';
const shape={
 heart:'<path fill="#ff5170" d="M24 42C19 38 4 29 4 16C4 4 18 1 24 12C31 1 44 5 44 16C44 27 32 37 24 42Z"/><path d="M10 16Q10 11 15 11" stroke="#fff1d8" fill="none"/>',
 fruit:'<path fill="#f64f33" d="M24 15C2 6 1 30 14 41Q20 46 25 42Q35 47 41 29Q46 10 24 15Z"/><path fill="#8bd83b" d="M24 14Q23 0 8 5Q11 17 24 14ZM25 14Q37 16 40 4Q28 1 25 14Z"/><path d="M24 18L26 6" stroke="#613628"/><path d="M12 25Q12 20 17 20" fill="none" stroke="#ffebbc"/>',
 star:'<path fill="#ffbc1f" d="M21 6Q24 0 27 6L32 16L43 17Q48 17 44 23L36 31L38 41Q39 47 33 44L24 39L14 44Q9 47 10 41L12 30L4 23Q0 17 6 17L16 16Z"/><path fill="#ffec5b" stroke="none" d="M24 7L30 19L42 20L26 26L15 40L17 29L7 21L19 20Z"/><path d="M21 17L24 11" stroke="#fff"/>',
 sun:'<path stroke="#ffce30" stroke-width="4" d="M24 2V7M24 41V46M2 24H7M41 24H46M8 8L12 12M36 36L40 40M8 40L12 36M36 12L40 8"/><circle cx="24" cy="24" r="13" fill="#ffcb22" stroke="#fff4b7"/><path d="M17 21L20 17" stroke="white"/>',
 explore:'<path fill="#ffe997" d="M3 10L17 5L30 10L43 5L45 38L32 43L18 38L5 43Z"/><path fill="#82da50" stroke="none" d="M5 12L17 7L18 22L10 24L6 32ZM17 33L31 30L42 18L43 36L32 41L18 36Z"/><path stroke="#238ddd" d="M7 36Q9 25 20 29T41 13" stroke-width="5" fill="none"/><path stroke-width="1.7" fill="none" d="M17 8L18 37M30 11L32 41"/><path fill="#ff5446" d="M26 33Q13 21 13 14C13-2 38-3 38 14Q38 20 26 33Z"/><circle cx="25.5" cy="14" r="4.6" fill="#fffcdb"/>',
 train:'<path d="M6 34L34 6L43 15L15 43Z" fill="#ffe99f"/><g transform="rotate(-42 24 24)"><rect x="3" y="17" width="42" height="14" rx="4" fill="#389af6"/><rect x="8" y="10" width="10" height="28" rx="3" fill="#5ccfff"/><rect x="30" y="10" width="10" height="28" rx="3" fill="#5ccfff"/><path d="M12 15V21M34 15V21" stroke="white"/></g>',
 race:'<path d="M10 10H3Q4 25 17 25M38 10H45Q44 25 31 25" stroke="#b16c1c" stroke-width="5" fill="none"/><path fill="#ffb21d" d="M20 24H28V34L35 38V43H13V38L20 34Z"/><path fill="#ffda27" d="M10 6H38Q38 28 24 29Q10 28 10 6Z"/><path stroke="#fffad4" d="M16 11Q16 17 19 20" fill="none"/><rect x="8" y="3" width="32" height="6" rx="3" fill="#ffe152"/><path d="M11 43H37" stroke-width="5"/>',
 nest:'<path fill="#fffada" d="M11 32C9 18 17 3 24 3C35 3 41 24 36 32Z"/><g stroke="none" fill="#fe8f45"><circle cx="21" cy="14" r="4.5"/><circle cx="32" cy="21" r="4"/><circle cx="16" cy="25" r="4"/></g><path fill="#80cd29" d="M13 36Q1 33 2 19Q15 20 13 36ZM34 33Q33 20 46 17Q46 30 34 33Z"/><path fill="#da8d40" d="M3 29Q23 33 45 29Q42 44 24 44Q7 44 3 29Z"/><path d="M11 34L19 37M25 39L37 34" stroke="#ffe787"/>',
 style:'<path fill="#fd6f9b" d="M21 18Q2 0 3 21Q1 43 21 30ZM27 18Q47 0 45 21Q47 43 27 30Z"/><path fill="#e7477e" d="M20 24L10 41L17 39L21 44L25 26L31 44L36 39L42 40L30 23Z"/><rect x="17" y="16" width="14" height="15" rx="5" fill="#ffda49"/><path d="M10 21L14 23M34 23L39 21" stroke="#ae284b"/>',
 paw:'<g fill="#fff5d2"><ellipse cx="7" cy="21" rx="5" ry="6" transform="rotate(-22 7 21)"/><ellipse cx="17" cy="11" rx="5" ry="7"/><ellipse cx="31" cy="11" rx="5" ry="7"/><ellipse cx="41" cy="21" rx="5" ry="6" transform="rotate(22 41 21)"/><path d="M8 36C8 31 17 21 24 21C31 21 40 31 40 36C40 49 29 42 24 42C19 42 8 49 8 36Z"/></g>',
 lift:'<path fill="#ffddaa" d="M19 41Q14 40 10 34L3 25C0 20 6 18 9 22L13 25L10 11Q10 6 15 9L19 20L18 5Q20 0 24 5L26 18L28 6Q32 2 34 7L33 21L38 13Q44 11 43 17L39 31Q37 40 31 42Z"/><path fill="#5aabf7" d="M15 37H35V45H15Z"/>',
 gear:'<path fill="#577b93" d="M19 4H29L31 10L36 12L41 12L46 20L41 25L43 33L36 40L29 39L25 45L16 43L14 37L6 36L2 27L7 22L5 15L12 9L17 10Z"/><circle cx="24" cy="24" r="8" fill="#fff9da"/>',
 close:'<path d="M12 12L36 36M36 12L12 36" stroke-width="6"/>',
 home:'<path fill="#ffe4a8" d="M8 22L24 7L40 22V43H8Z"/><path fill="#ff7346" d="M2 21L24 3L46 21L41 26L24 13L7 26Z"/><rect x="19" y="29" width="10" height="14" fill="#c3793c"/>',
 leaf:'<path fill="#80dc3d" d="M10 38Q0 7 43 5Q44 44 10 38Z"/><path d="M6 43L32 17"/>',
 ball:'<circle fill="#fffeee" cx="24" cy="24" r="21"/><path d="M4 21Q21 26 32 5Q47 12 45 27Q25 23 16 43Q3 36 4 21Z" fill="#ff6640"/><circle fill="#ffe438" cx="24" cy="24" r="6"/>',
 swim:'<path d="M24 3C19 14 8 22 8 30A16 16 0 0 0 40 30C40 22 28 13 24 3Z" fill="#46c7fd"/><path d="M15 30Q15 26 18 23" stroke="white"/>',
};
export function icon(name,cls=''){
 return '<svg aria-hidden="true" class="pic '+cls+'" viewBox="0 0 48 48" fill="none" stroke="'+dark+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">'+(shape[name]||shape.leaf)+'</svg>'
}
