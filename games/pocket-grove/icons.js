const glyph={
 play:'<path fill="#73451c" stroke="none" d="M7 4 Q7 1 11 3 L28 14 Q30 16 28 18 L11 29 Q7 31 7 27Z"/>',
 music:'<path d="M12 23V8L26 4V20M12 13L26 9" fill="none" stroke-width="3"/><ellipse cx="7" cy="24" rx="5" ry="4" fill="currentColor"/><ellipse cx="21" cy="21" rx="5" ry="4" fill="currentColor"/>',
 mute:'<path d="M6 12H3V21H7L14 27V5L6 12" fill="currentColor"/><path d="M21 12L29 20M21 20L29 12" stroke-width="3"/>',
 gear:'<path d="M13 3H19L20 6L23 7L26 6L29 11L27 14V18L29 21L26 26L23 25L20 26L19 29H13L12 26L9 25L6 26L3 21L5 18V14L3 11L6 6L9 7L12 6Z" fill="#6da893"/><circle cx="16" cy="16" r="5.3" fill="white"/>',
 sun:'<path stroke="#ea9431" stroke-width="3" d="M16 2V5M16 27V30M2 16H5M27 16H30M6 6L8 8M24 24L26 26M26 6L24 8M6 26L8 24"/><circle fill="#ffd640" stroke="#ef9f34" cx="16" cy="16" r="7.5"/>',
 moon:'<path d="M21 3Q6 1 4 16C3 29 23 35 29 19Q13 21 21 3Z" fill="#ffe278"/>',
 berry:'<path fill="#ff605f" d="M16 9C3 5 -2 16 12 28Q16 31 20 28C34 16 29 5 16 9Z"/><path fill="#85c843" d="M15 7Q11 1 6 4L10 9L6 12Q10 15 15 11L20 15L20 11Q27 13 26 9L21 8L24 4Q18 2 15 7Z"/><path stroke="#ffed97" d="M10 17V18M17 17V18M22 15V16M14 22V23M19 22V23"/>',
 pet:'<path fill="#ff9194" d="M16 27C4 33 0 23 8 18Q15 7 23 17C34 26 26 32 16 27Z"/><g fill="#ffa8a3"><ellipse cx="5" cy="12" rx="3" ry="4"/><ellipse cx="12" cy="6.5" rx="3" ry="4"/><ellipse cx="21" cy="6.5" rx="3" ry="4"/><ellipse cx="27" cy="13" rx="3" ry="4"/></g>',
 game:'<circle cx="16" cy="16" r="13" fill="#fffae0"/><path d="M15 13Q11 5 6 8Q13 0 21 4Q18 6 15 13M16 14Q24 10 28 11Q32 23 22 27Q23 20 16 14" fill="#ff8659"/><path d="M15 14Q9 24 13 29Q6 28 3 18Q5 16 15 14Z" fill="#62c5ed"/><ellipse cx="15" cy="14" rx="4" ry="3" fill="#ffda47"/>',
 race:'<path fill="#fff" d="M6 5C12 0 20 10 28 4V19C21 24 12 14 6 20Z"/><path fill="#294940" stroke="none" d="M7 5L14 5V12L7 12ZM14 12L21 13V20L14 19ZM21 6L27 5V12L21 13Z"/><path d="M6 3V29" stroke-width="3"/>',
 book:'<rect x="5" y="4" width="22" height="25" rx="3" fill="#55c9ad"/><path d="M10 4V25M27 25H8Q5 25 6 28H27Z" fill="#ffefc1"/><path fill="#fff6b9" d="M15 17Q23 17 23 9Q13 9 15 17Z"/>',
 board:'<path d="M3 19L21 6C29 2 33 10 27 14L11 26C4 30 -1 23 3 19Z" fill="#ffab43"/><path d="M10 14L18 21L22 18L14 11Z" fill="#47bebf"/><circle fill="#6a6874" cx="14" cy="26" r="3"/><circle fill="#6a6874" cx="26" cy="17" r="3"/>',
 swim:'<path d="M16 2Q29 17 27 21C26 33 5 33 5 20Q4 16 16 2Z" fill="#57d3ff"/><path d="M14 12L10 18" stroke="#fff" stroke-width="3"/>',
 close:'<path d="M8 8L24 24M24 8L8 24" stroke-width="4"/>',
 pause:'<path stroke-width="6" d="M10 7V25M22 7V25"/>',
 whistle:'<path fill="#f5c653" d="M3 8H28V13L21 14C25 30 3 33 3 17Z"/><circle cx="12" cy="18" r="4" fill="#ff9343"/>',
 heart:'<path fill="#ff6c86" d="M16 28C-9 15 7 -2 16 10C25 -2 41 15 16 28Z"/>',
};
export function icon(n,cl=''){
 let a=n==='fox',color=a?'#ffb158':'#87d9ef';
 let face='<path fill="'+color+'" d="'+(a?'M5 13L5 3L14 8H18L27 3L27 14':'M8 12C-4 -2 12 -3 13 10H19C20 -3 35 -2 24 12')+'Q34 29 16 29Q-2 29 '+(a?'5 13':'8 12')+'Z"/><path stroke-width="3" d="M11 18V19M21 18V19"/><path d="M14 22Q16 25 18 22"/>';
 return '<svg class="'+cl+'" viewBox="0 0 32 32" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+(glyph[n]||face)+'</svg>'
}
