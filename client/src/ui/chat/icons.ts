// The chat's line icons, in the UI's style (menu/icons.ts), built as SVG elements: the CSP rules
// out inline style attributes and data: URLs.

const NS = 'http://www.w3.org/2000/svg';

export type ChatIcon = 'chat' | 'muted' | 'shown' | 'hidden' | 'down' | 'send' | 'pin' | 'back' | 'more' | 'mail';

export function icon(name: ChatIcon): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', name === 'more' ? 'chat-ico dots' : 'chat-ico');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('focusable', 'false');
  const path = (d: string) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
  };
  const bubble = 'M5 5.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7.5L7 21v-3.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z';
  switch (name) {
    case 'chat':
      path(bubble);
      path('M7.5 10.5h9M7.5 13.5h5.5');
      break;
    case 'muted':
      path(bubble);
      path('M4 3.5l16.5 17');
      break;
    case 'shown':
    case 'hidden':
      path('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z');
      path('M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6z');
      if (name === 'hidden') path('M4 3.5l16.5 17');
      break;
    case 'down':
      path('M6.5 9.5l5.5 5.5 5.5-5.5');
      break;
    case 'back':
      path('M14.5 6.5L9 12l5.5 5.5');
      break;
    case 'send':
      path('M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5');
      break;
    case 'pin':
      // a push pin, its point down
      path('M9 3.5h6M10 3.5l-.6 6L6.5 13h11l-2.9-3.5-.6-6');
      path('M12 13v7.5');
      break;
    case 'more':
      path('M6 12h.01M12 12h.01M18 12h.01');
      break;
    case 'mail':
      path('M4.5 6h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6z');
      path('M3.5 7.5l8.5 6 8.5-6');
      break;
  }
  return s;
}
